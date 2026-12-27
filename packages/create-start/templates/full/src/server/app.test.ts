import { describe, expect, it } from "vitest";
import { app } from "./app";

describe("the API", () => {
  it("answers an unknown path with 404", async () => {
    const response = await app.request("/api/missing");

    expect(response.status).toBe(404);
  });

  it("limits how often one client can call it", async () => {
    let response = await app.request("/api/missing");
    for (let i = 0; i < 300; i++) {
      response = await app.request("/api/missing");
    }

    expect(response.status).toBe(429);
    expect(response.headers.has("retry-after")).toBe(true);
  });
});
