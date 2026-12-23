from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "TarangAI API"
    app_env: str = "development"
    cors_origins: list[str] = ["http://localhost:3000"]

    # Where the Next.js app lives (used for payment return URLs / mock pay page)
    frontend_url: str = "http://localhost:3000"
    # Public HTTPS URL of this backend, if any (Cashfree webhooks need https)
    public_backend_url: str = ""

    # Local storage: merchant profile + inventory (SQLite), and product photos
    database_path: str = "data/tarang.db"
    uploads_dir: str = "data/uploads"

    # Shop defaults (used until a merchant finishes onboarding)
    shop_name: str = "Sharma Kirana Store"
    shop_city: str = "Bengaluru"
    merchant_language: str = "kn-IN"

    # Sarvam AI (speech-to-text, translation, text-to-speech)
    sarvam_api_key: str = ""
    sarvam_base_url: str = "https://api.sarvam.ai"
    sarvam_stt_model: str = "saaras:v4"
    sarvam_translate_model: str = "sarvam-translate:v1"
    sarvam_tts_model: str = "bulbul:v3"
    sarvam_tts_speaker: str = "priya"
    sarvam_tts_pace: float = 1.05
    # Image-capable model on Sarvam's V2 chat completions: identifies products from a photo
    sarvam_vision_model: str = "gemma4"
    # The agent's brain on Sarvam's V2 chat completions (tool calling + JSON): counter agent,
    # product extraction and romanised names. reasoning_effort: none | low | medium | high ("" = model default)
    sarvam_llm_model: str = "sarvam-105b"
    sarvam_llm_reasoning_effort: str = "none"

    # Counter camera: an RTSP URL, or a webcam number such as "0" for trying it out. Empty = off.
    counter_camera_url: str = ""
    # Smallest product to notice, as a share of the picture (0.01 = 1%)
    counter_camera_min_area: float = 0.01

    # Cashfree PG (orders + dynamic UPI QR)
    cashfree_app_id: str = ""
    cashfree_secret_key: str = ""
    cashfree_env: str = "sandbox"
    cashfree_api_version: str = "2026-01-01"
    cashfree_default_phone: str = "9999999999"
    # Optional Cashfree terminal (cf_terminal_id). When set, QRs are raised on the terminal first.
    cashfree_terminal_id: str = ""

    @property
    def sarvam_enabled(self) -> bool:
        return bool(self.sarvam_api_key.strip())

    @property
    def cashfree_enabled(self) -> bool:
        return bool(self.cashfree_app_id.strip() and self.cashfree_secret_key.strip())

    @property
    def cashfree_sandbox(self) -> bool:
        return self.cashfree_env.lower() not in ("prod", "production", "live")

    @property
    def cashfree_base_url(self) -> str:
        return "https://sandbox.cashfree.com/pg" if self.cashfree_sandbox else "https://api.cashfree.com/pg"

    @property
    def cashfree_terminal(self) -> int | None:
        tid = self.cashfree_terminal_id.strip()
        return int(tid) if tid.isdigit() else None


@lru_cache
def get_settings() -> Settings:
    return Settings()
