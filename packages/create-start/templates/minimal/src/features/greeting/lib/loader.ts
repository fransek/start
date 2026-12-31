import { createLoader } from "@fransek/start/api";
import client from "./client";

export const loadGreeting = createLoader(client.getGreeting, {
  // A name's greeting never changes, so greeting someone again, or going back
  // to them, shows it at once. The failure the "error" name asks for is not
  // kept: a loader's failures never are.
  cache: { maxAge: Infinity },
});
