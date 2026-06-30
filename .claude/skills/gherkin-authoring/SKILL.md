---
name: gherkin-authoring
description: Author Gherkin steps in the exact grammar KIT's custom regex parser executes (not Cucumber). Use when writing/editing TestCase.gherkin_script or editing the generation prompt — unmatched steps silently no-op.
---

# gherkin-authoring

Author Gherkin scenarios that KIT's deterministic step parser can actually execute. The execution engine does **not** use a real BDD framework — it regex-parses each `Given/When/Then/And` line into a browser action. Steps that don't match a known pattern are silently skipped, which is the #1 cause of "test passed but nothing happened" failures.

## When to use

- Hand-authoring or editing `gherkin_script` on a `TestCase`.
- Modifying the prompt used to generate Gherkin (`generate_gherkin` in `server_py/routes/test_execution.py`).
- Debugging a case where the execution log shows fewer steps than expected.

The authoritative parser lives in `_parse_gherkin_to_actions()` inside `server_py/routes/test_execution.py`. When in doubt, read it — it's the source of truth.

---

## Required document structure

```gherkin
@<priority> @<JIRA-KEY> @automated
Feature: <Story purpose>

  Background:
    Given I navigate to "<app_url>"
    And   I select the radio option "<initial choice>"

  Scenario: <Happy path name>
    When  I type "John" into the "First Name" field
    And   I type "Doe" into the "Last Name" field
    ...
    Then  I should see a confirmation message "Thank You"
```

Rules the parser enforces:

- Only lines that start with `Given `, `When `, `Then `, `And `, or `But ` produce actions. Everything else (`Feature:`, `Scenario:`, `@tags`, free narration) is ignored.
- `Background:` steps are prepended to **every** scenario in the file.
- `Scenario Outline:` / `Examples:` tables are **not** supported — generate concrete `Scenario:` blocks instead.
- One action per line. Don't combine two verbs in one step.
- Field/button/option names must be in `"double quotes"`.

---

## Step patterns the parser recognises

Use these exact phrasings. Anything close-but-different won't match.

### Navigation
```
Given I navigate to "https://app.example.com"
```

### Fill an input
Two equivalent forms — both produce a `fill` action:
```
When I type "John" into the "First Name" field
When I populate the field "First Name" with "John"
```
Trailing words `field`, `input`, `textbox`, `textarea` are stripped from the target.

### Leave a field empty (for validation tests)
```
When I leave the "Email" field blank
```

### Click buttons / links
```
When I click the "Submit" button
When I click "Continue"
When I click the link "Forgot password?"
```

### Radio buttons
```
When I select the radio option "Yes, I have credentials"
```

### Select from a search-result dropdown (e.g., Algolia/typeahead)
```
When I select "Hilton Worldwide" from the company search results
When I select the company result "Hilton Worldwide"
```
This produces a `selectSearchResult` action, which the executor handles differently from a plain click (it waits for the dropdown to open).

### Generic select / pick
```
When I choose "Option A"
```

### Wait
```
When I wait
```
Issues a 2-second pause. The executor handles most timing automatically — only add waits when you've confirmed they're needed.

### Assertions
```
Then I should see a confirmation message "Thank You"
Then I should see a validation error for "Email"
Then the message "Email is required" is visible
```
Validation/error keywords (`validation`, `error`) trigger an `assertVisible` against the last quoted string, or `assertAnyError` if none is quoted.

---

## Test-data conventions

When inventing fixture values, mirror the prompt's defaults so review is predictable:

| Field | Value |
|---|---|
| First name | `John` |
| Last name | `Doe` |
| Email | `john.doe@example.com` |
| Confirm email | same as Email |
| Phone | `+1234567890` |
| Company | `Hilton Worldwide` |
| Invalid email (negative test) | `notanemail` |
| Invalid phone (negative test) | `abc` |

---

## Required scenario coverage

The generator targets **4–6 scenarios per story**. When writing by hand, match this:

1. Happy path (fill **every** form field found in the DOM crawl, then submit, then assert success).
2. Required-field validation (leave required fields blank, submit, assert error).
3. Invalid email format.
4. Invalid phone number.
5. Alternate happy path with different valid data.

Skipping any form field in the happy-path scenario is the most common reason a real submission fails — most KIT-tested forms reject the request if any field is missing.

---

## Validating Gherkin before saving

Quick sanity check from a Python shell:

```python
from server_py.routes.test_execution import _split_gherkin_scenarios, _parse_gherkin_to_actions

gherkin = open("scratch.feature").read()
for i, scenario in enumerate(_split_gherkin_scenarios(gherkin)):
    actions = _parse_gherkin_to_actions(scenario)
    print(f"Scenario {i+1}: {len(actions)} actions")
    for a in actions:
        print(f"  - {a['action']}: {a['target']!r} = {a['value']!r}")
```

If a step you wrote shows up as `assertVisible` with a weird target, or doesn't appear at all, the regex didn't match — rewrite using one of the patterns above.

---

## Common mistakes

- Writing `When I enter John in the First Name field` (no quotes) → not matched.
- Writing `And John is entered in First Name` (passive voice) → not matched.
- Using `Scenario Outline:` with `Examples:` → ignored; only `Scenario:` blocks generate actions.
- Quoting the value but not the field: `I fill "John"` → matches as a generic click; field is unknown.
- Adding markdown fences (` ```gherkin ... ``` `) — the generator strips them, but a human editor might leave them. The parser will treat the fence as a non-Gherkin line and skip it, which is fine, but the `gherkin_approved` UI may render oddly.
