from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.dependencies import require_token
from app.models import PlayerRating, ProcessedEvent
from app.schemas import (
    IngestRequest,
    IngestResult,
    LeaderboardEntry,
    PlayerRatingOut,
)
from app.services.elo import updated_elo

router = APIRouter(prefix="/api/stats", tags=["statistics"], dependencies=[Depends(require_token)])
DbSession = Annotated[Session, Depends(get_db)]


@router.post("/ingest", response_model=IngestResult)
def ingest(payload: IngestRequest, db: DbSession) -> IngestResult:
    settings = get_settings()
    processed = 0
    skipped = 0
    touched: dict[tuple[int, int], PlayerRating] = {}

    for event in payload.events:
        duplicate = db.scalar(select(ProcessedEvent.id).where(ProcessedEvent.event_id == event.event_id))
        if duplicate is not None:
            skipped += 1
            continue

        rating = db.scalar(
            select(PlayerRating).where(
                PlayerRating.player_id == event.player_id,
                PlayerRating.game_id == event.game_id,
            )
        )
        if rating is None:
            rating = PlayerRating(
                player_id=event.player_id,
                game_id=event.game_id,
                elo=settings.elo_default_rating,
            )
            db.add(rating)
            db.flush()

        opponent_elo = event.opponent_elo or settings.elo_default_rating
        new_elo, _delta = updated_elo(rating.elo, opponent_elo, event.outcome, settings.elo_k_factor)

        rating.elo = new_elo
        rating.matches_played += 1
        rating.wins += 1 if event.outcome == "win" else 0
        rating.losses += 1 if event.outcome == "loss" else 0
        rating.draws += 1 if event.outcome == "draw" else 0
        rating.eliminations += event.eliminations
        rating.points += event.points
        rating.last_match_id = event.match_id

        db.add(
            ProcessedEvent(
                event_id=event.event_id,
                event_type="match_result",
                player_id=event.player_id,
                game_id=event.game_id,
                match_id=event.match_id,
                payload=event.model_dump(),
            )
        )
        touched[(event.player_id, event.game_id)] = rating
        processed += 1

    db.commit()

    return IngestResult(
        processed=processed,
        skipped=skipped,
        ratings=[PlayerRatingOut.model_validate(rating) for rating in touched.values()],
    )


@router.get("/players/{player_id}", response_model=list[PlayerRatingOut])
def player_ratings(player_id: int, db: DbSession) -> list[PlayerRatingOut]:
    ratings = db.scalars(
        select(PlayerRating).where(PlayerRating.player_id == player_id).order_by(PlayerRating.game_id)
    ).all()
    if not ratings:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No ratings for this player yet.")
    return [PlayerRatingOut.model_validate(rating) for rating in ratings]


@router.get("/leaderboard", response_model=list[LeaderboardEntry])
def leaderboard(
    db: DbSession,
    game_id: int | None = Query(default=None, gt=0),
    limit: int = Query(default=25, ge=1, le=100),
) -> list[LeaderboardEntry]:
    query = select(PlayerRating).order_by(PlayerRating.elo.desc(), PlayerRating.wins.desc())
    if game_id is not None:
        query = query.where(PlayerRating.game_id == game_id)
    ratings = db.scalars(query.limit(limit)).all()

    return [
        LeaderboardEntry(
            rank=index + 1,
            player_id=rating.player_id,
            game_id=rating.game_id,
            elo=rating.elo,
            matches_played=rating.matches_played,
            wins=rating.wins,
            win_rate=round((rating.wins / rating.matches_played) * 100, 2) if rating.matches_played else 0.0,
        )
        for index, rating in enumerate(ratings)
    ]
