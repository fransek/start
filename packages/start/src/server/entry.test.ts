import { getRequest } from "@tanstack/react-start/server";
import handler from "@tanstack/react-start/server-entry";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { proxyAnalytics } from "../analytics/proxy";
import type { RequestContext } from "../request/context";
import { fakeRequestContext } from "../request/testing";
import type { StartEntryOptions } from "./entry";
import { createStartEntry } from "./entry";

vi.mock("@tanstack/react-start/server", () => ({ getRequest: vi.fn() }));
vi.mock("@tanstack/react-start/server-entry", () => ({
  default: { fetch: vi.fn() },
  createServerEntry: (entry: unknown) => entry,
}));

vi.mock("../analytics/proxy", () => ({ proxyAnalytics: vi.fn() }));

const request = new Request("http://localhost/en");
const app = { fetch: vi.fn(() => new Response("from the API")) };

/** Serves `request`; the type wants a context, which the entry builds itself. */
const serve = (options?: Partial<StartEntryOptions>) =>
  createStartEntry({ app, ...options }).fetch(request, {
    context: fakeRequestContext(),
  });

/** The context the entry handed to TanStack Start. */
function handedContext() {
  const options = vi.mocked(handler.fetch).mock.calls[0][1];
  return (options as { context: RequestContext }).context;
}

beforeEach(() => {
  app.fetch.mockClear();
  vi.mocked(getRequest).mockReturnValue(request);
  vi.mocked(handler.fetch)
    .mockReset()
    .mockImplementation(() =>
      Promise.resolve(
        new Response("<html></html>", {
          headers: { "content-type": "text/html" },
        }),
      ),
    );
});

describe("createStartEntry", () => {
  it("sends the security headers, with the policy naming the context's nonce", async () => {
    vi.stubEnv("DEV", false);

    const response = await serve();
    vi.unstubAllEnvs();

    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Content-Security-Policy")).toContain(
      `'nonce-${handedContext().nonce}'`,
    );
  });

  it("serves the RPC client's calls from the app in this process", async () => {
    await serve();

    const response = await handedContext().fetchApi("/api/todos");

    expect(await response.text()).toBe("from the API");
    expect(app.fetch).toHaveBeenCalledWith(
      expect.objectContaining({ url: "http://localhost/api/todos" }),
    );
  });

  it("lets onResponse change the response, security headers included", async () => {
    const onResponse = vi.fn((response: Response) => {
      response.headers.set("X-Frame-Options", "SAMEORIGIN");
      return response;
    });

    const response = await serve({ onResponse });

    expect(response.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(onResponse).toHaveBeenCalledWith(expect.any(Response), {
      request,
      context: handedContext(),
    });
  });

  it("answers PostHog's requests before the app sees them", async () => {
    vi.stubEnv("DEV", false);
    vi.mocked(proxyAnalytics).mockResolvedValueOnce(
      new Response("<script>", { headers: { "content-type": "text/html" } }),
    );

    const response = await serve();
    vi.unstubAllEnvs();

    expect(handler.fetch).not.toHaveBeenCalled();
    // Without the policy its scripts would run as the app's own.
    expect(response.headers.has("Content-Security-Policy")).toBe(true);
  });
});
