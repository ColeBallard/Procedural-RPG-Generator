"""Tests for ``POST /api/seed/<seed_id>/turn/stream``."""
import json
from datetime import datetime
from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.orm import Base, Character, Location, Seed, TranscriptEntry
from app.services import transcript_service
from app.world_building.schemas import (
    ActionAdjudicationOut, BackgroundEventsOut, TurnResponseOut,
)
from tests.helpers import make_app


def _parse_sse_events(body):
    events = []
    for chunk in body.split('\n\n'):
        chunk = chunk.strip()
        if not chunk:
            continue
        for line in chunk.split('\n'):
            if line.startswith('data: '):
                events.append(json.loads(line[len('data: '):]))
    return events


@pytest.fixture
def session_factory():
    engine = create_engine(
        'sqlite:///:memory:',
        connect_args={'check_same_thread': False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine)


@pytest.fixture
def app(session_factory):
    return make_app(session_factory, min_grok='mock-model')


@pytest.fixture
def client(app):
    from tests.helpers import CompatClient
    return CompatClient(app)


def _seed_ready_world(session_factory, seed_id=1, current_turn=1):
    s = session_factory()
    s.add(Seed(id=seed_id, current_turn=current_turn,
               created_at=datetime.now(), updated_at=datetime.now()))
    s.commit()
    s.add(Character(seed_id=seed_id, main_character=True, alive=True,
                    name='Hero', race='Human', gender=True, level=1,
                    current_health=100, max_health=100, current_currency=0))
    s.add(Location(seed_id=seed_id, name='Hamlet', description='A quiet hamlet',
                   type='village', climate='temperate', terrain='plains'))
    s.commit()
    s.close()


def _fake_gpt_service(narration='You step forward.', suggestions=None, ruling=None):
    if suggestions is None:
        suggestions = ['Look around', 'Talk to a villager', 'Head north', 'Rest']
    if ruling is None:
        ruling = ActionAdjudicationOut(
            requires_check=False, ability=None, dc=None,
        )
    turn_payload = TurnResponseOut(narration=narration)

    def _dispatch(prompt, schema, *args, **kwargs):
        if schema is ActionAdjudicationOut:
            return ruling
        if schema is BackgroundEventsOut:
            return BackgroundEventsOut(events=[])
        return turn_payload

    svc = MagicMock()
    svc.get_structured.side_effect = _dispatch
    svc.get_response.return_value = json.dumps({'suggestions': suggestions})
    return svc


@patch('app.routes._make_gpt_service')
def test_turn_stream_emits_progress_and_complete_payload(
        mock_make, client, session_factory):
    _seed_ready_world(session_factory)
    mock_make.return_value = _fake_gpt_service(
        narration='The wind stirs the grass as you take your first step.',
        suggestions=['Walk to the well', 'Greet the blacksmith',
                     'Inspect the cart', 'Sit and listen'],
    )

    response = client.post(
        '/api/seed/1/turn/stream',
        data=json.dumps({'action': 'Look around'}),
        content_type='application/json',
    )

    assert response.status_code == 200
    assert response.mimetype == 'text/event-stream'
    events = _parse_sse_events(response.get_data(as_text=True))

    progress_events = [e for e in events if e['type'] == 'progress']
    complete_events = [e for e in events if e['type'] == 'complete']
    error_events = [e for e in events if e['type'] == 'error']

    assert error_events == []
    assert len(progress_events) >= 1
    assert any('Arbiter' in (e.get('message') or '') for e in progress_events)
    assert len(complete_events) == 1
    payload = complete_events[0]
    assert payload['success'] is True
    assert 'wind stirs' in payload['narration']
    assert payload['suggestions'] == [
        'Walk to the well', 'Greet the blacksmith',
        'Inspect the cart', 'Sit and listen',
    ]
    assert payload['turn'] == 2

    s = session_factory()
    rows = s.query(TranscriptEntry).order_by(TranscriptEntry.id).all()
    s.close()
    kinds = [r.kind for r in rows]
    assert kinds == [transcript_service.KIND_PLAYER_INPUT,
                     transcript_service.KIND_NARRATION]


def test_turn_stream_returns_400_on_empty_action(client, session_factory):
    _seed_ready_world(session_factory)
    response = client.post(
        '/api/seed/1/turn/stream',
        data=json.dumps({'action': '   '}),
        content_type='application/json',
    )
    assert response.status_code == 400
    assert response.get_json()['success'] is False


@patch('app.routes._make_gpt_service')
def test_turn_stream_emits_error_event_when_narration_fails(
        mock_make, client, session_factory):
    _seed_ready_world(session_factory)
    svc = MagicMock()
    svc.get_structured.side_effect = RuntimeError('LLM unavailable')
    mock_make.return_value = svc

    response = client.post(
        '/api/seed/1/turn/stream',
        data=json.dumps({'action': 'Try a risky move'}),
        content_type='application/json',
    )

    assert response.status_code == 200
    events = _parse_sse_events(response.get_data(as_text=True))
    error_events = [e for e in events if e['type'] == 'error']
    complete_events = [e for e in events if e['type'] == 'complete']
    assert complete_events == []
    assert len(error_events) == 1
    assert error_events[0]['message']
    assert error_events[0].get('status') == 502

    s = session_factory()
    rows = s.query(TranscriptEntry).all()
    seed = s.query(Seed).filter(Seed.id == 1).one()
    s.close()
    assert len(rows) == 1
    assert rows[0].kind == transcript_service.KIND_PLAYER_INPUT
    assert seed.current_turn == 1


@patch('app.routes._make_gpt_service')
def test_sync_turn_still_works_with_null_adjudication_fields(
        mock_make, client, session_factory):
    _seed_ready_world(session_factory)
    mock_make.return_value = _fake_gpt_service()

    response = client.post(
        '/api/seed/1/turn',
        data=json.dumps({'action': 'Look around'}),
        content_type='application/json',
    )
    assert response.status_code == 200
    body = response.get_json()
    assert body['success'] is True
    assert body['turn'] == 2


@patch('app.routes._make_gpt_service')
def test_turn_stream_cleans_up_progress_queue(mock_make, client, session_factory):
    from app.routes import progress_queues

    _seed_ready_world(session_factory)
    mock_make.return_value = _fake_gpt_service()
    initial = len(progress_queues)

    response = client.post(
        '/api/seed/1/turn/stream',
        data=json.dumps({'action': 'Wait'}),
        content_type='application/json',
    )
    response.get_data()
    assert len(progress_queues) == initial
