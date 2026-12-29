---
"@fransek/start": minor
---

`useTheme()` from `@fransek/start/theme` returns the theme on screen, `light` or `dark`, and a setter, for a theme switch without a system option. Under `auto` it is the system's theme and updates as that changes, until the visitor picks one. `resolveThemeMode(mode)` does the same outside React, and `followSystemTheme` takes a callback.
