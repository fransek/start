---
"@fransek/start": minor
"@fransek/create-start": minor
---

Add `useThemeMode()` (`@fransek/start/theme`), the state behind a theme switcher: `const [mode, setMode] = useThemeMode()`. The mode is `null` until hydrated, setting one applies and stores it, and every caller shares one mode and one subscription to the system's scheme. `ThemeMode` is now exported from `@fransek/start/theme` as well as `@fransek/start/config`.

A browser that blocks `localStorage` no longer makes reading or storing the mode throw.

The templates' theme toggles use the hook, in place of a store and effects of their own.
