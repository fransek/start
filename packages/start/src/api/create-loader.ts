import type { Result } from "evercatch";
import { cachePromises } from "../cache/cache";
import type { AppError } from "../error/error";
import type { LoaderResult } from "./loader-data";
import { toLoaderResult } from "./loader-data";

export interface LoaderCache<TArgs extends unknown[] = never[]> {
  /** How long a result is served after it was loaded, in ms. */
  maxAge: number;
  /**
   * What the data is about, as the app's own tag strings: fixed, or worked out
   * from the loader's arguments to name the one user or scope it is for. A
   * write elsewhere calls `invalidateTags` with what it changed, and an entry
   * sharing a tag is dropped — so list every subject the data shows, not only
   * its main one.
   */
  tags?: readonly string[] | ((...args: TArgs) => readonly string[]);
}

export interface LoaderOptions<TArgs extends unknown[]> {
  /**
   * Caches the loader in the browser, so it hands back the promise it already
   * has — per arguments, for `maxAge` ms — and a page returned to renders
   * without waiting. Failures are never kept. Omitted, every call loads.
   */
  cache?: LoaderCache<TArgs>;
}

// A loader resolves to a `Result`, and its failures stay values. Caching one
// would hand a module's retry the same failure back.
const isFailure = (value: unknown) => Array.isArray(value) && value[0] != null;

/**
 * Turns an API client function into a loader a route can call: its failures
 * are made safe for the router to carry from the server to the browser, and its
 * results are optionally cached.
 *
 * Keep it in a file of its own. The router leaves loaders in the bundle every
 * page loads, along with everything the loader's file imports, so one declared
 * beside a component takes that component with it.
 *
 * @example
 * // src/features/todos/lib/loader.ts
 * export const loadTodos = createLoader(client.getTodos);
 *
 * // src/routes/$locale/index.tsx
 * loader: () => ({ todos: loadTodos() }),
 */
export function createLoader<TArgs extends unknown[], TData>(
  fn: (...args: TArgs) => Promise<Result<TData, AppError>>,
  { cache }: LoaderOptions<TArgs> = {},
): (...args: TArgs) => Promise<LoaderResult<TData>> {
  const load = async (...args: TArgs): Promise<LoaderResult<TData>> =>
    toLoaderResult(await fn(...args));

  return cache
    ? cachePromises(load, {
        ...cache,
        shouldCache: (value) => !isFailure(value),
      })
    : load;
}
