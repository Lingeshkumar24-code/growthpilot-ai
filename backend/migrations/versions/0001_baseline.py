"""Baseline: the schema as of v13.

Creates every table from the current models. Run this on an EMPTY database only.
Existing databases created by the app's create_all() should be marked with
`alembic stamp 0001` instead of being upgraded through this file.
Future schema changes must be explicit migrations, never edits to this file.
"""

from alembic import op

from app.db import Base
import app.models  # noqa: F401

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind())


def downgrade() -> None:
    # Drops every table. Only for disposable databases.
    Base.metadata.drop_all(bind=op.get_bind())
