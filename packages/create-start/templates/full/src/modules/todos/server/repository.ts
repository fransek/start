import { db, runQuery, runQueryOne } from "@fransek/start/db";
import { and, asc, desc, eq } from "drizzle-orm";
import { todos } from "../../../db/schema";

/**
 * A bound rather than paging: the list is short by nature here. A fork whose
 * rows can grow without limit should page them by cursor instead.
 */
export const MAX_TODOS = 100;

const columns = {
  id: todos.id,
  title: todos.title,
  completed: todos.completed,
};

async function getTodos(userId: string) {
  return await runQuery(
    "Getting todos",
    db.query.todos.findMany({
      // Only what a todo renders.
      columns: { id: true, title: true, completed: true },
      where: eq(todos.userId, userId),
      // `id` as well: two todos can share a millisecond, and the order of a
      // tie would otherwise change between reads.
      orderBy: [asc(todos.completed), desc(todos.createdAt), desc(todos.id)],
      limit: MAX_TODOS,
    }),
    { context: { userId } },
  );
}

async function createTodo(userId: string, title: string) {
  return await runQueryOne(
    "Creating todo",
    db.insert(todos).values({ userId, title }).returning(columns),
    { context: { userId } },
  );
}

/**
 * Owner-scoped in the query, so no path to it can change someone else's.
 * Someone else's todo and one that does not exist are the same `NOT_FOUND`
 * here and in `deleteTodo`: a distinct refusal would confirm to anyone that an
 * id is taken.
 */
async function updateTodo(id: number, userId: string, completed: boolean) {
  return await runQueryOne(
    "Updating todo",
    db
      .update(todos)
      .set({ completed })
      .where(and(eq(todos.id, id), eq(todos.userId, userId)))
      .returning(columns),
    { context: { id, userId }, notFound: "Todo not found" },
  );
}

/** Owner-scoped in the query, so no path to it can delete someone else's. */
async function deleteTodo(id: number, userId: string) {
  return await runQueryOne(
    "Deleting todo",
    db
      .delete(todos)
      .where(and(eq(todos.id, id), eq(todos.userId, userId)))
      .returning({ id: todos.id }),
    { context: { id, userId }, notFound: "Todo not found" },
  );
}

export default {
  getTodos,
  createTodo,
  updateTodo,
  deleteTodo,
};
