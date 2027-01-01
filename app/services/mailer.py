"""Pengiriman email transaksional EazZy Apps lewat relay Postfix lokal."""
from __future__ import annotations

import uuid
from email.message import EmailMessage
from email.utils import formatdate

from app.core.config import get_settings

settings = get_settings()


def send_password_reset_email(to_email: str, full_name: str, reset_url: str, expire_minutes: int) -> None:
    """Kirim tautan reset kata sandi. Dipanggil dari thread terpisah agar tidak memblokir event loop."""
    import smtplib

    name = (full_name or "").strip() or "Pengguna"
    body = (
        f"Halo {name},\n\n"
        "Kami menerima permintaan untuk mereset kata sandi akun EazZy Apps Anda.\n"
        f"Buka tautan berikut dalam {expire_minutes} menit ke depan untuk membuat kata sandi baru:\n\n"
        f"{reset_url}\n\n"
        "Tautan ini hanya dapat digunakan satu kali. Jika Anda tidak meminta reset kata sandi, "
        "abaikan email ini dan kata sandi Anda tidak akan berubah.\n\n"
        "Demi keamanan, jangan bagikan tautan ini kepada siapa pun.\n\n"
        "--\n"
        "EazZy Apps\n"
    )
    msg = EmailMessage()
    msg["Subject"] = "Reset Kata Sandi EazZy Apps"
    msg["From"] = f"EazZy Apps <{settings.mail_from}>"
    msg["To"] = to_email
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = f"<{uuid.uuid4().hex}@eaz-zy.site>"
    msg.set_content(body)

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=settings.smtp_timeout_seconds) as smtp:
        smtp.send_message(msg)
