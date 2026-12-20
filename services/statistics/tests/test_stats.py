def event(event_id="evt-1", player_id=1, game_id=2, outcome="win", **overrides):
    payload = {
        "event_id": event_id,
        "player_id": player_id,
        "game_id": game_id,
        "match_id": 99,
        "outcome": outcome,
        "eliminations": 5,
        "placement": 1,
        "points": 3,
    }
    payload.update(overrides)
    return payload


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_ingest_is_idempotent_and_updates_elo(client):
    first = client.post("/api/stats/ingest", json={"events": [event()]})
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["processed"] == 1
    assert body["skipped"] == 0
    rating = body["ratings"][0]
    assert rating["elo"] == 1212.0
    assert rating["matches_played"] == 1
    assert rating["wins"] == 1
    assert rating["eliminations"] == 5

    duplicate = client.post("/api/stats/ingest", json={"events": [event()]})
    assert duplicate.status_code == 200
    assert duplicate.json()["processed"] == 0
    assert duplicate.json()["skipped"] == 1

    player = client.get("/api/stats/players/1")
    assert player.status_code == 200
    assert player.json()[0]["matches_played"] == 1


def test_elo_respects_opponent_strength(client):
    response = client.post(
        "/api/stats/ingest",
        json={"events": [event(event_id="evt-strong", outcome="win", opponent_elo=1600)]},
    )
    assert response.status_code == 200
    rating = response.json()["ratings"][0]
    assert 1221 <= rating["elo"] <= 1223


def test_leaderboard_orders_by_elo(client):
    client.post(
        "/api/stats/ingest",
        json={
            "events": [
                event(event_id="evt-win", player_id=7, outcome="win"),
                event(event_id="evt-loss", player_id=8, outcome="loss"),
            ]
        },
    )
    response = client.get("/api/stats/leaderboard", params={"game_id": 2})
    assert response.status_code == 200
    board = response.json()
    assert board[0]["player_id"] == 7
    assert board[0]["rank"] == 1
    assert board[0]["win_rate"] == 100.0
    assert board[1]["player_id"] == 8


def test_token_is_enforced_when_configured(client, monkeypatch):
    monkeypatch.setenv("STATS_API_TOKEN", "secret-token")
    unauthorized = client.post("/api/stats/ingest", json={"events": [event()]})
    assert unauthorized.status_code == 401

    authorized = client.post(
        "/api/stats/ingest",
        json={"events": [event()]},
        headers={"X-Stats-Token": "secret-token"},
    )
    assert authorized.status_code == 200


def test_validation_rejects_bad_payload(client):
    response = client.post("/api/stats/ingest", json={"events": [event(outcome="invalid")]})
    assert response.status_code == 422

    empty = client.post("/api/stats/ingest", json={"events": []})
    assert empty.status_code == 422
