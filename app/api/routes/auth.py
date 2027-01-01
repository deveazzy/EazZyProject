import hashlib
import json
import logging
import secrets
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.deps import (
    check_rate_limit,
    client_ip,
    get_current_user,
    rate_limit_hit,
    rate_limit_peek,
    reset_rate_limit,
)
from app.core.security import create_access_token, decode_token, hash_password, verify_password
from app.db import get_db
from app.models import Category, PasswordResetToken, Store, StoreLayout, User, UserProfile
from app.schemas import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    ResetPasswordRequest,
)
from app.services.mailer import send_password_reset_email
from app.services.serializers import store_dict, user_dict
from app.services.taxonomy import product_category_template
from app.services.util import unique_store_slug

logger = logging.getLogger("eazzy.apps.auth")

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()

GOOGLE_STATE_COOKIE = "eaz_google_oauth_state"
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"


def _safe_next_path(value: str | None) -> str:
    if not value:
        return ""
    value = value.strip()
    if len(value) > 500:
        value = value[:500]

    def _single_path_candidate(candidate: str) -> bool:
        if not candidate or not candidate.startswith("/") or candidate.startswith("//"):
            return False
        if "\\" in candidate:
            return False
        if any(ord(ch) < 0x20 or ord(ch) == 0x7F for ch in candidate):
            return False
        parsed = urllib.parse.urlsplit(candidate)
        if parsed.scheme or parsed.netloc:
            return False
        if not parsed.path.startswith("/") or parsed.path.startswith("//"):
            return False
        return True

    decoded = value
    for _ in range(3):
        if not _single_path_candidate(decoded):
            return ""
        next_decoded = urllib.parse.unquote(decoded)
        if next_decoded == decoded:
            break
        decoded = next_decoded
    else:
        if not _single_path_candidate(decoded):
            return ""
    return value


def _create_google_state(next_path: str | None, nonce: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "purpose": "google_oauth",
        "next": _safe_next_path(next_path),
        "nonce": nonce,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=10)).timestamp()),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def _decode_google_state(token: str) -> dict | None:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])
    except Exception:
        return None
    if payload.get("purpose") != "google_oauth":
        return None
    return payload


def _is_secure_request(request: Request) -> bool:
    forwarded_proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
    return settings.is_production or forwarded_proto == "https"


def _clear_google_state(response: Response, request: Request | None = None) -> None:
    secure = _is_secure_request(request) if request else settings.is_production
    response.delete_cookie(
        GOOGLE_STATE_COOKIE,
        path="/api/auth/google",
        samesite="lax",
        secure=secure,
    )


def _google_error_redirect(code: str, *, clear_state: bool = False) -> RedirectResponse:
    query = urllib.parse.urlencode({"google_error": code})
    response = RedirectResponse(url=f"/masuk?{query}", status_code=status.HTTP_302_FOUND)
    if clear_state:
        _clear_google_state(response)
    return response


