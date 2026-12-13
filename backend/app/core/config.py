import os


def database_url_from_env() -> str:
    url = os.getenv("DATABASE_URL", "sqlite:///./growthpilot.db")
    for scheme in ("postgres://", "postgresql://"):
        if url.startswith(scheme):
            return "postgresql+psycopg://" + url[len(scheme):]
    return url


class Settings:
    """Runtime settings read from environment variables.

    JWT_SECRET must be set in any non-local deployment. The default exists only
    so local development works without configuration.
    """

    database_url: str = database_url_from_env()
    jwt_secret: str = os.getenv("JWT_SECRET", "dev-only-insecure-secret-change-me")
    jwt_expires_minutes: int = int(os.getenv("JWT_EXPIRES_MINUTES", "1440"))
    # Off by default. "openai_compatible" needs all three values below; nothing is called without them.
    llm_provider: str = os.getenv("LLM_PROVIDER", "template")
    llm_base_url: str = os.getenv("LLM_BASE_URL", "")
    llm_api_key: str = os.getenv("LLM_API_KEY", "")
    llm_model: str = os.getenv("LLM_MODEL", "")
    llm_access_code: str = os.getenv("LLM_ACCESS_CODE", "")
    cors_origins: list[str] = [
        origin.strip() for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if origin.strip()
    ]


settings = Settings()
