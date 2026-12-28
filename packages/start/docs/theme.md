# Theme

`@fransek/start/theme`

Light, dark and system ("auto") modes, applied before the first paint so a
page never flashes the other scheme while it hydrates. The colours themselves
come from the stylesheet (`@fransek/ui`); this area picks which set applies.

## Setup

Render `ThemeHead` in the root route's `<head>`, and suppress the hydration
warning on `<html>`, whose class the script changes before React hydrates:

```tsx
// src/routes/__root.tsx
import { ThemeHead } from "@fransek/start/theme";

<html lang={locale} suppressHydrationWarning>
  <head>
    <ThemeHead />
    <HeadContent />
  </head>
  …
</html>;
```

`ThemeHead` renders the script that applies the stored mode (through
`ScriptOnce`, so it carries the CSP nonce) and a `theme-color` meta tag per
scheme, from the config's `theme.browserColor`. The mode before a visitor picks
one is the config's `theme.defaultMode`.

## A mode switcher

```tsx
import type { ThemeMode } from "@fransek/start/theme";
import { useThemeMode } from "@fransek/start/theme";

const MODES: ThemeMode[] = ["light", "dark", "auto"];

function ThemeSwitcher() {
  const [mode, setMode] = useThemeMode();

  return MODES.map((option) => (
    <button
      key={option}
      aria-pressed={option === mode}
      onClick={() => setMode(option)}
    >
      {option}
    </button>
  ));
}
```

`useThemeMode()` returns the visitor's mode and a setter that applies a new one
and stores it in `localStorage`.

- The mode is `null` on the server and while hydrating, since the server cannot
  read the visitor's storage. Render no option as picked until it is known.
- Every caller shares one mode, so two switchers (a desktop bar and a mobile
  menu) stay in step.
- Under `auto` the page follows the system's scheme as it changes, for as long
  as a component that calls the hook is mounted. If the switcher only renders in
  a menu, call the hook in the layout as well.

## Without the hook

What `useThemeMode` is built from, for code outside React. A mode applied this
way does not update the hook's callers.

- `readStoredThemeMode()`: the visitor's pick, or the default. The default on
  the server.
- `writeStoredThemeMode(mode)`: stores the pick in `localStorage`.
- `applyThemeMode(mode)`: puts the document in a mode: the `light` or `dark`
  class, `data-theme` for a picked mode, `color-scheme`, and the
  `theme-color` tags.
- `followSystemTheme()`: reapplies `auto` when the system's scheme changes, and
  returns the unsubscribe, for an effect.
- `themeInitScript`: the script `ThemeHead` renders, as a string.
