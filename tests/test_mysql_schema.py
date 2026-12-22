"""MySQL create_all must emit unsigned PK/FK columns that match ddl.sql."""
from sqlalchemy.dialects import mysql
from sqlalchemy.schema import CreateTable

from app.orm import Base, User, UserSettings


MYSQL = mysql.dialect()


def _mysql_type(column) -> str:
    return str(column.type.compile(dialect=MYSQL)).upper()


def test_user_settings_mysql_keys_are_unsigned():
    ddl = str(CreateTable(UserSettings.__table__).compile(dialect=MYSQL)).upper()
    assert 'INTEGER UNSIGNED' in ddl or 'INTEGER(UNSIGNED=TRUE)' in ddl.replace(' ', '')
    assert 'UNSIGNED' in _mysql_type(UserSettings.__table__.c.id)
    assert 'UNSIGNED' in _mysql_type(UserSettings.__table__.c.user_id)
    assert 'UNSIGNED' in _mysql_type(User.__table__.c.id)


def test_mysql_foreign_keys_match_referenced_signedness():
    mismatches = []
    for table in Base.metadata.sorted_tables:
        for fk in table.foreign_keys:
            local = _mysql_type(fk.parent)
            remote = _mysql_type(fk.column)
            local_unsigned = 'UNSIGNED' in local
            remote_unsigned = 'UNSIGNED' in remote
            if local_unsigned != remote_unsigned:
                mismatches.append(
                    f'{table.name}.{fk.parent.name} ({local}) -> '
                    f'{fk.column.table.name}.{fk.column.name} ({remote})'
                )
    assert mismatches == []


def test_mysql_primary_keys_are_unsigned():
    signed = []
    for table in Base.metadata.sorted_tables:
        for column in table.primary_key.columns:
            compiled = _mysql_type(column)
            if 'INT' in compiled and 'UNSIGNED' not in compiled:
                signed.append(f'{table.name}.{column.name} ({compiled})')
    assert signed == []
