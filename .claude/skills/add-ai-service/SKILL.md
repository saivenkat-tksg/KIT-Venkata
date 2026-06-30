---
name: add-ai-service
description: Add a new OpenAI-powered service to KIT's Python backend (gpt-4o, streaming, vision). Use when adding GPT reasoning, generation, or analysis on the FastAPI side.
---

# add-ai-service

Add a new OpenAI-powered service to KIT's Python backend, following the patterns used in triage, design validation, and self-healing.

## When to use

Use when adding a feature that needs GPT-4o reasoning, analysis, or generation — e.g., a new analysis type, report generator, test generator, or AI assistant flow.

---

## Step 1 — Identify the AI task

Before writing any code, clarify:
- **Input:** What does the service receive? (test results, HTML, screenshots, natural language, etc.)
- **Output:** What should GPT return? (structured JSON, free text, list of items)
- **Streaming needed?** (chat-style responses use SSE streaming; batch jobs don't)

Look at existing services for the right pattern:
- `server_py/services/triage.py` — structured JSON output from failure data
- `server_py/services/chat.py` — streaming chat with history
- `server_py/services/design_validation.py` — vision input (screenshots + prompts)

---

## Step 2 — Create the service file

Create `server_py/services/<name>.py`. Standard structure:

```python
import os
import json
from openai import OpenAI
from sqlalchemy.orm import Session

client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))

SYSTEM_PROMPT = """
You are an expert QA engineer. [Describe the task clearly.]
Always respond with valid JSON matching the schema: { ... }
"""

def analyze_<thing>(db: Session, payload: dict) -> dict:
    """Core analysis function."""
    user_content = _build_prompt(payload)

    response = client.chat.completions.create(
        model="gpt-4o",
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
        ],
        response_format={"type": "json_object"},  # use when expecting structured output
        temperature=0.2,
    )

    result = json.loads(response.choices[0].message.content)
    return result


def _build_prompt(payload: dict) -> str:
    """Build the user message from input data."""
    return f"""
Analyze the following:
{json.dumps(payload, indent=2)}
"""
```

---

## Step 3 — Streaming variant (chat-style)

When streaming is needed (real-time UX like the existing chat):

```python
from fastapi.responses import StreamingResponse
import asyncio

async def stream_response(messages: list) -> StreamingResponse:
    async def generator():
        with client.chat.completions.stream(
            model="gpt-4o",
            messages=messages,
        ) as stream:
            for text in stream.text_stream:
                yield f"data: {json.dumps({'content': text})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(generator(), media_type="text/event-stream")
```

---

## Step 4 — Vision input (screenshots/images)

When the service needs to analyze screenshots (like design_validation):

```python
import base64

def encode_image(image_path: str) -> str:
    with open(image_path, "rb") as f:
        return base64.b64encode(f.read()).decode("utf-8")

# In the messages list:
messages = [
    {"role": "system", "content": SYSTEM_PROMPT},
    {
        "role": "user",
        "content": [
            {"type": "text", "text": "Compare these screenshots:"},
            {
                "type": "image_url",
                "image_url": {
                    "url": f"data:image/png;base64,{encode_image(path)}",
                    "detail": "high",
                },
            },
        ],
    },
]
```

---

## Step 5 — Connect to a FastAPI route

Create or extend a router in `server_py/routes/<name>.py`:

```python
from fastapi import APIRouter, Depends, BackgroundTasks
from sqlalchemy.orm import Session
from ..database import get_db
from ..services import <name> as service

router = APIRouter(prefix="/api/<name>", tags=["<name>"])

@router.post("/analyze")
async def analyze(payload: dict, db: Session = Depends(get_db)):
    result = service.analyze_<thing>(db, payload)
    return result
```

Register in `server_py/main.py`:
```python
from server_py.routes import <name>
app.include_router(<name>.router)
```

---

## Step 6 — Frontend integration

Use TanStack Query mutation for triggered AI calls:

```tsx
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

const { mutate, data, isPending } = useMutation({
  mutationFn: (payload: unknown) =>
    apiRequest("POST", "/api/<name>/analyze", payload),
});
```

For streaming responses, use `fetch` with `ReadableStream` directly (see existing chat page for reference).

---

## Key constraints

- Always check `OPENAI_API_KEY` is set; log a clear error if missing rather than crashing silently
- Use `model="gpt-4o"` as default; use `"gpt-4o-mini"` for cheap/fast classification tasks
- Use `response_format={"type": "json_object"}` when expecting structured output — include explicit JSON schema in the system prompt
- Set `temperature=0.2` for analytical tasks, `temperature=0.7` for creative/generation tasks
- Persist AI outputs to the database so results are replayable without re-calling OpenAI
