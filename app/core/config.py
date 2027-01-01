from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "EazZy Apps API"
    environment: str = "production"
    database_url: str = "postgresql+asyncpg://eazzy_apps:change-me@127.0.0.1:5432/eazzy_apps"
    allowed_origins: str = "https://apps.eaz-zy.site"
    secret_key: str = "change-me"
    media_root: str = "storage/media"
    private_storage_root: str = "storage/payment-proofs"
    log_level: str = "info"

    cookie_name: str = "eazzy_session"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7
    max_upload_bytes: int = 5 * 1024 * 1024
    max_upload_mb: int = 5

    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "https://apps.eaz-zy.site/api/auth/google/callback"

    public_base_url: str = "https://apps.eaz-zy.site"
    mail_from: str = "no-reply@eaz-zy.site"
    smtp_host: str = "127.0.0.1"
    smtp_port: int = 25
    smtp_timeout_seconds: int = 20
    password_reset_expire_minutes: int = 30

    # Firebase / FCM Web Push. Dibuat kosong/placeholder sampai konfigurasi final.
    fcm_enabled: bool = False
    firebase_project_id: str = ""
    firebase_api_key: str = ""
    firebase_auth_domain: str = ""
    firebase_messaging_sender_id: str = ""
    firebase_app_id: str = ""
    firebase_vapid_key: str = ""
    firebase_service_account_file: str = ""

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def google_enabled(self) -> bool:
        return bool(self.google_client_id.strip() and self.google_client_secret.strip())

    @property
    def firebase_web_config(self) -> dict | None:
        if not self.fcm_enabled:
            return None
        project_id = self.firebase_project_id.strip()
        api_key = self.firebase_api_key.strip()
        app_id = self.firebase_app_id.strip()
        sender_id = self.firebase_messaging_sender_id.strip()
        vapid_key = self.firebase_vapid_key.strip()
        if not all((project_id, api_key, app_id, sender_id, vapid_key)):
            return None
        return {
            "apiKey": api_key,
            "authDomain": self.firebase_auth_domain.strip() or f"{project_id}.firebaseapp.com",
            "projectId": project_id,
            "messagingSenderId": sender_id,
            "appId": app_id,
            "vapidKey": vapid_key,
        }

    @property
    def fcm_server_enabled(self) -> bool:
        if not self.fcm_enabled:
            return False
        project_id = self.firebase_project_id.strip()
        sa_file = self.firebase_service_account_file.strip()
        if not (project_id and sa_file):
            return False
        from pathlib import Path

        return Path(sa_file).is_file()


@lru_cache
def get_settings() -> Settings:
    return Settings()
