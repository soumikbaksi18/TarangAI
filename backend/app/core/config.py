from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "TarangAI API"
    app_env: str = "development"
    cors_origins: list[str] = ["http://localhost:3000"]

    sarvam_api_key: str = ""

    cashfree_app_id: str = ""
    cashfree_secret_key: str = ""
    cashfree_env: str = "sandbox"


@lru_cache
def get_settings() -> Settings:
    return Settings()
