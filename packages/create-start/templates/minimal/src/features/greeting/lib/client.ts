import { api, resultOf } from "@fransek/start/api";

async function getGreeting(name: string) {
  return await resultOf(api.greeting.$get({ query: { name } }));
}

export default { getGreeting };
