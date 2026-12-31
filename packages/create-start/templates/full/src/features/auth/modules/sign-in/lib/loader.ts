import { createLoader } from "@fransek/start/api";
import client from "./client";

export const loadAuthFeatures = createLoader(client.getFeatures, {
  // Worked out from the deployment's environment, so they cannot change while
  // the page is open; without this a hover's preload and the click each asked.
  cache: { maxAge: Infinity },
});
