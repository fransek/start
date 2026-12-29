// The slim entry: the main one imports `posthog-js` itself. Both share one
// context, so hooks from either see this provider.
import { PostHogProvider as BasePostHogProvider } from "@posthog/react/slim";
import type { PostHog } from "posthog-js";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { getClientUser } from "../app/features";
import { withPostHog } from "./load";
import { pendingClient } from "./pending-client";

interface PostHogProviderProps {
  children: ReactNode;
}

/**
 * Provides PostHog to `@posthog/react`'s hooks, and loads it once the page has
 * hydrated, so it never competes with the page itself. Until then the hooks get
 * a client that holds on to what it is asked to do.
 */
export default function PostHogProvider({ children }: PostHogProviderProps) {
  const [client, setClient] = useState(pendingClient);

  useEffect(
    () =>
      withPostHog((posthog) => {
        setClient(posthog);
        void identifyVisitor(posthog);
      }),
    [],
  );

  return <BasePostHogProvider client={client}>{children}</BasePostHogProvider>;
}

async function identifyVisitor(posthog: PostHog) {
  // Without auth there is nobody to identify, and this resolves `null`.
  const user = await getClientUser();
  if (user) posthog.identify(user.id, { email: user.email, name: user.name });
}
