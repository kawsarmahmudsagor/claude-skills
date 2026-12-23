---
name: backend-feature-scaffold
description: Scaffold a new backend feature in the user's FastAPI + async SQLAlchemy + Alembic + pytest stack. Use when adding a new resource/entity, model, endpoint, or CRUD API to Python backends like ApexChatAgent (src/apex/) or AIProjectManagement (backend/app/) — generates the SQLAlchemy model, Pydantic schemas, FastAPI router, wires it into the app factory, creates the Alembic migration, and writes pytest tests. Triggers on "add a model/endpoint/router", "new CRUD for X", "add a table", "scaffold the backend for X".
metadata:
  type: project
  stack: fastapi + sqlalchemy(async) + alembic + pydantic-settings + pytest
---

# Backend Feature Scaffold

Add a new feature to the user's FastAPI backends the way the codebase already does it. TDD is the house rule here — write the test first, then make it pass.

Two projects share this architecture. Match whichever you're in:

| | ApexChatAgent | AIProjectManagement |
|---|---|---|
| Source root | `my-agent/src/apex/` | `backend/app/` |
| Models | `db/models/*.py` | `models/*.py` |
| Schemas | `schemas/*.py` | `schemas/*.py` |
| Routers | `routers/*.py` | `routers/*.py` |
| Business logic | `services/*.py` | `services/*.py` |
| DB session dep | `db/session.py` → `get_session` | `core/database.py` / `core/deps.py` |
| App factory | `app.py` → `create_app()` | app factory / `main.py` |
| Settings | `settings.py` → `get_settings()` | `core/config.py` |
| Package manager | `uv` | `uv` |

**Always read a sibling feature first** as the live template (e.g. `products` in ApexChatAgent: `db/models/product.py`, `schemas/products.py`, `routers/products.py`, `services/product_service.py`, `tests/test_chat_schemas.py`). Copy its exact idioms rather than inventing new ones.

## The layers (routers do HTTP, services do DB, models are the ORM)

Keep the separation the codebase enforces: **routers** handle the HTTP layer and call **services**; **services** hold business/DB logic; **schemas** are the wire contract; **models** are the ORM.

### 1. Model — `db/models/<entity>.py`

```python
from sqlalchemy import Boolean, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from ..base import Base, TimestampMixin, uuid_pk

class Widget(TimestampMixin, Base):
    """One widget."""
    __tablename__ = "widgets"
    __table_args__ = (UniqueConstraint("slug", name="uq_widgets_slug"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    slug: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true", index=True
    )
```

Conventions: inherit `TimestampMixin` (server-defaulted `created_at`/`updated_at`), primary key via `uuid_pk()` (server-side `gen_random_uuid()` from pgcrypto), `Mapped[T]` typed columns, server defaults for bools/timestamps/JSONB, constraints + indexes declared inline. Register the model so Alembic autogenerate sees it (imported by the models package).

### 2. Schemas — `schemas/<entity>.py`

```python
from pydantic import BaseModel, ConfigDict

class WidgetOut(BaseModel):          # read model
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    slug: str
    name: str
    is_active: bool

class WidgetCreate(BaseModel):       # POST body
    slug: str
    name: str

class WidgetUpdate(BaseModel):       # PATCH — all optional
    name: str | None = None
    is_active: bool | None = None
```

Conventions: `Out` suffix for responses with `ConfigDict(from_attributes=True)`; `Create`/`Update` for writes; `Update` fields all optional with `None` defaults (PATCH semantics); paginated lists use a `Page` model (`items`, `total`, `page`, `page_size`).

### 3. Router — `routers/<entity>.py`

```python
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from ..db.session import get_session

logger = logging.getLogger("apex.routers.widgets")
router = APIRouter(prefix="/widgets", tags=["widgets"])
SessionDep = Annotated[AsyncSession, Depends(get_session)]

@router.get("", response_model=WidgetPage)
async def list_widgets(
    session: SessionDep,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 24,
) -> WidgetPage:
    ...
```

Conventions: `APIRouter(prefix=..., tags=...)`; a `SessionDep = Annotated[AsyncSession, Depends(get_session)]` alias for DB injection; response models as return annotations; query validation via `Annotated[int, Query(ge=..., le=...)]`; logger named `"apex.routers.<name>"`; DB work delegated to a service module.

### 4. Wire it in — `app.py` / `create_app()`

Add `app.include_router(widgets.router)` alongside the others.

### 5. Migration (Alembic)

Alembic lives at `my-agent/alembic/` (env.py + `versions/`). After the model exists:

```bash
uv run alembic revision --autogenerate -m "add widgets"
uv run alembic upgrade head
```

Then **review** the generated file. Match the existing style: header docstring, `revision`/`down_revision` chained, explicit constraint names via `op.f('pk_widgets')` / `op.f('uq_widgets_slug')`, server defaults via `sa.text(...)`. Reference: `alembic/versions/0001_initial_schema.py`.

### 6. Tests first — `tests/test_<feature>.py`

```python
from apex.schemas.widgets import WidgetOut

def test_widget_out_round_trips_from_orm():
    """WidgetOut serializes the fields the frontend depends on."""
    ...
```

Conventions: `tests/conftest.py` puts `src/` on `sys.path` and loads `.env.local`, so import as `from apex...`. `pytest-asyncio` is in `auto` mode (`asyncio_mode = "auto"` in `pyproject.toml`) — write `async def test_...` freely. Descriptive names + docstrings stating the scenario. Run:

```bash
uv run pytest tests/test_<feature>.py
```

## Checklist

- [ ] Read the nearest existing feature and copied its idioms
- [ ] Model in `db/models/`, imported so autogenerate sees it
- [ ] `Out` / `Create` / `Update` schemas
- [ ] Router with `SessionDep`, delegating to a service
- [ ] `include_router` in the app factory
- [ ] Migration autogenerated **and reviewed**, then `upgrade head`
- [ ] pytest tests (written first), passing via `uv run pytest`
