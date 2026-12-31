import { api, resultOf } from "@fransek/start/api";

/** Which optional sign-in paths the deployment offers. */
async function getFeatures() {
  const req = api["auth-features"].$get();
  return await resultOf(req);
}

export default { getFeatures };
