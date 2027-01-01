"""Konversi & kompresi gambar unggahan menjadi WebP berukuran kecil.

Semua gambar toko (logo, banner, produk, bukti pembayaran) diproses di sini
agar ukuran file hasil akhir berada di bawah 500 KB tanpa mengurangi dimensi
secara berlebihan. Gambar animasi GIF/WebP tetap dipertahankan animasinya.
"""

from __future__ import annotations

import math
from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

# Target aman di bawah 500 KB (baik 500.000 byte maupun 500 KiB).
TARGET_MAX_BYTES = 480 * 1024
MAX_DIMENSION = 1600
MIN_DIMENSION = 64
QUALITY_STEPS = (82, 74, 66, 58, 50, 42, 35)

# Batas anti decompression-bomb / frame bomb.
MAX_PIXELS = 20_000_000
MAX_SIDE = 10_000
MAX_FRAMES = 120
MAX_TOTAL_FRAME_PIXELS = 40_000_000


def _normalize_mode(image: Image.Image) -> tuple[Image.Image, bool]:
    has_alpha = (
        image.mode in ("RGBA", "LA", "PA")
        or "transparency" in image.info
        or (image.mode == "P" and "transparency" in image.info)
    )
    if has_alpha:
        return (image if image.mode == "RGBA" else image.convert("RGBA")), True
    return (image if image.mode == "RGB" else image.convert("RGB")), False


def _fit_dimensions(width: int, height: int, max_dimension: int) -> tuple[int, int]:
    longest = max(width, height)
    if longest <= max_dimension:
        return width, height
    ratio = max_dimension / float(longest)
    return max(1, round(width * ratio)), max(1, round(height * ratio))


def _encode_webp(image: Image.Image, quality: int) -> bytes:
    buf = BytesIO()
    image.save(buf, format="WEBP", quality=quality, method=6, optimize=True)
    return buf.getvalue()


def _encode_animated_webp(
    frames: list[Image.Image],
    durations: list[int],
    loop: int,
    quality: int,
) -> bytes:
    buf = BytesIO()
    frames[0].save(
        buf,
        format="WEBP",
        save_all=True,
        append_images=frames[1:],
        duration=durations,
        loop=loop,
        quality=quality,
        method=4,
        minimize_size=True,
    )
    return buf.getvalue()


def _shrink(current: Image.Image, factor: float) -> Image.Image:
    width, height = current.size
    new_size = (max(1, round(width * factor)), max(1, round(height * factor)))
    if new_size == (width, height):
        new_size = (max(1, width - 1), max(1, height - 1))
    return current.resize(new_size, Image.Resampling.LANCZOS)


def _animate_resize(frames: list[Image.Image], factor: float) -> list[Image.Image]:
    out = []
    for frame in frames:
        width, height = frame.size
        size = (max(1, round(width * factor)), max(1, round(height * factor)))
        if size == (width, height):
            size = (max(1, width - 1), max(1, height - 1))
        out.append(frame.resize(size, Image.Resampling.LANCZOS))
    return out


def compress_image_to_webp(
    data: bytes,
    *,
    target_bytes: int = TARGET_MAX_BYTES,
    max_dimension: int = MAX_DIMENSION,
) -> tuple[bytes, int, int]:
    """Konversi byte gambar menjadi WebP terkompresi.

    Mengembalikan ``(data_webp, lebar, tinggi)``. Melempar ``ValueError`` jika
    file bukan gambar yang valid.
    """
    if not data:
        raise ValueError("File gambar kosong")
    try:
        with Image.open(BytesIO(data)) as source:
            width, height = source.size
            if (
                width <= 0
                or height <= 0
                or width > MAX_SIDE
                or height > MAX_SIDE
                or width * height > MAX_PIXELS
            ):
                raise ValueError("Dimensi gambar terlalu besar")
            n_frames = int(getattr(source, "n_frames", 1) or 1)
            is_animated = bool(getattr(source, "is_animated", False)) and n_frames > 1
            if n_frames > MAX_FRAMES:
                raise ValueError("Jumlah frame gambar terlalu banyak")
            if width * height * max(1, n_frames) > MAX_TOTAL_FRAME_PIXELS:
                raise ValueError("Ukuran total gambar terlalu besar")
            source.load()
            if is_animated:
                loop = int(source.info.get("loop", 0) or 0)
                durations: list[int] = []
                raw_frames: list[Image.Image] = []
                for index in range(n_frames):
                    source.seek(index)
                    durations.append(max(20, int(source.info.get("duration", 100) or 100)))
                    frame, _ = _normalize_mode(source.copy())
                    raw_frames.append(frame)
                width, height = _fit_dimensions(raw_frames[0].width, raw_frames[0].height, max_dimension)
                if (width, height) != raw_frames[0].size:
                    raw_frames = [frame.resize((width, height), Image.Resampling.LANCZOS) for frame in raw_frames]

                frames = raw_frames
                best = b""
                while True:
                    for quality in QUALITY_STEPS:
                        encoded = _encode_animated_webp(frames, durations, loop, quality)
                        if not best or len(encoded) < len(best):
                            best = encoded
                        if len(encoded) <= target_bytes:
                            return encoded, frames[0].width, frames[0].height
                    w, h = frames[0].size
                    if max(w, h) <= MIN_DIMENSION:
                        return best, w, h
                    factor = max(0.55, min(0.88, math.sqrt(target_bytes / max(1, len(best))) * 0.95))
                    frames = _animate_resize(frames, factor)

            image = ImageOps.exif_transpose(source)
            image, _ = _normalize_mode(image)
            width, height = _fit_dimensions(image.width, image.height, max_dimension)
            if (width, height) != image.size:
                image = image.resize((width, height), Image.Resampling.LANCZOS)

            current = image
            best = b""
            while True:
                for quality in QUALITY_STEPS:
                    encoded = _encode_webp(current, quality)
                    if not best or len(encoded) < len(best):
                        best = encoded
                    if len(encoded) <= target_bytes:
                        return encoded, current.width, current.height
                w, h = current.size
                if max(w, h) <= MIN_DIMENSION:
                    return best, w, h
                factor = max(0.55, min(0.88, math.sqrt(target_bytes / max(1, len(best))) * 0.95))
                current = _shrink(current, factor)
    except (
        UnidentifiedImageError,
        OSError,
        SyntaxError,
        ValueError,
        Image.DecompressionBombError,
        MemoryError,
        OverflowError,
    ) as exc:
        raise ValueError("Gambar tidak dapat diproses") from exc
