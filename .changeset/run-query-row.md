---
"@fransek/start": minor
"@fransek/create-start": minor
---

Add `runQueryRow(description, query, { context, notFound })` to `@fransek/start/db`, for a query about a single row, such as an insert or a write by id with `.returning()`. It returns the row rather than an array, and turns no row into an error: `NOT_FOUND` with `notFound` as its internal message, or `DATABASE` when `notFound` is left out. The full template's todos use it.

**Breaking:** `runQuery` takes its context in an options object, like `runQueryRow`.

### Migrating

1. Wrap the third argument of each `runQuery` call that passes one:

   ```diff
    runQuery(
      "Getting todos",
      db.query.todos.findMany({ where: eq(todos.userId, userId) }),
   -  { userId },
   +  { context: { userId } },
    );
   ```

   The type checker flags an object literal that is not wrapped. Look for a context passed as a variable yourself, since one typed as `object` still compiles and would be dropped from the logs.

2. Optionally, replace a `runQuery` whose caller reads `rows.at(0)` and builds an error when it is missing:

   ```diff
   -const [error, rows] = await runQuery("Updating todo", query, { id });
   -if (error) return Result.err(error);
   -const todo = rows.at(0);
   -if (!todo) return Result.err(new AppError("Todo not found", AppError.Type.NOT_FOUND));
   -return Result.ok(todo);
   +return await runQueryRow("Updating todo", query, {
   +  context: { id },
   +  notFound: "Todo not found",
   +});
   ```
