---
"@fransek/start": minor
"@fransek/create-start": minor
---

Require `@fransek/form` 0.13.1, where changing a field and blurring it in one event keeps the change. Before, the blur wrote back the old value.

**Breaking:** `useFormControl` no longer takes a second argument, and `UseFormControlOptions` is gone. Its one option, `deferBlur`, only worked around that bug: remove it from your calls.
