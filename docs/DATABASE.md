# Database Schema

## Overview

The app uses SQLite for local persistence. The schema supports the MVP requirement of one board per signed-in user while keeping the data model ready for multiple users.

Relationships:

- One user has one board in the MVP.
- One board has many columns.
- One column has many cards.
- Cards belong to exactly one column at a time.

## Tables

### users

Stores application users. The MVP login is hardcoded to `user` and `password`, but the database keeps a password hash field so backend auth can move to real credential checks later.

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| id | INTEGER | Yes | Primary key |
| username | TEXT | Yes | Unique, case-sensitive login name |
| password_hash | TEXT | Yes | Hashed password for future auth |
| created_at | TEXT | Yes | UTC ISO 8601 timestamp |

Constraints:

- `username` is unique.
- `username` is not empty.

### boards

Stores a user's Kanban board. The MVP creates one board per user.

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| id | INTEGER | Yes | Primary key |
| user_id | INTEGER | Yes | Foreign key to `users.id` |
| name | TEXT | Yes | Board display name |
| created_at | TEXT | Yes | UTC ISO 8601 timestamp |
| updated_at | TEXT | Yes | UTC ISO 8601 timestamp |

Constraints:

- `user_id` references `users.id` with cascade delete.
- `user_id` is unique for the MVP one-board-per-user rule.
- `name` is not empty.

### columns

Stores fixed Kanban columns. Columns can be renamed and ordered, but the MVP does not create or delete columns.

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| id | INTEGER | Yes | Primary key |
| board_id | INTEGER | Yes | Foreign key to `boards.id` |
| title | TEXT | Yes | Column display title |
| position | INTEGER | Yes | Zero-based column order |
| created_at | TEXT | Yes | UTC ISO 8601 timestamp |

Constraints:

- `board_id` references `boards.id` with cascade delete.
- `(board_id, position)` is unique.
- `title` is not empty.
- `position` is zero or greater.

### cards

Stores task cards. A card's column and position define its current board location.

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| id | INTEGER | Yes | Primary key |
| column_id | INTEGER | Yes | Foreign key to `columns.id` |
| title | TEXT | Yes | Card title |
| details | TEXT | Yes | Card details, can be an empty string |
| position | INTEGER | Yes | Zero-based order inside the column |
| created_at | TEXT | Yes | UTC ISO 8601 timestamp |
| updated_at | TEXT | Yes | UTC ISO 8601 timestamp |

Constraints:

- `column_id` references `columns.id` with cascade delete.
- `(column_id, position)` is unique.
- `title` is not empty.
- `position` is zero or greater.

## Indexes

- `users.username` unique index for login lookup.
- `boards.user_id` unique index for loading the current user's board.
- `columns.board_id, columns.position` unique index for ordered board columns.
- `cards.column_id, cards.position` unique index for ordered cards in each column.

## Validation Rules

- Usernames are required and trimmed before insert.
- Board names, column titles, and card titles are required after trimming.
- Card details default to an empty string.
- Positions are integers starting at `0`.
- Move operations must update affected card positions in a single transaction.
- Timestamps are stored as UTC ISO 8601 strings.

## Example Queries

Create the MVP user:

```sql
INSERT INTO users (username, password_hash, created_at)
VALUES (:username, :password_hash, :now);
```

Create a board for a user:

```sql
INSERT INTO boards (user_id, name, created_at, updated_at)
VALUES (:user_id, :name, :now, :now);
```

Load a user's board:

```sql
SELECT id, user_id, name, created_at, updated_at
FROM boards
WHERE user_id = :user_id;
```

Load ordered columns:

```sql
SELECT id, board_id, title, position, created_at
FROM columns
WHERE board_id = :board_id
ORDER BY position ASC;
```

Load ordered cards for a board:

```sql
SELECT cards.id, cards.column_id, cards.title, cards.details, cards.position,
       cards.created_at, cards.updated_at
FROM cards
JOIN columns ON columns.id = cards.column_id
WHERE columns.board_id = :board_id
ORDER BY columns.position ASC, cards.position ASC;
```

Rename a column:

```sql
UPDATE columns
SET title = :title
WHERE id = :column_id AND board_id = :board_id;
```

Move a card:

```sql
UPDATE cards
SET column_id = :target_column_id,
    position = :target_position,
    updated_at = :now
WHERE id = :card_id;
```

Card moves should be wrapped with the position updates for the source and target columns in one transaction.
