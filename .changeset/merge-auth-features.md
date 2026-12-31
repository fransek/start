---
"@fransek/create-start": patch
---

The full template's `reset-password` and `verify-email` are modules of its `auth` feature, beside `sign-in`, instead of features of their own. They share its card, submit button, new password rule and error messages. Existing apps need no change.
