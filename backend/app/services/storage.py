import os
import uuid
import cloudinary
import cloudinary.uploader
from PIL import Image, UnidentifiedImageError
from flask import current_app
from werkzeug.datastructures import FileStorage
from werkzeug.utils import secure_filename

IMAGE_MIMES = {"image/png", "image/jpeg", "image/webp", "image/gif"}
VIDEO_MIMES = {"video/mp4", "video/webm", "video/quicktime"}

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB (Cloudinary free-tier friendly)
MAX_VIDEO_BYTES = 25 * 1024 * 1024  # 25 MB

ALLOWED_FOLDERS = {"profiles", "hobby-spaces", "records", "projects", "communities"}


class MediaValidationError(ValueError):
    pass


class MediaStorageError(RuntimeError):
    pass


def _configure_cloudinary() -> None:
    cloud_name = current_app.config.get("CLOUDINARY_CLOUD_NAME")
    api_key = current_app.config.get("CLOUDINARY_API_KEY")
    api_secret = current_app.config.get("CLOUDINARY_API_SECRET")
    if not (cloud_name and api_key and api_secret):
        raise MediaStorageError(
            "Cloudinary storage is enabled but credentials are not configured."
        )
    cloudinary.config(
        cloud_name=cloud_name,
        api_key=api_key,
        api_secret=api_secret,
        secure=True,
    )


def save_uploaded_file(file: FileStorage, folder: str = "records") -> dict:
    if not file or not file.filename:
        raise MediaValidationError("No file provided.")

    target_folder = folder if folder in ALLOWED_FOLDERS else "records"
    filename = secure_filename(file.filename)
    if "." not in filename:
        raise MediaValidationError("File must have a valid extension.")

    ext = filename.rsplit(".", 1)[1].lower()
    mime = (file.mimetype or "").lower()

    allowed_img = current_app.config["ALLOWED_IMAGE_EXTENSIONS"]
    allowed_vid = current_app.config["ALLOWED_VIDEO_EXTENSIONS"]

    if ext in allowed_img and mime in IMAGE_MIMES:
        media_type = "image"
        max_bytes = MAX_IMAGE_BYTES
    elif ext in allowed_vid and mime in VIDEO_MIMES:
        media_type = "video"
        max_bytes = MAX_VIDEO_BYTES
    else:
        raise MediaValidationError(
            "Unsupported file type. Allowed images: png, jpg, jpeg, webp, gif; videos: mp4, webm, mov."
        )

    file.stream.seek(0, os.SEEK_END)
    size = file.stream.tell()
    file.stream.seek(0)

    if size == 0:
        raise MediaValidationError("Uploaded file is empty.")
    if size > max_bytes:
        raise MediaValidationError(
            f"File exceeds maximum allowed size ({max_bytes // (1024 * 1024)} MB)."
        )

    width = None
    height = None
    if media_type == "image":
        try:
            with Image.open(file.stream) as img:
                img.verify()
            file.stream.seek(0)
            with Image.open(file.stream) as img:
                width, height = img.size
            file.stream.seek(0)
        except (UnidentifiedImageError, OSError, SyntaxError) as exc:
            raise MediaValidationError("Invalid or corrupted image file.") from exc

    provider = current_app.config.get("STORAGE_PROVIDER", "local").lower()
    if provider == "cloudinary":
        _configure_cloudinary()
        base_folder = current_app.config.get("CLOUDINARY_BASE_FOLDER", "hobbyroom/dev").strip("/")
        cloud_folder = f"{base_folder}/{target_folder}"
        try:
            res = cloudinary.uploader.upload(
                file.stream,
                folder=cloud_folder,
                resource_type=media_type,
                use_filename=False,
                unique_filename=True,
            )
        except Exception as exc:
            raise MediaStorageError("Cloud media upload failed.") from exc

        return {
            "provider": "cloudinary",
            "public_id": res.get("public_id"),
            "url": res.get("secure_url"),
            "media_type": media_type,
            "mime_type": mime,
            "format": res.get("format") or ext,
            "file_size": int(res.get("bytes") or size),
            "width": res.get("width") or width,
            "height": res.get("height") or height,
            "duration": res.get("duration"),
        }

    # Local development fallback
    upload_dir = os.path.join(current_app.config["UPLOAD_FOLDER"], target_folder)
    os.makedirs(upload_dir, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}.{ext}"
    dest = os.path.join(upload_dir, stored_name)
    file.save(dest)

    return {
        "provider": "local",
        "public_id": f"{target_folder}/{stored_name}",
        "url": f"/uploads/{target_folder}/{stored_name}",
        "media_type": media_type,
        "mime_type": mime,
        "format": ext,
        "file_size": size,
        "width": width,
        "height": height,
        "duration": None,
    }


def delete_media_asset(
    provider: str | None, public_id: str | None, resource_type: str = "image"
) -> None:
    if not public_id:
        return
    if provider == "cloudinary":
        try:
            _configure_cloudinary()
            cloudinary.uploader.destroy(public_id, resource_type=resource_type)
        except Exception:
            pass
    elif provider == "local":
        try:
            upload_root = current_app.config["UPLOAD_FOLDER"]
            candidate = os.path.join(upload_root, public_id)
            if os.path.isfile(candidate):
                os.remove(candidate)
        except OSError:
            pass
