---
name: add-feature
description: Scaffold a full-stack feature for KIT across FastAPI backend + React frontend, following the existing route/service/model + page/sidebar conventions.
---

# add-feature

Scaffold a complete full-stack feature for KIT (Ksquare Intelligent Testing Platform).

## What this skill does

When the user asks to add a new feature (e.g. `/add-feature sprint-analytics`), implement it across all three layers of the stack:

1. **Python FastAPI backend** (`server_py/`)
2. **React frontend** (`client/src/`)
3. **Express BFF wiring** (proxy is already generic — usually no changes needed)

---

## Step 1 — Understand the scope

Ask (or infer from context):
- What is the feature name? (used for file naming, routing, API prefix)
- Does it need a new database table, or does it reuse existing models?
- Does it need AI/OpenAI integration?
- What existing feature is most similar? (use it as a pattern reference)

---

## Step 2 — Python Backend

### 2a. SQLAlchemy Model (`server_py/models/<feature>.py`)

Follow existing model conventions:
- Import `Base` from `server_py.database`
- Use `Column`, `Integer`, `String`, `DateTime`, `ForeignKey`, `relationship`
- Add `created_at = Column(DateTime, default=datetime.utcnow)`
- Add `__tablename__` and any necessary foreign keys to `domains`, `projects`, or `applications`
- Register the model import in `server_py/main.py` so `Base.metadata.create_all()` picks it up

### 2b. Service (`server_py/services/<feature>.py`)

- Business logic goes here, not in routes
- Receive `db: Session` as first arg (SQLAlchemy session)
- Return Pydantic-compatible dicts or model instances
- If AI-powered: import `openai` and use `client.chat.completions.create(model="gpt-4o", ...)`

### 2c. FastAPI Router (`server_py/routes/<feature>.py`)

Follow this pattern:
```python
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..services import <feature> as service

router = APIRouter(prefix="/api/<feature>", tags=["<feature>"])

@router.get("/")
def list_items(db: Session = Depends(get_db)):
    return service.list_items(db)

@router.post("/")
def create_item(payload: CreateSchema, db: Session = Depends(get_db)):
    return service.create_item(db, payload)
```

### 2d. Register router in `server_py/main.py`

Add: `app.include_router(<feature>.router)` alongside existing routers.

---

## Step 3 — React Frontend

### 3a. Page component (`client/src/pages/<feature-name>.tsx`)

Follow the established page pattern:
- Use `useQuery` / `useMutation` from `@tanstack/react-query`
- Query key convention: `["/api/<feature>"]` (matches the API path)
- Import shadcn/ui primitives from `@/components/ui/`
- Use `lucide-react` for icons
- Wrap page content in the standard layout with `AppSidebar`

Minimal template:
```tsx
import { useQuery } from "@tanstack/react-query";

export default function FeaturePage() {
  const { data, isLoading } = useQuery({ queryKey: ["/api/<feature>"] });

  if (isLoading) return <div className="p-6">Loading...</div>;

  return (
    <div className="p-6">
      {/* feature UI */}
    </div>
  );
}
```

### 3b. Add route in `client/src/App.tsx`

Add a `<Route path="/<feature>" component={FeaturePage} />` using wouter's pattern.

### 3c. Add nav link in `client/src/components/app-sidebar.tsx`

Add the new page to the sidebar navigation array (follow existing item shape with `icon`, `label`, `href`).

---

## Step 4 — Verify wiring

Run these checks after scaffolding:
```bash
npm run check          # TypeScript type-check (must pass with 0 errors)
cd server_py && python -c "from main import app; print('FastAPI OK')"
```

The Express proxy at `server/routes.ts` already forwards all `/api/**` to FastAPI — no changes needed there unless the feature requires a new non-API route.

---

## Conventions to follow

- API routes always start with `/api/`
- Database sessions come from `Depends(get_db)` — never create sessions manually in routes
- Frontend queries use the API path as the query key (e.g., `queryKey: ["/api/domains"]`)
- All new SQLAlchemy models must be imported in `server_py/main.py` before `Base.metadata.create_all(bind=engine)` runs
- shadcn/ui components live in `client/src/components/ui/` — don't reimplement them
- Use `wouter` for routing, not `react-router-dom`
