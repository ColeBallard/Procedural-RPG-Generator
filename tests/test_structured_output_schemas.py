"""Structured-output schemas must tolerate grok-4-fast null / omitted fields."""
from app.scenarios.battle import BattleAdjudicationOut
from app.world_building.schemas import (
    ActionAdjudicationOut,
    BackgroundEventOut,
    BackgroundEventsOut,
    TurnResponseOut,
)


def test_action_adjudication_accepts_null_ability_and_dc():
    ruling = ActionAdjudicationOut.model_validate({
        'requires_check': False,
        'ability': None,
        'dc': None,
        'proficient': None,
        'advantage': None,
        'disadvantage': None,
        'time_cost_minutes': None,
        'reason': None,
    })
    assert ruling.requires_check is False
    assert ruling.ability is None
    assert ruling.dc is None
    assert ruling.proficient is False
    assert ruling.time_cost_minutes == 5
    assert ruling.reason == ''


def test_action_adjudication_still_accepts_legacy_defaults():
    ruling = ActionAdjudicationOut(
        requires_check=False, ability='strength', dc=10,
    )
    assert ruling.ability == 'strength'
    assert ruling.dc == 10


def test_background_event_derives_name_from_location_when_omitted():
    event = BackgroundEventOut.model_validate({
        'location_name': 'Keep',
        'description': 'Smoke on the horizon.',
        'type': 'incident',
        'participant_names': ['Marek'],
    })
    assert event.name == 'News from Keep'
    assert event.location_name == 'Keep'


def test_background_event_derives_name_from_description_when_location_missing():
    event = BackgroundEventOut.model_validate({
        'description': 'A caravan vanished overnight. Traders are worried.',
    })
    assert event.name == 'A caravan vanished overnight'


def test_background_events_out_accepts_omitted_event_name():
    payload = BackgroundEventsOut.model_validate({
        'events': [{
            'location_name': 'Keep',
            'description': 'The night watch doubled.',
            'participant_names': None,
        }],
    })
    assert len(payload.events) == 1
    assert payload.events[0].name == 'News from Keep'
    assert payload.events[0].participant_names == []


def test_turn_response_coerces_null_collections():
    payload = TurnResponseOut.model_validate({
        'narration': None,
        'dialogue': None,
        'new_characters': None,
        'scenario_trigger': None,
        'time_cost_minutes': None,
    })
    assert payload.narration == ''
    assert payload.dialogue == []
    assert payload.new_characters == []
    assert payload.scenario_trigger is None
    assert payload.time_cost_minutes is None


def test_battle_adjudication_accepts_null_ability_and_dc():
    ruling = BattleAdjudicationOut.model_validate({
        'ability': None,
        'dc': None,
        'proficient': None,
        'damage_bonus': None,
        'flavour': None,
        'miss_flavour': None,
    })
    assert ruling.ability == 'strength'
    assert ruling.dc == 12
    assert ruling.proficient is False
    assert ruling.damage_bonus == 0
    assert ruling.flavour == ''
