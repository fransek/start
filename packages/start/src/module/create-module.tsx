import { useRouter, useRouterState } from "@tanstack/react-router";
import type { Result } from "evercatch";
import type React from "react";
import { Suspense, useDeferredValue, useEffect, useState } from "react";
import type { LoaderCache } from "../api/create-loader";
import { createLoader } from "../api/create-loader";
import type { Awaitable, LoaderResult } from "../api/loader-data";
import type { AppError } from "../error/error";
import { ModuleContextProvider } from "./context";
import type { ErrorBoundaryProps } from "./error-boundary";
import { ErrorBoundary } from "./error-boundary";
import Loading from "./loading";
import type { ModuleProps } from "./types";

type ModuleComponent<TProps> = ((props: TProps) => React.ReactElement) & {
  displayName: string;
  fallback: React.ReactNode;
};

/**
 * The pending and error UI the module shell renders around the component. Given
 * to `createModule` these are the module's defaults; both are also props, so one
 * placement can override what the module chose.
 */
export interface ModuleConfig {
  /**
   * Shown while the module is suspended. Default: a spinner. Exposed as
   * `Module.fallback`, so a route's `pendingComponent` can show the same.
   */
  fallback?: React.ReactNode;
  /** Shown when the module throws during render. Default: the localized card. */
  errorFallback?: ErrorBoundaryProps["fallback"];
}

/**
 * `ModuleConfig` for a module that owns a loader.
 *
 * @deprecated Declare the loader with `createLoader` from `@fransek/start/api`,
 * in a file of its own. A route calling `Module.loader` keeps the whole module
 * in the bundle every page loads.
 */
export interface ModuleConfigWithLoader<
  TArgs extends unknown[],
  TData,
> extends ModuleConfig {
  /** The module's API client function, exposed as `Module.loader`. */
  loader: (...args: TArgs) => Promise<Result<TData, AppError>>;
  /** As `createLoader`'s `cache`. */
  cache?: LoaderCache<TArgs>;
}

/** @deprecated Use `LoaderCache` from `@fransek/start/api`. */
export type ModuleCache<TArgs extends unknown[] = never[]> = LoaderCache<TArgs>;

// What the component is handed while a retry waits for the router. It never
// settles, so whatever reads the data suspends where it reads it, as it did on
// the first load.
const awaitingRetry = new Promise<never>(() => {});

/** A retry the shell has asked the router for. */
interface Retry {
  /** The `data` it replaces; anything else arriving means the router answered. */
  from: unknown;
  /** The router's `invalidate` has resolved. */
  settled: boolean;
  /** The router went idle and no new data came: the retry is over. */
  done: boolean;
}

/**
 * The module shell, with the config's loader exposed as `Module.loader`.
 *
 * @deprecated Declare the loader with `createLoader` from `@fransek/start/api`,
 * in a file of its own. A route calling `Module.loader` keeps the whole module
 * in the bundle every page loads.
 */
export function createModule<
  TProps extends ModuleProps<React.ElementType> & {
    data: Awaitable<LoaderResult<TData>>;
  },
  TArgs extends unknown[],
  TData,
>(
  Component: React.ComponentType<TProps>,
  config: ModuleConfigWithLoader<TArgs, TData>,
): ModuleComponent<TProps & ModuleConfig> & {
  loader: (...args: TArgs) => Promise<LoaderResult<TData>>;
};
/**
 * Wraps a component in a module shell: error boundary, context, suspense.
 *
 * A page starts the module's loader and passes the promise down un-awaited, so
 * the module suspends on its own while the rest of the page renders. The
 * shell's retry reloads the route, because only the route knows the loader's
 * arguments, so the page writes the loader call once:
 *
 * @example
 * // src/features/todos/todos.tsx
 * export default createModule(Todos);
 *
 * // src/features/todos/lib/loader.ts
 * export const loadTodos = createLoader(client.getTodos);
 *
 * // src/routes/$locale/index.tsx
 * loader: () => ({ todos: loadTodos() }),
 * // …
 * <Todos data={todos} />
 */
