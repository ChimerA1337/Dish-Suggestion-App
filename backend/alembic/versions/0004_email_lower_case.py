"""email addresses in lower case, and unique whatever the case

Revision ID: 0004_email_lower_case
Revises: 0003_price_sources
Create Date: 2026-12-18 00:00:00

Stops with a message, and changes nothing, if two accounts have the same address in different case.
A person must then decide which one to keep.
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0004_email_lower_case"
down_revision: Union[str, None] = "0003_price_sources"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # In SQL, so that it is also part of a script made with --sql.
    op.execute(
        """
        DO $$
        DECLARE pairs integer;
        BEGIN
            SELECT count(*) INTO pairs FROM (
                SELECT 1 FROM users GROUP BY lower(trim(email)) HAVING count(*) > 1
            ) AS same_address;
            IF pairs > 0 THEN
                RAISE EXCEPTION 'Nothing was changed: % email address(es) belong to more than one '
                    'account when upper and lower case are treated as the same. Decide which '
                    'accounts to keep, then run this migration again.', pairs;
            END IF;
        END $$
        """
    )
    op.execute("UPDATE users SET email = lower(trim(email)) WHERE email <> lower(trim(email))")
    op.execute("CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email))")


def downgrade() -> None:
    op.drop_index("uq_users_email_lower", "users")
