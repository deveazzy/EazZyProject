import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.deps import require_permission, require_store_user
from app.db import get_db
from app.models import Media
from app.services.image_processing import compress_image_to_webp
from app.services.util import iso, safe_filename

router = APIRouter(prefix="/media", tags=["media"])
settings = get_settings()

ALLOWED_TYPES = {
    "image/jpeg": b"\xff\xd8\xff",
    "image/png": b"\x89PNG\r\n\x1a\n",
    "image/webp": b"RIFF",
    "image/gif": b"GIF8",
}


@router.get("")
async def list_media(
    user=Depends(require_store_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rows = (
        await db.scalars(
            select(Media).where(Media.store_id == user.store_id).order_by(Media.created_at.desc()).limit(200)
        )
    ).all()
    return {
        "media": [
            {
                "id": str(m.id),
                "url": m.url,
                "filename": m.filename,
                "original_name": m.original_name,
                "mime_type": m.mime_type,
                "size_bytes": m.size_bytes,
                "created_at": iso(m.created_at),
            }
            for m in rows
        ]
    }


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_media(
    file: UploadFile = File(...),
    user=Depends(require_permission("products")),
    db: AsyncSession = Depends(get_db),
) -> dict:
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Tipe file harus JPG, PNG, WEBP, atau GIF")

    data = await file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"Ukuran file maksimal {settings.max_upload_mb} MB")
    if not data:
        raise HTTPException(status_code=400, detail="File kosong")
    signature = ALLOWED_TYPES[content_type]
    if content_type == "image/webp":
        if not (data[:4] == b"RIFF" and data[8:12] == b"WEBP"):
            raise HTTPException(status_code=400, detail="Isi file tidak sesuai tipe WEBP")
    elif not data.startswith(signature):
        raise HTTPException(status_code=400, detail="Isi file tidak valid")

    try:
        processed, width, height = compress_image_to_webp(data)
    except ValueError:
        raise HTTPException(status_code=400, detail="Gambar tidak valid atau rusak")

    folder = Path(settings.media_root) / str(user.store_id)
    folder.mkdir(parents=True, exist_ok=True)
    stem = Path(safe_filename(file.filename)).stem or "image"
    filename = f"{stem}.webp"
    path = folder / filename
    if path.exists():
        filename = f"{stem}-{uuid.uuid4().hex[:8]}.webp"
        path = folder / filename
    path.write_bytes(processed)

    media = Media(
        store_id=user.store_id,
        uploaded_by=user.id,
        filename=filename,
        original_name=file.filename,
        mime_type="image/webp",
        size_bytes=len(processed),
        url=f"/media/{user.store_id}/{filename}",
    )
    db.add(media)
    await db.commit()
    await db.refresh(media)
    return {
        "media": {
            "id": str(media.id),
            "url": media.url,
            "filename": media.filename,
            "mime_type": media.mime_type,
            "size_bytes": media.size_bytes,
            "original_size_bytes": len(data),
            "width": width,
            "height": height,
            "compressed": len(processed) < len(data),
        }
    }
