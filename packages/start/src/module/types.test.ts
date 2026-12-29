import { Result } from "evercatch";
import { describe, expectTypeOf, it } from "vitest";
import { createLoader } from "../api/create-loader";
import type { Awaitable, LoaderData, LoaderResult } from "../api/loader-data";
import type { AppError } from "../error/error";
import type { ModuleProps } from "./types";

const getTodos = async (): Promise<Result<string[], AppError>> => Result.ok([]);
const loadTodos = createLoader(getTodos);

describe("ModuleProps", () => {
  it("has no data prop without a loader", () => {
    expectTypeOf<ModuleProps<"div">>().not.toHaveProperty("data");
  });

  it("types the data prop from the loader", () => {
    expectTypeOf<ModuleProps<"div", typeof loadTodos>["data"]>().toEqualTypeOf<
      LoaderData<typeof loadTodos>
    >();
  });

  it("hands the data through as the loader resolves it", () => {
    expectTypeOf<ModuleProps<"div", typeof loadTodos>["data"]>().toEqualTypeOf<
      Awaitable<LoaderResult<string[]>>
    >();
  });

  it("can be extended by an interface", () => {
    interface TodosProps extends ModuleProps<"div", typeof loadTodos> {
      title: string;
    }

    expectTypeOf<TodosProps["data"]>().toEqualTypeOf<
      LoaderData<typeof loadTodos>
    >();
  });
});
