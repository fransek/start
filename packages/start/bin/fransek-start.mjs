#!/usr/bin/env node
// The package's command line. Plain JavaScript outside `src`, so it is neither
// a module entry nor in a barrel, and runs without a build step of its own.
import process from "node:process";

const PACKAGE = "@fransek/start";

const commands = {
  "check-env": checkEnv,
};

const command = process.argv[2];
if (!Object.hasOwn(commands, command)) {
  console.error(
    [
      `Usage: fransek-start <command>`,
      "",
      "Commands:",
      "  check-env  Validate the environment under production rules",
    ].join("\n"),
  );
  process.exit(command ? 1 : 0);
}
await commands[command]();

/**
 * Validates the environment against the schemas the built app starts with, the
 * package's and the app's own, so a missing or malformed variable fails a
 * deploy instead of every request once it is live. Which variables are
 * required depends on the app's Vite config: the features it turns on, and
 * where the app declares its own. So the config is resolved first.
 */
async function checkEnv() {
  // A Vercel preview runs as production, and that is where the stricter rules
  // apply; the build environment does not necessarily say so. Set before Vite
  // resolves the config, so `.env.production` files are what it reads.
  process.env.NODE_ENV = "production";

  const { resolveConfig, runnerImport } = await import("vite");
  const config = await resolveConfig(
    { mode: "production", logLevel: "silent" },
    "build",
    "production",
  );
  const plugin = config.plugins.find((p) => p.name === PACKAGE);
  if (!plugin?.api?.features) {
    console.error(
      `${PACKAGE}: the Vite config has no start() plugin, so there is nothing to check against.`,
    );
    process.exit(1);
  }
  const files = plugin.api.envFiles();

  try {
    // The app's files are TypeScript, so Vite loads them.
    const load = async (file, name) => {
      if (!file) return undefined;
      const { module } = await runnerImport(file, {
        root: config.root,
        mode: "production",
        logLevel: "silent",
        resolve: { alias: config.resolve.alias },
      });
      if (!module[name]) throw new Error(`${file} does not export ${name}.`);
      return module[name];
    };
    const { checkEnv } = await import("../dist/env/check.js");
    checkEnv({
      features: plugin.api.features(),
      server: {
        source: process.env,
        schema: await load(files.server, "serverEnvSchema"),
      },
      client: {
        // What Vite inlines into the build, `.env` files included.
        source: config.env,
        schema: await load(files.client, "clientEnvSchema"),
      },
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    // On a preview this is seldom a setting anyone forgot, so the message
    // above would send the reader the wrong way.
    if (process.env.VERCEL_ENV === "preview" && !process.env.DATABASE_URL) {
      console.error(
        [
          "",
          "Without DATABASE_URL on a Vercel preview, the Neon integration most",
          "likely could not create a database branch for it: a Neon project",
          "holds 10 branches on the free plan, and archived ones count.",
        ].join("\n"),
      );
    }
    process.exit(1);
  }
  console.log("Environment variables are valid.");
}