def _google_exchange_code(code: str) -> dict:
    data = urllib.parse.urlencode(
        {
            "code": code,
            "client_id": settings.google_client_id.strip(),
            "client_secret": settings.google_client_secret.strip(),
            "redirect_uri": settings.google_redirect_uri.strip(),
            "grant_type": "authorization_code",
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        GOOGLE_TOKEN_URL,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
            "User-Agent": "EazZyApps/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _google_fetch_userinfo(access_token: str) -> dict:
    req = urllib.request.Request(
        GOOGLE_USERINFO_URL,
        headers={
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/json",
            "User-Agent": "EazZyApps/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def set_auth_cookie(response: Response, token: str, request: Request) -> None:
    response.set_cookie(
        key=settings.cookie_name,
        value=token,
        max_age=settings.access_token_expire_minutes * 60,
        httponly=True,
        secure=_is_secure_request(request),
        samesite="lax",
        path="/",
    )


def _create_user_token(user: User) -> str:
    return create_access_token(str(user.id), user.role, int(user.token_version or 0))


async def load_user_bundle(db: AsyncSession, user_id: uuid.UUID) -> User | None:
    return await db.scalar(
        select(User)
        .options(
            selectinload(User.profile),
            selectinload(User.store).selectinload(Store.layout),
        )
        .where(User.id == user_id)
    )


def auth_payload(user: User) -> dict:
    return {
        "user": user_dict(user, user.profile, user.store),
        "store": store_dict(user.store) if user.store else None,
    }


@router.get("/providers")
async def auth_providers() -> dict:
    return {"google": settings.google_enabled}


@router.get("/google/start")
async def google_start(request: Request, next: str = "") -> RedirectResponse:
    if not settings.google_enabled:
        return _google_error_redirect("not_configured")
    nonce = secrets.token_urlsafe(24)
    state = _create_google_state(next, nonce)
    params = urllib.parse.urlencode(
        {
            "client_id": settings.google_client_id.strip(),
            "redirect_uri": settings.google_redirect_uri.strip(),
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "access_type": "online",
            "prompt": "select_account",
        }
    )
    response = RedirectResponse(url=f"{GOOGLE_AUTH_URL}?{params}", status_code=status.HTTP_302_FOUND)
    response.set_cookie(
        GOOGLE_STATE_COOKIE,
        nonce,
        max_age=600,
        httponly=True,
        secure=_is_secure_request(request),
        samesite="lax",
        path="/api/auth/google",
    )
    return response


@router.get("/google/callback")
async def google_callback(
    request: Request,
    code: str = "",
    state: str = "",
    error: str = "",
    db: AsyncSession = Depends(get_db),
) -> RedirectResponse:
    if error:
        return _google_error_redirect("cancelled", clear_state=True)
    if not code or not state:
        return _google_error_redirect("failed", clear_state=True)
    state_data = _decode_google_state(state)
    if not state_data:
        return _google_error_redirect("state", clear_state=True)
    state_nonce = request.cookies.get(GOOGLE_STATE_COOKIE) or ""
    expected_nonce = str(state_data.get("nonce") or "")
    if not state_nonce or not expected_nonce or not secrets.compare_digest(state_nonce, expected_nonce):
        return _google_error_redirect("state", clear_state=True)
    if not settings.google_enabled:
        return _google_error_redirect("not_configured", clear_state=True)
    try:
        token_data = _google_exchange_code(code)
        access_token = token_data.get("access_token")
        if not access_token:
            return _google_error_redirect("token", clear_state=True)
        info = _google_fetch_userinfo(access_token)
    except Exception:
        return _google_error_redirect("token", clear_state=True)
    if not info.get("email_verified"):
        return _google_error_redirect("email", clear_state=True)
    email = str(info.get("email") or "").strip().lower()
    if not email:
        return _google_error_redirect("email", clear_state=True)
    name = str(info.get("name") or email.split("@")[0]).strip()[:160] or "Pengguna Google"
    picture = str(info.get("picture") or "").strip()[:500] or None
    google_sub = str(info.get("sub") or "").strip()[:255]
    if not google_sub:
        return _google_error_redirect("failed", clear_state=True)
    user = None
    user_by_sub = await db.scalar(
        select(User)
        .options(selectinload(User.profile), selectinload(User.store).selectinload(Store.layout))
        .where(User.google_sub == google_sub)
    )
    if user_by_sub:
        user = user_by_sub
    else:
        user = await db.scalar(
            select(User)
            .options(selectinload(User.profile), selectinload(User.store).selectinload(Store.layout))
            .where(func.lower(User.email) == email)
        )
    if user:
        if not user.is_active:
            return _google_error_redirect("inactive", clear_state=True)
        if user.google_sub and user.google_sub != google_sub:
            return _google_error_redirect("conflict", clear_state=True)
        if not user.email_verified:
            # Mitigasi pre-hijacking: akun lokal yang belum terverifikasi tidak
            # boleh diambil alih hanya dengan menautkan Google. Putuskan sesi
            # lama dan rotasi kata sandi yang tidak diketahui siapa pun.
            user.password_hash = hash_password(secrets.token_urlsafe(32))
            user.token_version = int(user.token_version or 0) + 1
            user.email_verified = True
        if not user.google_sub:
            user.google_sub = google_sub
        if not user.profile:
            db.add(UserProfile(user_id=user.id, avatar_url=picture))
        elif picture and not user.profile.avatar_url:
            user.profile.avatar_url = picture
        await db.commit()
    else:
        user = User(
            email=email,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            full_name=name,
            role="owner",
            google_sub=google_sub,
            email_verified=True,
            permissions={},
        )
        db.add(user)
        await db.flush()
        db.add(UserProfile(user_id=user.id, avatar_url=picture))
        store_name = f"Toko {name}"[:160]
        slug = await unique_store_slug(db, store_name, Store)
        store = Store(
            owner_id=user.id,
            name=store_name,
            slug=slug,
            email=email,
            theme_color="#2563eb",
        )
        db.add(store)
        await db.flush()
        user.store_id = store.id
        db.add(
            StoreLayout(
                store_id=store.id,
                hero_title=f"Selamat datang di {store.name}",
                hero_subtitle="Temukan produk pilihan kami dengan mudah dan cepat.",
                about_title=f"Tentang {store.name}",
                about_text="Kami menyediakan produk berkualitas untuk kebutuhan Anda.",
            )
        )
        for cat_name, cat_slug in product_category_template(None):
            db.add(Category(store_id=store.id, name=cat_name, slug=cat_slug))
        await db.commit()
    token = _create_user_token(user)
    next_path = _safe_next_path(state_data.get("next"))
    if not next_path:
        if user.role in ("admin", "master"):
            next_path = "/app/admin"
        elif user.store_id:
            next_path = "/app/ringkasan"
        else:
            next_path = "/app/akun"
    response = RedirectResponse(url=next_path, status_code=status.HTTP_302_FOUND)
    _clear_google_state(response, request)
    set_auth_cookie(response, token, request)
    return response


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, request: Request, db: AsyncSession = Depends(get_db)) -> JSONResponse:
    check_rate_limit(f"register:{client_ip(request)}", limit=5, window_seconds=600)
    existing = await db.scalar(select(User.id).where(User.email == payload.email))
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email sudah terdaftar")

    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        role="owner",
        permissions={},
    )
    db.add(user)
    await db.flush()

    profile = UserProfile(user_id=user.id)
    db.add(profile)

    slug = await unique_store_slug(db, payload.store_name, Store)
    store = Store(
        owner_id=user.id,
        name=payload.store_name.strip(),
        slug=slug,
        category=payload.store_category,
        subcategory=payload.store_subcategory,
        theme_color="#2563eb",
    )
    db.add(store)
    await db.flush()

    user.store_id = store.id
    layout = StoreLayout(
        store_id=store.id,
        hero_title=f"Selamat datang di {store.name}",
        hero_subtitle="Temukan produk pilihan kami dengan mudah dan cepat.",
        about_title=f"Tentang {store.name}",
        about_text="Kami menyediakan produk berkualitas untuk kebutuhan Anda.",
    )
    db.add(layout)
    for name, cat_slug in product_category_template(payload.store_category):
        db.add(Category(store_id=store.id, name=name, slug=cat_slug))
    await db.commit()

    user_bundle = await load_user_bundle(db, user.id)
    token = _create_user_token(user)
    response = JSONResponse(status_code=status.HTTP_201_CREATED, content=auth_payload(user_bundle))
    set_auth_cookie(response, token, request)
    return response


@router.post("/login")
async def login(payload: LoginRequest, request: Request, db: AsyncSession = Depends(get_db)) -> JSONResponse:
    email = payload.email.strip().lower()
    check_rate_limit(f"login:{client_ip(request)}:{email}", limit=10, window_seconds=300)
    fail_key = f"login-fail:{hashlib.sha256(email.encode('utf-8')).hexdigest()[:24]}"
    if rate_limit_peek(fail_key, 900) >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Terlalu banyak percobaan gagal. Coba lagi beberapa saat lagi.",
        )
    user = await db.scalar(select(User).where(User.email == email))
    if not user or not verify_password(payload.password, user.password_hash):
        rate_limit_hit(fail_key, 900)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email atau kata sandi salah")
    reset_rate_limit(fail_key)
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akun dinonaktifkan")

    token = _create_user_token(user)
    user_bundle = await load_user_bundle(db, user.id)
    response = JSONResponse(content=auth_payload(user_bundle))
    set_auth_cookie(response, token, request)
    return response


@router.post("/logout")
async def logout(request: Request, db: AsyncSession = Depends(get_db)) -> JSONResponse:
    token = request.cookies.get(settings.cookie_name)
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    if token:
        payload = decode_token(token)
        raw_sub = payload.get("sub") if payload else None
        if raw_sub:
            try:
                user_id = uuid.UUID(str(raw_sub))
            except ValueError:
                user_id = None
            if user_id:
                user = await db.scalar(select(User).where(User.id == user_id))
                if user:
                    user.token_version = int(user.token_version or 0) + 1
                    await db.commit()
    response = JSONResponse(content={"message": "Berhasil keluar"})
    response.delete_cookie(
        key=settings.cookie_name,
        path="/",
        samesite="lax",
        secure=_is_secure_request(request),
    )
    return response


@router.get("/me")
async def me(current: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> dict:
    user = await load_user_bundle(db, current.id)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesi tidak valid")
    return {
        "user": user_dict(user, user.profile, user.store),
        "store": store_dict(user.store) if user.store else None,
    }


@router.put("/profile")
async def update_profile(
    payload: ProfileUpdateRequest,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    user = await db.scalar(
        select(User).options(selectinload(User.profile), selectinload(User.store)).where(User.id == current.id)
    )
    if not user:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        user.phone = payload.phone.strip() or None
    profile = user.profile
    if not profile:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
    for field in ("bio", "address", "city", "province", "postal_code"):
        val = getattr(payload, field)
        if val is not None:
            setattr(profile, field, val.strip() or None)
    await db.commit()
    await db.refresh(profile)
    return {"user": user_dict(user, profile, user.store)}


@router.post("/change-password")
async def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    current: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> JSONResponse:
    user = await db.scalar(select(User).where(User.id == current.id))
    if not user or not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Kata sandi saat ini salah")
    user.password_hash = hash_password(payload.new_password)
    new_version = int(user.token_version or 0) + 1
    user.token_version = new_version
    await db.commit()
    token = create_access_token(str(user.id), user.role, new_version)
    response = JSONResponse(content={"message": "Kata sandi berhasil diubah"})
    set_auth_cookie(response, token, request)
    return response


FORGOT_PASSWORD_MESSAGE = (
    "Jika email terdaftar, instruksi reset akan dikirim. Untuk bantuan segera, hubungi administrator sistem."
)


def _hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _send_password_reset_email_safe(
    to_email: str, full_name: str, reset_url: str, expire_minutes: int
) -> None:
    try:
        send_password_reset_email(to_email, full_name, reset_url, expire_minutes)
    except Exception:
        logger.exception("Gagal mengirim email reset kata sandi ke %s", to_email)


@router.post("/forgot-password")
async def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> dict:
    check_rate_limit(f"forgot:{client_ip(request)}", limit=5, window_seconds=600)
    email_key = hashlib.sha256(payload.email.encode("utf-8")).hexdigest()[:24]
    check_rate_limit(f"forgot:addr:{email_key}", limit=3, window_seconds=900)

    user = await db.scalar(
        select(User).where(User.email == payload.email, User.is_active.is_(True))
    )
    if user:
        now = datetime.now(timezone.utc)
        await db.execute(
            delete(PasswordResetToken).where(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.expires_at < now,
            )
        )
        await db.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=now)
        )
        raw_token = secrets.token_urlsafe(32)
        expire_minutes = max(5, int(settings.password_reset_expire_minutes or 30))
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=_hash_reset_token(raw_token),
                expires_at=now + timedelta(minutes=expire_minutes),
            )
        )
        await db.commit()
        base_url = (settings.public_base_url or "https://apps.eaz-zy.site").rstrip("/")
        reset_url = f"{base_url}/reset-password?{urllib.parse.urlencode({'token': raw_token})}"
        background.add_task(
            _send_password_reset_email_safe,
            user.email,
            user.full_name,
            reset_url,
            expire_minutes,
        )
    return {"message": FORGOT_PASSWORD_MESSAGE}


@router.post("/reset-password")
async def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> JSONResponse:
    check_rate_limit(f"reset:{client_ip(request)}", limit=10, window_seconds=900)
    now = datetime.now(timezone.utc)
    token_hash = _hash_reset_token(payload.token)
    row = await db.scalar(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
    )
    if not row:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tautan reset tidak valid atau sudah kedaluwarsa",
        )
    user = await db.scalar(select(User).where(User.id == row.user_id))
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tautan reset tidak valid atau sudah kedaluwarsa",
        )
    user.password_hash = hash_password(payload.password)
    user.token_version = int(user.token_version or 0) + 1
    user.email_verified = True
    await db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
    await db.commit()
    response = JSONResponse(
        content={"message": "Kata sandi berhasil direset. Silakan masuk kembali."}
    )
    response.delete_cookie(
        key=settings.cookie_name,
        path="/",
        samesite="lax",
        secure=_is_secure_request(request),
    )
    return response
