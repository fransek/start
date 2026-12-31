---
"@fransek/create-start": patch
---

The `start-architecture` and `start-module` agent skills say how to choose where state shared between modules lives: the URL for what the user is looking at, then the page, an event for something that happened, and a shared store last. They used to suggest an event bus first. An existing app gets the new text with `npx skills add fransek/start`.
