from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from environment variables or backend/.env."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"
    database_url: str = "postgresql+psycopg://presensync:presensync@localhost:5432/presensync"

    jwt_secret: str = Field(min_length=32)
    qr_signing_secret: str = Field(min_length=32)
    access_token_minutes: int = 30
    refresh_token_days: int = 7

    # Comma separated list of exact origins, e.g. "https://app.example.com,http://localhost:5173"
    cors_origins: str = "http://localhost:5173"

    qr_rotation_seconds: int = 15
    face_match_threshold: float = 0.5
    default_geofence_radius_m: int = 100
    max_gps_accuracy_m: int = 150

    login_rate_limit_per_minute: int = 10
    checkin_rate_limit_per_minute: int = 12

    @field_validator("database_url")
    @classmethod
    def normalize_db_url(cls, v: str) -> str:
        # Hosted providers often hand out postgres:// URLs; SQLAlchemy needs the driver name.
        if v.startswith("postgres://"):
            v = "postgresql+psycopg://" + v.removeprefix("postgres://")
        elif v.startswith("postgresql://"):
            v = "postgresql+psycopg://" + v.removeprefix("postgresql://")
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
