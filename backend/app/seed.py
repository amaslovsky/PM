from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from backend.app.auth import AUTH_PASSWORD_HASH, AUTH_USERNAME
from backend.app.models import Board, Card, Column, User, utc_now


SEED_COLUMNS = [
    {
        "title": "Backlog",
        "cards": [
            ("Align roadmap themes", "Draft quarterly themes with impact statements and metrics."),
            ("Gather customer signals", "Review support tags, sales notes, and churn feedback."),
        ],
    },
    {
        "title": "Discovery",
        "cards": [
            ("Prototype analytics view", "Sketch initial dashboard layout and key drill-downs."),
        ],
    },
    {
        "title": "In Progress",
        "cards": [
            ("Refine status language", "Standardize column labels and tone across the board."),
            ("Design card layout", "Add hierarchy and spacing for scanning dense lists."),
        ],
    },
    {
        "title": "Review",
        "cards": [
            ("QA micro-interactions", "Verify hover, focus, and loading states."),
        ],
    },
    {
        "title": "Done",
        "cards": [
            ("Ship marketing page", "Final copy approved and asset pack delivered."),
            ("Close onboarding sprint", "Document release notes and share internally."),
        ],
    },
]


def seed_database(session_factory: sessionmaker[Session]) -> None:
    with session_factory() as db:
        user = db.scalar(select(User).where(User.username == AUTH_USERNAME))
        if user:
            return

        now = utc_now()
        user = User(username=AUTH_USERNAME, password_hash=AUTH_PASSWORD_HASH, created_at=now)
        board = Board(name="Kanban Studio", user=user, created_at=now, updated_at=now)

        for column_position, column_data in enumerate(SEED_COLUMNS):
            column = Column(
                board=board,
                title=column_data["title"],
                position=column_position,
                created_at=now,
            )
            for card_position, (title, details) in enumerate(column_data["cards"]):
                column.cards.append(
                    Card(
                        title=title,
                        details=details,
                        position=card_position,
                        created_at=now,
                        updated_at=now,
                    )
                )
            board.columns.append(column)

        db.add(user)
        db.commit()