export function createModule<TProps extends ModuleProps<React.ElementType>>(
  Component: React.ComponentType<TProps>,
  config?: ModuleConfig,
): ModuleComponent<TProps & ModuleConfig>;
export function createModule<
  TProps extends ModuleProps<React.ElementType> & {
    data?: Awaitable<LoaderResult<TData>>;
  },
  TData,
>(
  Component: React.ComponentType<TProps>,
  config: ModuleConfig & {
    loader?: (...args: never[]) => Promise<Result<TData, AppError>>;
    cache?: LoaderCache;
  } = {},
) {
  const {
    loader: clientLoader,
    cache,
    fallback: defaultFallback = <Loading />,
    errorFallback: defaultErrorFallback,
  } = config;

  const loader = clientLoader && createLoader(clientLoader, { cache });

  function Module(props: TProps & ModuleConfig) {
    const router = useRouter();
    const [retry, setRetry] = useState<Retry | null>(null);
    // A route with a non-blocking loader resolves `invalidate` before the new
    // data is published, so the end of a retry is the router going idle.
    const routerLoading = useRouterState({
      select: (state) =>
        retry !== null &&
        !retry.done &&
        (state.status === "pending" ||
          state.matches.some((match) => match.isFetching)),
    });
    // The router reloads a page returned to in the background, and publishes
    // the new promise outside a transition. Read directly, that suspends the
    // module and swaps the content already on screen for a spinner.
    const deferredData = useDeferredValue(props.data);

    function reload() {
      // Without data the failure is not in it, and clearing the boundary is the
      // whole retry.
      if (!("data" in props)) return;

      const attempt: Retry = { from: props.data, settled: false, done: false };
      setRetry(attempt);
      const settle = () =>
        setRetry((current) =>
          current === attempt ? { ...attempt, settled: true } : current,
        );
      // Not filtered to this module's match: data handed down from a parent
      // route's loader would not be reloaded. At a `staleTime` of 0 the router
      // reruns every loader on the page anyway.
      router.invalidate().then(settle, settle);
    }

    const retrying = retry !== null && retry.from === props.data && !retry.done;

    useEffect(() => {
      if (!retrying || !retry.settled || routerLoading) return;

      // A task later, not now: the router clears `isFetching` a few microtasks
      // before it publishes what a background reload loaded. Data that has not
      // arrived by then is not coming — the same data was loaded again, say,
      // and the failure was in rendering it.
      const timer = setTimeout(() =>
        setRetry((current) =>
          current === retry ? { ...retry, done: true } : current,
        ),
      );
      return () => clearTimeout(timer);
    }, [retrying, retry, routerLoading]);

    const data = retrying
      ? awaitingRetry
      : // Deferring the data that answered a retry would render the failed
        // data one more time first, which throws straight back to the card.
        retry?.from === deferredData
        ? props.data
        : deferredData;

    // The shell's own props: modules spread the rest onto an element, so these
    // must not go with them. Defaulted here, so `fallback={null}` still means
    // "nothing".
    const {
      fallback = defaultFallback,
      errorFallback = defaultErrorFallback,
      ...rest
    } = props;
    const componentProps = rest as TProps;

    return (
      <ErrorBoundary
        fallback={errorFallback}
        reload={reload}
        // The route replacing `data` supersedes the failure. Without this the
        // boundary holds its error until unmount, and a route component is not
        // remounted when only its params change — so a module that failed on
        // /en/ kept its error card on /sv/, over correct data.
        resetKeys={[data]}
      >
        <ModuleContextProvider reloadModule={reload}>
          <Suspense fallback={fallback}>
            {"data" in props ? (
              <Component {...componentProps} data={data} />
            ) : (
              <Component {...componentProps} />
            )}
          </Suspense>
        </ModuleContextProvider>
      </ErrorBoundary>
    );
  }

  Module.displayName = `Module(${Component.displayName || Component.name || "Component"})`;

  const Shell: ModuleComponent<TProps & ModuleConfig> = Object.assign(Module, {
    fallback: defaultFallback,
  });

  if (loader) {
    return Object.assign(Shell, { loader });
  }

  return Shell;
}
