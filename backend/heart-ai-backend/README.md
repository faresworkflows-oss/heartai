# HeartAI Backend

FastAPI backend boilerplate for the HeartAI frontend. It is intentionally
separate from the frontend repository and contains the API, authentication,
business services, repositories, and third-party client integrations.

## Structure

```text
src/app/
├── api/
│   ├── routes/       # HTTP endpoints
│   ├── schemas/      # Request and response models
│   ├── dependencies.py
│   └── router.py
├── services/         # Business workflows
├── db/
│   ├── connector.py
│   ├── models/
│   ├── migrations/
│   └── repositories/
├── integrations/
│   ├── supabase/     # Video storage and authentication
│   └── third_party/  # Claude and HeyGen
├── core/
│   └── config.py     # Environment configuration
└── main.py           # Application factory and composition root
```

## Setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
```

Alternatively, use the Makefile:

```bash
make install
make start
```

Available commands:

```bash
make lint       # Check lint errors
make lint-fix   # Fix lint errors
make format     # Format source and tests
make test       # Run tests
```

The PostgreSQL integration test is skipped by default. To run it:

```bash
RUN_DB_INTEGRATION_TESTS=1 pytest tests/test_database.py
```

For production, use `.env.prod.example` as a template and provide the real
secrets through your deployment platform:

```bash
cp .env.prod.example .env
```

Fill in the PostgreSQL, Supabase, Anthropic, and HeyGen values in `.env`, then
run:

```bash
uvicorn app.main:app --reload --app-dir src
```

Run PostgreSQL migrations before starting the API:

```bash
alembic upgrade head
```

The API is available at `http://localhost:8000`. Interactive documentation is
available at `/docs`.

## PostgreSQL setup

Set `DATABASE_URL` to a PostgreSQL connection string. Alembic creates and
updates the `video_jobs` table. SQLAlchemy models live in `db/models`,
and database repositories live in `db/repositories`.

## Supabase setup

Create a storage bucket named `videos` (or set `SUPABASE_VIDEO_BUCKET`).
Supabase is used for video storage and authentication, not application data.

## Authentication

Protected routes expect `Authorization: Bearer <supabase-access-token>`.
Set `AUTH_ENABLED=false` only for local development. The auth dependency
validates the token with Supabase Auth.

## Client helpers

The `integrations` adapters expose reusable operations:

- Supabase: upload/download, public URLs, signed URLs, and access-token user
  lookup.
- Claude: text generation and JSON generation.
- HeyGen: create videos, retrieve video status, list avatars, and list voices.

Services and repositories should call these helpers instead of reaching into
the third-party SDKs directly.

## Tests

```bash
pytest
ruff check .
```

