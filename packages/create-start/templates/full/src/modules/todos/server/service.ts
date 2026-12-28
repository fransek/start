import { getUser, requireUser } from "@fransek/start/auth/session";
import type { InferOk } from "evercatch";
import { Result } from "evercatch";
import repository from "./repository";

/**
 * A signed-out visitor can reach the page these are on and simply has none:
 * that is an empty list rather than a failure, so `getUser` rather than
 * `requireUser`.
 */
async function getTodos() {
  const [userError, user] = await getUser();
  if (userError) return Result.err(userError);

  if (!user) {
    // Typed, not inferred: an untyped `[]` would make one branch of the return
    // an array of `never`.
    const todos: InferOk<typeof repository.getTodos> = [];
    return Result.ok(todos);
  }
  return await repository.getTodos(user.id);
}

/** The owner is the session's, never the payload's. */
async function createTodo(title: string) {
  const [userError, user] = await requireUser();
  if (userError) return Result.err(userError);

  return await repository.createTodo(user.id, title);
}

async function updateTodo(id: number, completed: boolean) {
  const [userError, user] = await requireUser();
  if (userError) return Result.err(userError);

  return await repository.updateTodo(id, user.id, completed);
}

async function deleteTodo(id: number) {
  const [userError, user] = await requireUser();
  if (userError) return Result.err(userError);

  const [error] = await repository.deleteTodo(id, user.id);
  if (error) return Result.err(error);
  return Result.ok(null);
}

export default {
  getTodos,
  createTodo,
  updateTodo,
  deleteTodo,
};
