import { waitUntil } from "@vercel/functions";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRequestContext } from "../request/context";
import { fakeRequestContext } from "../request/testing";
import { captureAnonymousEvent } from "./anonymous";
import { phServerClient } from "./client";
import { captureAppError } from "./utils";

// The real SDK, down to its `fetch`: which settings reach the wire, and that it
// swallows a failed send, are what these tests are about.
vi.mock("./config", () => ({
  POSTHOG_KEY: "phc_test",
  POSTHOG_HOST: "https://posthog.test",
}));
vi.mock("@vercel/functions", () => ({ waitUntil: vi.fn() }));
vi.mock("../request/context", () => ({ getRequestContext: vi.fn() }));

interface SentEvent {
  event: string;
  distinct_id: string;
  options: Record<string, unknown>;
  properties: Record<string, unknown>;
}

let sent: SentEvent[];

beforeEach(() => {
  sent = [];
  vi.mocked(waitUntil).mockClear();
  vi.mocked(getRequestContext).mockReturnValue(
    fakeRequestContext({ distinctId: () => "visitor" }),
  );
  // Refuses the events named `refused`, with a status the SDK does not retry.
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const body = await new Response(
      new Response(init?.body).body?.pipeThrough(
        new DecompressionStream("gzip"),
      ),
    ).json();
    const [event] = body.batch as SentEvent[];
    sent.push(event);
    return event.event === "refused"
      ? new Response("{}", { status: 400 })
      : Response.json({ results: {} });
  });
});

describe("captureAnonymousEvent", () => {
  it("sends the event with nothing that identifies the visitor", async () => {
    const [error] = await captureAnonymousEvent("vote_cast", { option: "a" });

    expect(error).toBeNull();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      event: "vote_cast",
      options: { process_person_profile: false },
      properties: { option: "a", $geoip_disable: true },
    });
    expect(JSON.stringify(sent[0])).not.toContain("visitor");
  });

  it("gives every event a distinct id of its own", async () => {
    await captureAnonymousEvent("vote_cast");
    await captureAnonymousEvent("vote_cast");

    expect(sent[0].distinct_id).toBeTruthy();
    expect(sent[0].distinct_id).not.toBe(sent[1].distinct_id);
  });

  it("does not let a property turn the person profile back on", async () => {
    await captureAnonymousEvent("vote_cast", { $process_person_profile: true });

    expect(sent[0].options.process_person_profile).toBe(false);
  });

  it("leaves out the session of a surrounding PostHog context", async () => {
    await phServerClient.withContext(
      { distinctId: "visitor", sessionId: "session", properties: { page: 1 } },
      () => captureAnonymousEvent("vote_cast"),
    );

    expect(sent[0]).not.toHaveProperty("session_id");
    expect(sent[0].properties).not.toHaveProperty("page");
  });

  it("keeps the function alive until the event is sent", async () => {
    const sending = captureAnonymousEvent("vote_cast");

    expect(waitUntil).toHaveBeenCalledExactlyOnceWith(sending);
    await sending;
  });

  it("returns a refused event as an error, without reporting it", async () => {
    const [error] = await captureAnonymousEvent("refused", { option: "a" });

    expect(error).toMatchObject({
      type: "EXTERNAL",
      context: { event: "refused" },
    });
    expect(captureAppError).not.toHaveBeenCalled();
  });

  it("fails only the event that was refused, of two sent at once", async () => {
    const [[refused], [accepted]] = await Promise.all([
      captureAnonymousEvent("refused"),
      captureAnonymousEvent("vote_cast"),
    ]);

    expect(refused).not.toBeNull();
    expect(accepted).toBeNull();
  });
});

describe("captureAnonymousEvent without a PostHog key", () => {
  it("sends nothing and is ok", async () => {
    vi.resetModules();
    vi.doMock("./config", () => ({
      POSTHOG_KEY: undefined,
      POSTHOG_HOST: undefined,
    }));
    const unconfigured = await import("./anonymous");

    const [error] = await unconfigured.captureAnonymousEvent("vote_cast");

    expect(error).toBeNull();
    expect(sent).toHaveLength(0);
  });
});
