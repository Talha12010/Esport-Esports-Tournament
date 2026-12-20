from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "ARENA X Statistics Service"
    environment: str = "development"
    database_url: str = "sqlite:///./data/stats.db"
    api_token: str = ""
    elo_k_factor: int = 24
    elo_default_rating: int = 1200


@lru_cache
def get_settings() -> Settings:
    return Settings()
