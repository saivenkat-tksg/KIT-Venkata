---
name: db-model
description: Add a SQLAlchemy model (and optional Drizzle entry) to KIT — handles registration in main.py, runtime ALTER migrations, and FK back-references.
---

# db-model

Add a new database model to KIT, wiring it through SQLAlchemy (Python), runtime migrations, and optionally Drizzle ORM (TypeScript).

## When to use

When a new feature needs a new table — or when adding columns to an existing table.

---

## KIT uses two ORMs in parallel

| Layer | ORM | Location | Purpose |
|---|---|---|---|
| Python API | SQLAlchemy | `server_py/models/` | Core business data (15+ tables) |
| Node BFF | Drizzle ORM | `shared/schema.ts` | Users table + Replit integrations |

Most features only need SQLAlchemy. Add Drizzle entries only if the Node server needs to query the table directly.

---

## Step 1 — Create the SQLAlchemy model

Create `server_py/models/<name>.py`:

```python
from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Boolean, JSON
from sqlalchemy.orm import relationship
from ..database import Base


class MyModel(Base):
    __tablename__ = "my_models"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text)
    status = Column(String(50), default="active")
    metadata_json = Column(JSON)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Foreign key example:
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    project = relationship("Project", back_populates="my_models")
```

**Naming conventions:**
- Table name: plural snake_case (`test_runs`, `healing_proposals`)
- Class name: singular PascalCase (`TestRun`, `HealingProposal`)
- Always include `id`, `created_at`; add `updated_at` for mutable records

---

## Step 2 — Register the model in `server_py/main.py`

Add the import near the other model imports (so `Base.metadata.create_all()` sees it):

```python
from server_py.models.my_model import MyModel  # noqa: F401
```

The `noqa` comment suppresses "unused import" lint warnings — the import is needed for SQLAlchemy's metadata registry.

---

## Step 3 — Handle runtime migrations for new columns

KIT uses a `_run_migrations()` function in `server_py/main.py` that adds missing columns on startup (zero-downtime approach). If adding columns to an **existing** table:

```python
def _run_migrations():
    with engine.connect() as conn:
        # Add new column if it doesn't exist
        try:
            conn.execute(text(
                "ALTER TABLE my_models ADD COLUMN IF NOT EXISTS new_field VARCHAR(255)"
            ))
            conn.commit()
        except Exception as e:
            print(f"Migration note: {e}")
```

For **new tables**, `Base.metadata.create_all(bind=engine)` handles creation automatically — no manual migration needed.

---

## Step 4 — Add Pydantic schemas for the API

In the route file (or a dedicated `schemas/` file), define request/response shapes:

```python
from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class MyModelCreate(BaseModel):
    name: str
    description: Optional[str] = None
    project_id: int


class MyModelResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    status: str
    created_at: datetime

    class Config:
        from_attributes = True  # allows SQLAlchemy model → Pydantic
```

---

## Step 5 — Add back-reference on the parent model (if needed)

If you added a `ForeignKey` to `projects`, open `server_py/models/project.py` and add:

```python
my_models = relationship("MyModel", back_populates="project", cascade="all, delete-orphan")
```

---

## Step 6 — (Optional) Drizzle ORM for Node BFF

Only needed if Express/Node needs to query this table. In `shared/schema.ts`:

```typescript
import { pgTable, serial, text, timestamp, integer } from "drizzle-orm/pg-core";

export const myModels = pgTable("my_models", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  projectId: integer("project_id").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
```

Then run `npm run db:push` to sync the Drizzle schema to the database.

---

## Step 7 — Verify

```bash
# Restart FastAPI — it runs create_all on startup
python -m uvicorn server_py.main:app --host 0.0.0.0 --port 8000

# Check the table was created (psql or your DB client):
# SELECT table_name FROM information_schema.tables WHERE table_name = 'my_models';
```

---

## Common mistakes to avoid

- Forgetting the import in `main.py` — table won't be created even though the model exists
- Using `datetime.now()` instead of `datetime.utcnow` (KIT stores UTC)
- Adding a `NOT NULL` column to an existing table without a default — use `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ... DEFAULT ...`
- Defining relationships without matching `back_populates` on both sides
