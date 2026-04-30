"""
InterviewIQ Configuration
Using pydantic-settings for typed environment configuration.
"""

from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""
    
    # Gemini API Configuration
    gemini_api_key: str = ""
    llm_model: str = "gemini-2.0-flash"
    
    # Interview Configuration
    max_turns: int = 7
    
    # Server Configuration
    port: int = 8000
    host: str = "0.0.0.0"
    
    # CORS Configuration
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3000"]
    
    model_config = {
        "protected_namespaces": ("settings_",),
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "extra": "ignore"
    }


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()