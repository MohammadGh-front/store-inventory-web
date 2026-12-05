"""Streaming S3 operations. The durable worker owns retries, not the AWS SDK."""

from contextlib import closing
from pathlib import Path
from typing import TYPE_CHECKING

import boto3
from boto3.s3.transfer import TransferConfig
from botocore.config import Config

from app.core.backup_policy import BackupConfig

if TYPE_CHECKING:
    from mypy_boto3_s3 import S3Client


def client(config: BackupConfig) -> "S3Client":
    return boto3.client(
        "s3",
        endpoint_url=config.s3_endpoint,
        region_name=config.s3_region,
        aws_access_key_id=config.s3_access_key,
        aws_secret_access_key=config.s3_secret_key,
        config=Config(
            connect_timeout=10,
            read_timeout=10,
            retries={"total_max_attempts": 1},
            s3={"addressing_style": "path"},
        ),
    )


def upload(config: BackupConfig, path: Path, key: str, checksum: str) -> None:
    with closing(client(config)) as connection:
        connection.upload_file(
            str(path),
            config.s3_bucket,
            key,
            ExtraArgs={"Metadata": {"sha256": checksum}},
            Config=TransferConfig(use_threads=False),
        )
        stored = connection.head_object(Bucket=config.s3_bucket, Key=key)
        if (
            stored["ContentLength"] != path.stat().st_size
            or stored.get("Metadata", {}).get("sha256") != checksum
        ):
            raise ValueError("s3_verification_failed")


def delete(config: BackupConfig, key: str) -> None:
    with closing(client(config)) as connection:
        connection.delete_object(Bucket=config.s3_bucket, Key=key)
