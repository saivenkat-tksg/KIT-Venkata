---
name: add-test-action
description: Add a new browser action verb (uploadFile, hover, pressKey, etc.) end-to-end through KIT's Gherkin parser, Playwright codegen, and live executor.
---

# add-test-action

Add a new browser action verb (e.g., `uploadFile`, `hover`, `dragAndDrop`, `pressKey`) to KIT's Gherkin → Playwright → live-execution pipeline.

## When to use

When a story requires a browser interaction the current parser/executor doesn't support. Symptom: a hand-written Gherkin step gets ignored, or the live executor logs `Unknown action: <name>`.

KIT's execution path has **three stages** that must all be updated together. Skipping any one will silently break the action.

```
Gherkin text
    │
    ▼  (1) _parse_gherkin_to_actions  →  [{action, target, value, description}, ...]
    │
    ├──▶ (2a) _generate_playwright_code   (offline @playwright/test code shown in the UI)
    │
    └──▶ (2b) _execute_live_browser       (real Playwright run with cursor visualization)
```

All three live in `server_py/routes/test_execution.py`.

---

## Step 1 — Decide on the verb and Gherkin phrasing

Pick a phrasing that **does not collide** with existing patterns. Check `gherkin-authoring.md` and the regex list at the top of `_parse_gherkin_to_actions` first.

Recommended naming:
- `action` key in the dict: camelCase (`uploadFile`, `selectRadio`, `selectSearchResult`).
- Gherkin verb: a natural English imperative (`upload`, `hover over`, `press`).

Example chosen for the rest of this skill: `uploadFile`, phrased as
`When I upload "<path>" to the "<Field>" field`.

---

## Step 2 — Extend the parser

In `_parse_gherkin_to_actions()`:

1. Add a `re.compile(...)` near the other patterns at the top of the function.
2. Add a `m = my_pattern.search(step_text)` block in the same order-sensitive cascade the other patterns use — order matters because the first match wins.
3. Append `{"action": "uploadFile", "target": <field>, "value": <path>, "description": step_text}`.

```python
upload_pattern = re.compile(
    r'(?:I |the user )upload\s+"([^"]+)"\s+to\s+(?:the\s+)?"([^"]+)"\s+(?:field|input)?',
    re.IGNORECASE
)

# ... inside the per-line loop, BEFORE the generic click_pattern cascade:
m = upload_pattern.search(step_text)
if m:
    actions.append({
        "action": "uploadFile",
        "target": m.group(2),
        "value": m.group(1),
        "description": step_text,
    })
    continue
```

Put new patterns **above** the generic `click_pattern*` block; otherwise a step with a quoted target will be eaten as a click.

---

## Step 3 — Generate offline Playwright code

In `_generate_playwright_code()`, find the `for action in all_actions:` loop and add a branch:

```python
elif action["action"] == "uploadFile":
    field = _esc(action["target"])
    path = _esc(action["value"])
    lines.append(f'  await page.getByLabel("{field}").setInputFiles("{path}");')
```

Use `_esc()` for any string interpolated into the generated TS — it escapes quotes/backslashes. Keep the indentation (two spaces inside the `test(...)` block) consistent with the surrounding cases.

---

## Step 4 — Implement live execution

In `_execute_live_browser()`, the main scenario loop dispatches on `act["action"]`. Find the `if/elif` ladder (search for `if action_type == "goto"`) and add a branch.

For an upload:

```python
elif action_type == "uploadFile":
    locator = await _find_element(page, target, "fill", field_map)
    if not locator:
        _record_failure(...)
        continue
    bbox = await locator.bounding_box()
    if bbox:
        await _show_cursor_at(page, bbox["x"] + bbox["width"]/2, bbox["y"] + bbox["height"]/2, f"upload → {target}")
        await _stream_live_screenshot(page, f"upload {target}")
    await locator.set_input_files(value)
    _record_success(...)
```

Things to honour so the action behaves like the others:
- Reuse `_find_element` for locator resolution (handles label/name/text fuzzy match).
- Call `_show_cursor_at` + `_stream_live_screenshot` so the live SSE stream shows the action.
- On failure, append to the scenario error count and log via the same helpers the existing branches use — don't `raise`.

---

## Step 5 — Update the Gherkin generation prompt

Edit the `prompt` string in `generate_gherkin()` so the LLM knows the new phrasing exists. Add a bullet under the "Rules" section, e.g.:

> Use `I upload "<path>" to the "<Field>" field` for file uploads.

And add the same line to the self-healing prompt in `self_heal()`, under "The execution engine parses Gherkin steps using these patterns" — otherwise the healer will rewrite working upload steps into broken click steps.

---

## Step 6 — Validate end-to-end

```python
# 1. Parser produces the right action
from server_py.routes.test_execution import _parse_gherkin_to_actions
actions = _parse_gherkin_to_actions('When I upload "./sample.pdf" to the "Resume" field')
assert actions[0]["action"] == "uploadFile"
assert actions[0]["target"] == "Resume"
assert actions[0]["value"] == "./sample.pdf"
```

Then exercise the full loop against a real test case:
1. Save the new step in `case.gherkin_script`, set `gherkin_approved = "yes"`.
2. `POST /api/test-execution/<case_id>/execute` and watch `/live` SSE stream.
3. Confirm the cursor moves to the upload field and the execution log shows the action passing.

---

## Checklist

- [ ] New regex added to `_parse_gherkin_to_actions`, ordered above generic patterns.
- [ ] Action key is unique and camelCase.
- [ ] `_generate_playwright_code` emits valid `@playwright/test` syntax for the verb.
- [ ] `_execute_live_browser` has a branch that drives cursor + screenshot + actual action.
- [ ] Gherkin generation prompt mentions the verb.
- [ ] Self-healing prompt mentions the verb.
- [ ] Manual parse test + at least one live run pass.
