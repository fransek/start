import { createLoader } from "@fransek/start/api";
import { TODOS_TAG } from "./cache";
import client from "./client";

export const loadTodos = createLoader(client.getTodos, {
  cache: {
    // Short, because another tab or device can change the list; this tab's
    // own writes drop it at once through the tag.
    maxAge: 60_000,
    tags: [TODOS_TAG],
  },
});
