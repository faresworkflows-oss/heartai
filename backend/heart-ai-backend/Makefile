UV ?= uv
PYTHON ?= python3.12

.PHONY: install start lint lint-fix format test

install:
	$(UV) sync --extra dev --python $(PYTHON)

start:
	$(UV) run --project . uvicorn app.main:app --reload --app-dir src

lint:
	$(UV) run --project . --extra dev ruff check .

lint-fix:
	$(UV) run --project . --extra dev ruff check --fix .

format:
	$(UV) run --project . --extra dev ruff format .

test:
	$(UV) run --project . --extra dev pytest
