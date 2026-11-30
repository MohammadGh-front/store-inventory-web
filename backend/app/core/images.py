"""Product image processing and storage (D68).

Uploads are re-encoded to WebP at most 1080x1080 and stored under a generated name.
Re-encoding also drops EXIF data such as GPS coordinates.
"""

import re
import uuid
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_IMAGE_BYTES = 5 * 1024 * 1024
_MAX_SIDE = 1080
_MAX_PIXELS = 50_000_000  # refuse decompression bombs before decoding them
_ALLOWED_FORMATS = frozenset({"JPEG", "PNG", "WEBP"})
_FILENAME = re.compile(r"[0-9a-f]{32}\.webp")


class InvalidImageError(ValueError):
    """The upload is not a JPEG, PNG, or WebP image that can be decoded."""


def save_image(data: bytes, media_dir: Path) -> str:
    """Store `data` as a WebP file in `media_dir` and return its generated filename."""
    try:
        with Image.open(BytesIO(data)) as source:
            if source.format not in _ALLOWED_FORMATS:
                raise InvalidImageError(f"Unsupported format: {source.format}")
            if source.width * source.height > _MAX_PIXELS:
                raise InvalidImageError("Image has too many pixels")
            picture: Image.Image = ImageOps.exif_transpose(source)
            picture.thumbnail((_MAX_SIDE, _MAX_SIDE))
            if picture.mode not in ("RGB", "RGBA"):
                transparent = "A" in picture.getbands() or "transparency" in picture.info
                picture = picture.convert("RGBA" if transparent else "RGB")
            filename = f"{uuid.uuid4().hex}.webp"
            media_dir.mkdir(parents=True, exist_ok=True)
            picture.save(media_dir / filename, "WEBP", quality=82)
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as error:
        raise InvalidImageError("Image could not be decoded") from error
    return filename


def image_path(filename: str, media_dir: Path) -> Path | None:
    """Path of a stored image, or None unless `filename` is one of our generated names."""
    if _FILENAME.fullmatch(filename) is None:
        return None
    path = media_dir / filename
    return path if path.is_file() else None


def remove_image(filename: str, media_dir: Path) -> None:
    path = image_path(filename, media_dir)
    if path is not None:
        path.unlink(missing_ok=True)
