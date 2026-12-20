from math import pow


def expected_score(player_elo: float, opponent_elo: float) -> float:
    return 1.0 / (1.0 + pow(10.0, (opponent_elo - player_elo) / 400.0))


def outcome_score(outcome: str) -> float:
    return {"win": 1.0, "draw": 0.5, "loss": 0.0}[outcome]


def updated_elo(
    player_elo: float,
    opponent_elo: float,
    outcome: str,
    k_factor: int,
) -> tuple[float, float]:
    expected = expected_score(player_elo, opponent_elo)
    actual = outcome_score(outcome)
    new_rating = player_elo + k_factor * (actual - expected)
    return round(max(100.0, new_rating), 2), round(new_rating - player_elo, 2)
