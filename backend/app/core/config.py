import os
import sys
from pathlib import Path


def _load_dotenv() -> None:
    """Load key=value pairs from backend/.env if present without overriding existing env vars."""
    if os.getenv("PYTEST_CURRENT_TEST") or "pytest" in sys.modules:
        return
    env_path = Path(__file__).resolve().parents[2] / ".env"
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, value)


_load_dotenv()


class Settings:
    """Runtime settings read from environment variables.

    JWT_SECRET must be set in any non-local deployment. The default exists only
    so local development works without configuration.
    """

    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./growthpilot.db")
    jwt_secret: str = os.getenv("JWT_SECRET", "dev-only-insecure-secret-change-me")
    jwt_expires_minutes: int = int(os.getenv("JWT_EXPIRES_MINUTES", "1440"))
    # Off by default. "openai_compatible" needs all three values below; nothing is called without them.
    llm_provider: str = os.getenv("LLM_PROVIDER", "template")
    llm_base_url: str = os.getenv("LLM_BASE_URL", "")
    llm_api_key: str = os.getenv("LLM_API_KEY", "")
    llm_model: str = os.getenv("LLM_MODEL", "")
    # Optional SMTP (e.g. Gmail SMTP with App Password) for real follow-up delivery.
    smtp_host: str = os.getenv("SMTP_HOST", "")
    smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
    smtp_user: str = os.getenv("SMTP_USER", "")
    smtp_password: str = os.getenv("SMTP_PASSWORD", "")
    smtp_from: str = os.getenv("SMTP_FROM", "")
    smtp_use_tls: bool = os.getenv("SMTP_USE_TLS", "true").lower() in ("1", "true", "yes")
    # Optional Bright Data Web Unlocker / Scraper API
    brightdata_api_key: str = os.getenv("BRIGHTDATA_API_KEY", "")
    brightdata_zone: str = os.getenv("BRIGHTDATA_ZONE", "web_unlocker1")
    cors_origins: list[str] = [
        origin.strip() for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if origin.strip()
    ]


settings = Settings()
