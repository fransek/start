// @vitest-environment happy-dom
import { Result } from "evercatch";
import { describe, expect, it, vi } from "vitest";
import { invalidateTags } from "../cache/cache";
import { AppError } from "../error/error";
import { createLoader } from "./create-loader";

type Loaded = Result<string, AppError>;

const ok = (value: string): Loaded => Result.ok(value);

describe("createLoader", () => {
  it("resolves a failure to its public response", async () => {
    const error = new AppError("down", AppError.Type.NETWORK);
    const load = createLoader(async (): Promise<Loaded> => Result.err(error));

    await expect(load()).resolves.toEqual(Result.err(error.response()));
  });

  it("loads on every call without a cache", async () => {
    const fn = vi.fn(async (id: string) => ok(id));
    const load = createLoader(fn);

    await expect(load("a")).resolves.toEqual(Result.ok("a"));
    await load("a");

    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("hands back the promise it already has for the same arguments", () => {
    const fn = vi.fn(async (id: string) => ok(id));
    const load = createLoader(fn, { cache: { maxAge: 60_000 } });

    expect(load("a")).toBe(load("a"));
    expect(load("a")).not.toBe(load("b"));
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("loads again after a failure rather than keeping it", async () => {
    const fn = vi
      .fn<() => Promise<Loaded>>()
      .mockResolvedValueOnce(
        Result.err(new AppError("down", AppError.Type.NETWORK)),
      )
      .mockResolvedValue(ok("up"));
    const load = createLoader(fn, { cache: { maxAge: 60_000 } });

    await load();

    await expect(load()).resolves.toEqual(Result.ok("up"));
  });

  it("loads again once a tag its arguments name is invalidated", () => {
    const load = createLoader(async (id: string) => ok(id), {
      cache: { maxAge: 60_000, tags: (id) => [`post:${id}`] },
    });
    const first = load("a");

    invalidateTags("post:b");
    expect(load("a")).toBe(first);

    invalidateTags("post:a");
    expect(load("a")).not.toBe(first);
  });
});
