from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


Outcome = Literal["win", "loss", "draw"]


class StatEventIn(BaseModel):
    event_id: str = Field(min_length=1, max_length=128)
    player_id: int = Field(gt=0)
    game_id: int = Field(gt=0)
    match_id: int | None = Field(default=None, gt=0)
    outcome: Outcome
    eliminations: int = Field(default=0, ge=0, le=1000)
    placement: int | None = Field(default=None, ge=1)
    points: float = Field(default=0, ge=0, le=1_000_000)
    opponent_elo: float | None = Field(default=None, ge=0, le=10_000)


class IngestRequest(BaseModel):
    events: list[StatEventIn] = Field(min_length=1, max_length=1000)


class IngestResult(BaseModel):
    processed: int
    skipped: int
    ratings: list["PlayerRatingOut"]


class PlayerRatingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    player_id: int
    game_id: int
    elo: float
    matches_played: int
    wins: int
    losses: int
    draws: int
    eliminations: int
    points: float
    updated_at: datetime


class LeaderboardEntry(BaseModel):
    rank: int
    player_id: int
    game_id: int
    elo: float
    matches_played: int
    wins: int
    win_rate: float


class HealthResponse(BaseModel):
    status: str
    environment: str
