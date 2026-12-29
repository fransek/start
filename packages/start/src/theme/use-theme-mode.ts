import { useSyncExternalStore } from "react";
import type { ThemeMode } from "../config/config";
import type { Theme } from "./theme";
import {
  applyThemeMode,
  followSystemTheme,
  readStoredThemeMode,
  resolveThemeMode,
  writeStoredThemeMode,
} from "./theme";

// One mode for the document, so it is shared by every caller of the hook.
let current: ThemeMode | null = null;
let stopFollowing: (() => void) | undefined;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

function activate(mode: ThemeMode) {
  current = mode;
  applyThemeMode(mode);
  stopFollowing?.();
  stopFollowing =
    mode === "auto" && listeners.size > 0
      ? followSystemTheme(notify)
      : undefined;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // `themeInitScript` has set the document's class by now, but not its
  // `theme-color` tags, which applying the mode catches up.
  if (listeners.size === 1) activate(readStoredThemeMode());

  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    stopFollowing?.();
    stopFollowing = undefined;
    current = null;
  };
}

const getSnapshot = () => (current ??= readStoredThemeMode());

const getThemeSnapshot = () => resolveThemeMode(getSnapshot());

const getServerSnapshot = () => null;

function setThemeMode(mode: ThemeMode) {
  writeStoredThemeMode(mode);
  activate(mode);
  notify();
}

/**
 * The visitor's theme mode, and a setter that applies and stores a new one.
 *
 * The mode is `null` on the server and while hydrating: the server cannot read
 * the visitor's storage, and guessing would render a pick that hydration then
 * contradicts.
 *
 * Every caller shares one mode and one subscription to the system's scheme,
 * which `auto` follows for as long as any of them is mounted.
 */
export function useThemeMode(): readonly [
  mode: ThemeMode | null,
  setMode: (mode: ThemeMode) => void,
] {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return [mode, setThemeMode];
}

/**
 * The theme on screen, `light` or `dark`, and a setter that applies and stores
 * a pick: `useThemeMode` for a switch without a system option.
 *
 * Until the visitor picks one, a default mode of `auto` shows the system's
 * theme and follows it as it changes. Setting the theme already on screen is
 * still a pick, and stops that.
 *
 * It is `null` on the server and while hydrating, and shares its state with
 * `useThemeMode`.
 */
export function useTheme(): readonly [
  theme: Theme | null,
  setTheme: (theme: Theme) => void,
] {
  const theme = useSyncExternalStore(
    subscribe,
    getThemeSnapshot,
    getServerSnapshot,
  );
  return [theme, setThemeMode];
}
