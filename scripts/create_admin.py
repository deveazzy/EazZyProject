"""Create or update a system administrator account.

Usage (from project root, using the project virtualenv):
    venv/bin/python scripts/create_admin.py --email admin@example.com \
        --full-name "Administrator" --credentials-file /root/eazzy_apps_admin_credentials.txt

If --password is omitted, a strong random password is generated and written to
--credentials-file with mode 600. The password is never printed to stdout.
"""
from __future__ import annotations

import argparse
import asyncio
import os
import secrets
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from sqlalchemy import select  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.db import AsyncSessionLocal, engine  # noqa: E402
from app.models import User  # noqa: E402


def random_password(length: int = 24) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*-_"
    return "".join(secrets.choice(alphabet) for _ in range(length))


async def main(args: argparse.Namespace) -> int:
    email = args.email.strip().lower()
    if "@" not in email:
        print("Email tidak valid", file=sys.stderr)
        return 2
    password = args.password or random_password()
    if len(password) < 8:
        print("Kata sandi minimal 8 karakter", file=sys.stderr)
        return 2

    async with AsyncSessionLocal() as db:
        user = await db.scalar(select(User).where(User.email == email))
        created = user is None
        if user is None:
            if args.user_id:
                import uuid

                user = User(
                    id=uuid.UUID(args.user_id),
                    email=email,
                    password_hash=hash_password(password),
                    full_name=args.full_name.strip(),
                    phone=None,
                    role=args.role,
                    store_id=None,
                    is_active=True,
                    permissions={},
                )
                db.add(user)
            else:
                user = User(
                    email=email,
                    password_hash=hash_password(password),
                    full_name=args.full_name.strip(),
                    phone=None,
                    role=args.role,
                    store_id=None,
                    is_active=True,
                    permissions={},
                )
                db.add(user)
        else:
            user.password_hash = hash_password(password)
            user.full_name = args.full_name.strip()
            user.role = args.role
            user.store_id = None
            user.is_active = True
        await db.commit()
        await db.refresh(user)
        user_id = str(user.id)

    if args.credentials_file:
        path = Path(args.credentials_file)
        path.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(f"EMAIL={email}\nPASSWORD={password}\n")
        os.chmod(path, 0o600)

    print(f"{'created' if created else 'updated'} admin: {email} (id={user_id})")
    if args.credentials_file:
        print(f"credentials written to {args.credentials_file} (mode 600)")
    else:
        print("password not written; use --credentials-file to store it securely")
    return 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Create/update EazZy Apps administrator")
    parser.add_argument("--email", default="admin@apps.eaz-zy.site")
    parser.add_argument("--full-name", default="Administrator")
    parser.add_argument("--password", default="")
    parser.add_argument("--credentials-file", default="")
    parser.add_argument("--user-id", default="")
    parser.add_argument("--role", choices=["admin", "master"], default="admin")
    return parser.parse_args()


if __name__ == "__main__":
    async def runner() -> int:
        try:
            return await main(parse_args())
        finally:
            await engine.dispose()

    raise SystemExit(asyncio.run(runner()))
