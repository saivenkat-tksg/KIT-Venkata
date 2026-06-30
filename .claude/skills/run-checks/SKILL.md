---
name: run-checks
description: Run KIT's full validation suite — TypeScript tsc, Python syntax/import smoke test, FastAPI startup, env var presence — and report what needs fixing.
---

# run-checks

Run all type-checking and validation across KIT's full stack (TypeScript + Python) and report what needs fixing.

## What this skill does

Executes the complete suite of static checks for KIT and surfaces actionable errors. Use before committing, before opening a PR, or any time you want confidence the stack is sound.

---

## Step 1 — TypeScript type-check (frontend + Express BFF)

```bash
npm run check
```

This runs `tsc --noEmit` across the entire TypeScript surface:
- `client/src/` — React frontend
- `server/` — Express BFF
- `shared/` — shared types and schema

**What to look for:**
- Type errors in React components (missing props, wrong hook return types)
- Import path errors (aliases `@/*` and `@shared/*` must resolve)
- Drizzle schema type mismatches in `shared/schema.ts`

**Fix strategy:**
- Missing types: add explicit type annotations or fix the inferred type
- Import errors: check `tsconfig.json` path aliases (`@/*` → `client/src/*`, `@shared/*` → `shared/*`)
- React Query: ensure `useQuery` generics match the API response shape

---

## Step 2 — Python syntax check

```bash
python -m py_compile server_py/main.py server_py/routes/*.py server_py/services/*.py server_py/models/*.py && echo "Python syntax OK"
```

For a deeper check with type hints:
```bash
cd server_py && python -c "
import importlib, sys, os
sys.path.insert(0, os.path.dirname(os.getcwd()))
# Quick import smoke test for all route modules
from server_py import main
print('FastAPI app imports OK')
"
```

**What to look for:**
- Syntax errors (IndentationError, SyntaxError)
- Import errors (missing module, circular imports)
- Pydantic v2 validation model issues

---

## Step 3 — FastAPI startup check

```bash
python -c "
import sys
sys.path.insert(0, '.')
from server_py.main import app
routes = [r.path for r in app.routes]
print(f'FastAPI OK: {len(routes)} routes registered')
"
```

This catches:
- Missing router registrations
- SQLAlchemy model import failures
- `Base.metadata.create_all()` issues

---

## Step 4 — Check environment variables

```bash
python -c "
import os
required = ['DATABASE_URL', 'OPENAI_API_KEY', 'SESSION_SECRET']
missing = [k for k in required if not os.environ.get(k)]
if missing:
    print('MISSING ENV VARS:', missing)
else:
    print('All required env vars present')
" 
```

Also verify `.env` has these keys set (they should be loaded by the app on start).

---

## Step 5 — Build check (optional, slower)

Only run when preparing for production:

```bash
npm run build
```

This runs Vite (client build) + esbuild (server bundle). If it fails:
- Vite errors: usually JSX/TSX compilation issues or missing imports
- esbuild errors: usually dynamic `require()` in server code that needs to be listed in `external`

---

## Reporting results

After running checks, summarize:

```
TypeScript: ✓ 0 errors  (or) ✗ N errors in X files
Python syntax: ✓ OK     (or) ✗ SyntaxError in ...
FastAPI routes: ✓ N routes registered
Env vars: ✓ all present (or) ✗ missing: [...]
```

Fix errors in this priority order:
1. Python syntax/import errors (break the server from starting)
2. Missing env vars (break AI features silently)
3. TypeScript errors (break frontend compilation)
4. Build errors (only matter for production deploys)
