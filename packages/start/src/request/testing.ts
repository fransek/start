import { Result } from "evercatch";
import { DEFAULT_LOCALE } from "../i18n/config";
import type { RequestContext } from "./context";

/**
 * A request context with fixed values, for tests that mock `getRequestContext`
 * rather than build a context from a `Request`: a signed-out, anonymous visitor
 * in the default locale unless `overrides` says otherwise. A `session` override
 * answers fresh reads too, unless `freshSession` has its own.
 */
export function fakeRequestContext(
  overrides: Partial<RequestContext> = {},
): RequestContext {
  const session: RequestContext["session"] =
    overrides.session ?? (() => Promise.resolve(Result.ok(null)));
  return {
    requestId: crypto.randomUUID(),
    fetchApi: () => Promise.reject(new Error("No API in this test")),
    memo: new Map(),
    nonce: "",
    locale: () => DEFAULT_LOCALE,
    origin: () => "http://localhost",
    clientAddress: () => undefined,
    distinctId: () => undefined,
    session,
    freshSession: session,
    ...overrides,
  };
}
