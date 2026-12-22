"""Release-phase setup must apply the same schema extras as app boot."""
from sqlalchemy import create_engine, inspect, text

from app.db import reset_engine
from app.orm import Base
from scripts.app_setup import main as app_setup_main


def _columns(engine, table):
    return {c['name'] for c in inspect(engine).get_columns(table)}


def test_app_setup_applies_full_schema_extras(tmp_path, monkeypatch):
    db_path = tmp_path / 'release.db'
    url = f'sqlite:///{db_path}'
    monkeypatch.setenv('DATABASE_URL', url)
    monkeypatch.setenv('AUTO_MIGRATE', '1')
    monkeypatch.setenv('AUTO_SEED_NAMES', '0')
    reset_engine()

    engine = create_engine(url)
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(text('DROP TABLE UserSettings'))
        conn.execute(text('ALTER TABLE Characters DROP COLUMN voice_id'))
        conn.execute(text(
            'ALTER TABLE CharacterRelationships '
            'RENAME COLUMN relationship_type TO relationship'
        ))
        conn.execute(text('DROP INDEX IF EXISTS ix_Users_google_id'))
        conn.execute(text('ALTER TABLE Users DROP COLUMN google_id'))
        conn.execute(text('ALTER TABLE Settings ADD COLUMN classes TEXT'))
        conn.execute(text('ALTER TABLE Seeds DROP COLUMN naming_themes'))
    engine.dispose()
    reset_engine()

    assert app_setup_main() == 0

    engine = create_engine(url)
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    assert 'UserSettings' in tables
    assert 'voice_id' in _columns(engine, 'Characters')
    rel_cols = _columns(engine, 'CharacterRelationships')
    assert 'relationship_type' in rel_cols
    assert 'relationship' not in rel_cols
    assert 'google_id' in _columns(engine, 'Users')
    assert 'classes' not in _columns(engine, 'Settings')
    assert 'naming_themes' in _columns(engine, 'Seeds')
    engine.dispose()
    reset_engine()
