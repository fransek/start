// @vitest-environment happy-dom
import { act, cleanup, render, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import config from "../app/config";
import { useTheme, useThemeMode } from "./use-theme-mode";

const root = document.documentElement;

/** The system's scheme, and how many subscribe to it. */
function mockSystem() {
  const listeners = new Set<() => void>();
  const media = {
    matches: false,
    addEventListener: (_: string, listener: () => void) =>
      listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) =>
      listeners.delete(listener),
  };
  vi.spyOn(window, "matchMedia").mockReturnValue(
    media as unknown as MediaQueryList,
  );
  return {
    listeners,
    setDark: (dark: boolean) => {
      media.matches = dark;
      listeners.forEach((listener) => listener());
    },
  };
}

let system: ReturnType<typeof mockSystem>;

beforeEach(() => {
  system = mockSystem();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  root.removeAttribute("class");
  root.removeAttribute("data-theme");
});

describe("useThemeMode", () => {
  it("returns the configured default before the visitor picks", () => {
    const { result } = renderHook(() => useThemeMode());
    expect(result.current[0]).toBe(config.theme.defaultMode);
  });

  it("returns and applies the stored mode", () => {
    window.localStorage.setItem("theme", "dark");
    const { result } = renderHook(() => useThemeMode());

    expect(result.current[0]).toBe("dark");
    expect(root.classList.contains("dark")).toBe(true);
  });

  it("applies and stores a mode that is set, for every caller", () => {
    const first = renderHook(() => useThemeMode());
    const second = renderHook(() => useThemeMode());

    act(() => first.result.current[1]("dark"));

    expect(first.result.current[0]).toBe("dark");
    expect(second.result.current[0]).toBe("dark");
    expect(window.localStorage.getItem("theme")).toBe("dark");
    expect(root.classList.contains("dark")).toBe(true);
  });

  it("is null on the server and while hydrating, then the stored mode", () => {
    window.localStorage.setItem("theme", "dark");
    const seen: unknown[] = [];
    function Mode() {
      const [mode] = useThemeMode();
      seen.push(mode);
      return <p>{String(mode)}</p>;
    }

    const container = document.createElement("div");
    container.innerHTML = renderToString(<Mode />);
    expect(container.textContent).toBe("null");

    seen.length = 0;
    const onRecoverableError = vi.fn();
    render(<Mode />, { container, hydrate: true, onRecoverableError });
    expect(seen[0]).toBeNull();
    expect(container.textContent).toBe("dark");
    expect(onRecoverableError).not.toHaveBeenCalled();
  });

  it("follows the system under auto, through one subscription", () => {
    window.localStorage.setItem("theme", "auto");
    function Caller() {
      useThemeMode();
      return null;
    }
    const { rerender, unmount } = render(
      <>
        <Caller key="a" />
        <Caller key="b" />
      </>,
    );
    expect(system.listeners.size).toBe(1);

    act(() => system.setDark(true));
    expect(root.classList.contains("dark")).toBe(true);

    rerender(<Caller key="b" />);
    expect(system.listeners.size).toBe(1);

    unmount();
    expect(system.listeners.size).toBe(0);
  });

  it("stops following the system once a scheme is picked", () => {
    window.localStorage.setItem("theme", "auto");
    const { result } = renderHook(() => useThemeMode());

    act(() => result.current[1]("light"));
    expect(system.listeners.size).toBe(0);

    act(() => result.current[1]("auto"));
    expect(system.listeners.size).toBe(1);
  });

  it("still switches when the browser blocks storage", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Denied", "SecurityError");
    });
    const { result } = renderHook(() => useThemeMode());
    expect(result.current[0]).toBe(config.theme.defaultMode);

    act(() => result.current[1]("dark"));
    expect(result.current[0]).toBe("dark");
    expect(root.classList.contains("dark")).toBe(true);
  });

  it("reads the stored mode again after every caller has unmounted", () => {
    renderHook(() => useThemeMode()).unmount();
    window.localStorage.setItem("theme", "dark");

    const { result } = renderHook(() => useThemeMode());
    expect(result.current[0]).toBe("dark");
  });
});

describe("useTheme", () => {
  beforeEach(() => {
    window.localStorage.setItem("theme", "auto");
  });

  it("resolves auto to the system's theme, and follows it", () => {
    system.setDark(true);
    const { result } = renderHook(() => useTheme());
    expect(result.current[0]).toBe("dark");

    act(() => system.setDark(false));
    expect(result.current[0]).toBe("light");
    expect(system.listeners.size).toBe(1);
  });

  it("returns a picked theme over the system's", () => {
    window.localStorage.setItem("theme", "light");
    system.setDark(true);
    const { result } = renderHook(() => useTheme());
    expect(result.current[0]).toBe("light");
  });

  it("stores a pick that matches the theme on screen, and stops following", () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current[0]).toBe("light");

    act(() => result.current[1]("light"));
    expect(window.localStorage.getItem("theme")).toBe("light");

    act(() => system.setDark(true));
    expect(result.current[0]).toBe("light");
    expect(root.classList.contains("light")).toBe(true);
  });

  it("shares its state with useThemeMode", () => {
    const theme = renderHook(() => useTheme());
    const mode = renderHook(() => useThemeMode());

    act(() => theme.result.current[1]("dark"));
    expect(mode.result.current[0]).toBe("dark");

    act(() => mode.result.current[1]("auto"));
    expect(theme.result.current[0]).toBe("light");
  });

  it("is null on the server and while hydrating, then the theme", () => {
    system.setDark(true);
    const seen: unknown[] = [];
    function CurrentTheme() {
      const [theme] = useTheme();
      seen.push(theme);
      return <p>{String(theme)}</p>;
    }

    const container = document.createElement("div");
    container.innerHTML = renderToString(<CurrentTheme />);
    expect(container.textContent).toBe("null");

    seen.length = 0;
    const onRecoverableError = vi.fn();
    render(<CurrentTheme />, { container, hydrate: true, onRecoverableError });
    expect(seen[0]).toBeNull();
    expect(container.textContent).toBe("dark");
    expect(onRecoverableError).not.toHaveBeenCalled();
  });
});
