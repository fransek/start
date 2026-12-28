import { describe, expect, it } from "vitest";
import z from "zod";
import { checkEnv } from "./check";

const features = { auth: false };
const serverSchema = z.object({ STRIPE_SECRET_KEY: z.string() });
const clientSchema = z.object({ VITE_CONTACT_EMAIL: z.email() });

describe("checkEnv", () => {
  it("accepts an application without variables of its own", () => {
    expect(() =>
      checkEnv({ features, server: { source: {} }, client: { source: {} } }),
    ).not.toThrow();
  });

  it("lists the package's, the server's and the client's problems at once", () => {
    let message = "";
    try {
      checkEnv({
        features: { auth: true },
        server: { source: {}, schema: serverSchema },
        client: { source: {}, schema: clientSchema },
      });
    } catch (e) {
      message = (e as Error).message;
    }

    expect(message.split("\n")).toEqual([
      "Invalid environment variables:",
      "  DATABASE_URL: missing",
      "  BETTER_AUTH_SECRET: missing",
      "  STRIPE_SECRET_KEY: missing",
      "  VITE_CONTACT_EMAIL: missing",
      "See .env.example for what each one is for.",
    ]);
  });

  it("reads each side's variables from its own environment", () => {
    const source = {
      STRIPE_SECRET_KEY: "sk_test",
      VITE_CONTACT_EMAIL: "hello@example.com",
    };

    expect(() =>
      checkEnv({
        features,
        server: { source, schema: serverSchema },
        client: { source, schema: clientSchema },
      }),
    ).not.toThrow();
    expect(() =>
      checkEnv({
        features,
        server: { source, schema: serverSchema },
        client: { source: {}, schema: clientSchema },
      }),
    ).toThrow(/VITE_CONTACT_EMAIL: missing/);
  });

  it("lists a variable both sides declare once", () => {
    const schema = clientSchema;

    expect(() =>
      checkEnv({
        features,
        server: { source: {}, schema },
        client: { source: {}, schema },
      }),
    ).toThrow(
      "Invalid environment variables:\n  VITE_CONTACT_EMAIL: missing\nSee",
    );
  });

  it("reports a check on the whole schema without naming a variable", () => {
    const schema = z
      .object({ A: z.string().optional(), B: z.string().optional() })
      .refine((env) => env.A || env.B, "set A or B");

    expect(() =>
      checkEnv({
        features,
        server: { source: {}, schema },
        client: { source: {} },
      }),
    ).toThrow("Invalid environment variables:\n  set A or B\n");
  });
});
