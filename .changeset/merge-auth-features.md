---
"@fransek/create-start": patch
---

The full template's `reset-password` and `verify-email` are modules of its `auth` feature, instead of features of their own. They share its strings, field schemas and card. Existing apps need no change.
