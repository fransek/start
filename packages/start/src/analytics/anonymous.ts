import { waitUntil } from "@vercel/functions";
import { Result } from "evercatch";
import { AsyncLocalStorage } from "node:async_hooks";
import { AppError } from "../error/error";
import { phServerClient } from "./client";

// `captureImmediate` resolves whether or not the event arrived: the SDK only
// emits a failed send, on a client every request shares. The emit runs in the
// async context of the call that failed, which is what ties it back to one.
const currentSend = new AsyncLocalStorage<{ error?: unknown }>();

/**
 * Sends a server event that cannot be tied to a person, or to another event of
 * the same visitor: it gets a random distinct id of its own, no person profile
 * and no location. What `properties` says is the caller's to keep anonymous.
 *
 * Leave the route out of the `api_request` log as well, with
 * `createAnalyticsMiddleware({ skip })`: that event carries the visitor's
 * distinct id, and the two can be matched by time.
 *
 * The send outlives the response on Vercel, so there is no need to await it.
 * Awaiting tells whether PostHog took the event, at the cost of holding the
 * response through the SDK's retries. A failure is logged but not reported to
 * PostHog. Without a PostHog key nothing is sent, and the result is ok.
 *
 * @example
 * void captureAnonymousEvent("vote_cast", { option: "a" });
 */
export function captureAnonymousEvent(
  event: string,
  properties: Record<string, unknown> = {},
): Promise<Result<void | null, AppError>> {
  const sending = sendEvent(event, properties);
  waitUntil(sending);
  return sending;
}

async function sendEvent(
  event: string,
  properties: Record<string, unknown>,
): Promise<Result<void | null, AppError>> {
  if (phServerClient.isDisabled) return Result.ok();

  const outcome: { error?: unknown } = {};
  // Only for the length of the send: while anything listens, the SDK stops
  // warning about the other events it fails to deliver.
  const stopListening = phServerClient.on("error", (error: unknown) => {
    if (currentSend.getStore() === outcome) outcome.error = error;
  });
  await currentSend.run(outcome, () =>
    // A fresh context, since the SDK would add the session id of the current one.
    phServerClient.withContext(
      {},
      () =>
        phServerClient.captureImmediate({
          event,
          distinctId: crypto.randomUUID(),
          properties,
          // Rather than the `$process_person_profile` property, which it beats.
          options: { process_person_profile: false },
          disableGeoip: true,
        }),
      { fresh: true },
    ),
  );
  stopListening();

  if (outcome.error === undefined) return Result.ok();
  return Result.err(
    AppError.from(outcome.error, AppError.Type.EXTERNAL, {
      description: "Sending anonymous event",
      // The properties are left out: the log also has the request id, which
      // would tie them to a visitor.
      context: { event },
      // It would go to the service that just failed, under the visitor's id.
      capture: false,
    }),
  );
}
