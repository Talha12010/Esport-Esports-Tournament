import os
from typing import Annotated

from fastapi import Header, HTTPException, status

from app.config import get_settings


def require_token(
    x_stats_token: Annotated[str | None, Header(alias="X-Stats-Token")] = None,
) -> None:
    expected = os.getenv("STATS_API_TOKEN") or get_settings().api_token
    if expected and x_stats_token != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid statistics service token.",
        )
