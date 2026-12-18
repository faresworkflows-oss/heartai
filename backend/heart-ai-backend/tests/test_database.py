import os

import pytest
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import Settings
from app.db.connector import Database


@pytest.mark.integration
def test_postgresql_connection() -> None:
    if os.getenv("RUN_DB_INTEGRATION_TESTS") != "1":
        pytest.skip("Set RUN_DB_INTEGRATION_TESTS=1 to test PostgreSQL")

    settings = Settings(_env_file=".env")
    if not settings.database_url:
        pytest.fail("DATABASE_URL is not configured")

    database = Database(settings)
    try:
        with database.session_factory() as session:
            value = session.execute(text("SELECT 1")).scalar_one()
            version = session.execute(
                text("SELECT * FROM pg_catalog.pg_version()")
            ).scalar_one()
    except SQLAlchemyError:
        raise RuntimeError("PostgreSQL connection failed") from None
    finally:
        database.dispose()

    assert value == 1
    assert version
