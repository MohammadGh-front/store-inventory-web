"""Super Admin/Developer management of Admin and Staff accounts only."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import SessionDep, SettingsDep, api_error, require
from app.core.accounts import account_has_history, find_user, record_event, revoke_sessions
from app.core.policy import Action
from app.core.security import hash_password, password_problems, validate_username
from app.models import User

router = APIRouter(prefix="/api/users", tags=["accounts"])
Manager = Annotated[User, Depends(require(Action.ACCOUNT_MANAGE))]


class CreateAccount(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(min_length=3, max_length=64)
    display_name: str = Field(min_length=1, max_length=100)
    role: Literal["admin", "staff"]
    password: SecretStr
    password_confirmation: SecretStr


class DeleteAccount(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirmed: Literal[True]


class EditAccount(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str | None = Field(default=None, min_length=1, max_length=64)
    display_name: str | None = Field(default=None, min_length=1, max_length=100)


def account_out(user: User) -> dict[str, object]:
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "role": user.role,
        "is_active": user.is_active,
    }


@router.get("")
async def accounts(_: Manager, session: SessionDep) -> list[dict[str, object]]:
    # No protected account identifiers, credentials, hashes, tokens or secrets.
    users = await session.scalars(
        select(User).where(User.role.in_(["admin", "staff"])).order_by(User.id)
    )
    return [account_out(user) for user in users]


@router.post("", status_code=201)
async def create_account(
    body: CreateAccount,
    actor: Manager,
    session: SessionDep,
    settings: SettingsDep,
    request: Request,
) -> dict[str, object]:
    password = body.password.get_secret_value()
    if password != body.password_confirmation.get_secret_value():
        raise api_error(422, "password_mismatch")
    problems = password_problems(password, settings)
    if problems:
        raise api_error(422, "weak_password", problems=problems)
    try:
        normalized = validate_username(body.username)
    except ValueError:
        raise api_error(422, "invalid_username") from None
    name = body.display_name.strip()
    if not name:
        raise api_error(422, "display_name_required")
    if await find_user(session, body.username):
        raise api_error(409, "username_taken")
    user = User(
        username=body.username.strip(),
        username_normalized=normalized,
        display_name=name,
        password_hash=hash_password(password),
        role=body.role,
        must_change_password=True,
    )
    try:
        async with session.begin_nested():
            session.add(user)
            await session.flush()
    except IntegrityError:
        raise api_error(409, "username_taken") from None
    record_event(
        session,
        "account_created",
        user=actor,
        source=request.client.host if request.client else "",
        details={"target_id": user.id, "target_username": user.username, "target_role": user.role},
    )
    result = account_out(user)
    await session.commit()
    return result


@router.patch("/{user_id}")
async def edit_account(
    user_id: int, body: EditAccount, actor: Manager, session: SessionDep, request: Request
) -> dict[str, object]:
    target = await session.scalar(select(User).where(User.id == user_id).with_for_update())
    if target is None:
        raise api_error(404, "account_not_found")
    if target.id == actor.id or target.role not in ("admin", "staff"):
        raise api_error(403, "protected_account")
    if not body.model_fields_set or any(
        getattr(body, field) is None for field in body.model_fields_set
    ):
        raise api_error(422, "account_fields_required")
    username = body.username if body.username is not None else target.username
    try:
        normalized = validate_username(username)
    except ValueError:
        raise api_error(422, "invalid_username") from None
    name = (body.display_name if body.display_name is not None else target.display_name).strip()
    if not name:
        raise api_error(422, "display_name_required")
    existing = await find_user(session, username)
    if existing is not None and existing.id != target.id:
        raise api_error(409, "username_taken")
    changes = {
        field: {"old": getattr(target, field), "new": value}
        for field, value in {"username": username.strip(), "display_name": name}.items()
        if getattr(target, field) != value
    }
    try:
        async with session.begin_nested():
            target.username = username.strip()
            target.username_normalized = normalized
            target.display_name = name
            await session.flush()
    except IntegrityError:
        raise api_error(409, "username_taken") from None
    if changes:
        record_event(
            session,
            "account_updated",
            user=actor,
            source=request.client.host if request.client else "",
            details={"target_id": target.id, "changed_fields": changes},
        )
    result = account_out(target)
    await session.commit()
    return result


@router.delete("/{user_id}")
async def delete_account(
    user_id: int, body: DeleteAccount, actor: Manager, session: SessionDep, request: Request
) -> dict[str, str]:
    target = await session.scalar(select(User).where(User.id == user_id).with_for_update())
    if target is None:
        raise api_error(404, "account_not_found")
    if target.id == actor.id or target.role not in ("admin", "staff"):
        raise api_error(403, "protected_account")
    details = {
        "target_id": target.id,
        "target_username": target.username,
        "target_role": target.role,
    }
    has_history = await account_has_history(session, target)
    await revoke_sessions(session, target.id)
    deactivated = has_history
    if not has_history:
        try:
            async with session.begin_nested():
                await session.delete(target)
                await session.flush()
        except IntegrityError:
            deactivated = True
    if deactivated:
        target.is_active = False
    record_event(
        session,
        "account_deactivated" if deactivated else "account_deleted",
        user=actor,
        source=request.client.host if request.client else "",
        details=details,
    )
    await session.commit()
    return {"outcome": "deactivated" if deactivated else "deleted"}
