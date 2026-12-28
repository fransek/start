#!/usr/bin/env node
// The package's command line. Plain JavaScript outside `src`, so it is neither
// a module entry nor in a barrel, and runs without a build step of its own.
import process from "node:process";
import { parseArgs } from "node:util";

const PACKAGE = "@fransek/start";

const commands = {
  "check-env": checkEnv,
  "grant-admin": grantAdmin,
};

const command = process.argv[2];
if (!Object.hasOwn(commands, command)) {
  console.error(
    [
      `Usage: fransek-start <command>`,
      "",
      "Commands:",
      "  check-env            Validate the environment under production rules",
      "  grant-admin <email>  Make a user an admin, with Better Auth's admin plugin",
    ].join("\n"),
  );
  process.exit(command ? 1 : 0);
}
await commands[command]();

/** The `start()` plugin of a resolved Vite config, which says how the app is set up. */
function startPlugin(config) {
  const plugin = config.plugins.find((p) => p.name === PACKAGE);
  if (!plugin?.api?.features) {
    console.error(
      `${PACKAGE}: the Vite config has no start() plugin, so there is no app here to work with. Run this from the app's root.`,
    );
    process.exit(1);
  }
  return plugin;
}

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
  const plugin = startPlugin(config);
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

/**
 * Makes a user an admin, or takes that away with `--revoke`. Better Auth lets
 * only an admin do it, so the first one has to come from here. It loads the
 * app's own Better Auth instance, which knows the admin plugin's settings and
 * keeps the sessions it stores in Redis up to date.
 */
async function grantAdmin() {
  const usage =
    "Usage: fransek-start grant-admin <email> [--revoke] [--allow-unverified]";
  let args;
  try {
    args = parseArgs({
      args: process.argv.slice(3),
      allowPositionals: true,
      options: {
        revoke: { type: "boolean" },
        "allow-unverified": { type: "boolean" },
      },
    });
  } catch (error) {
    console.error(`${error.message}\n\n${usage}`);
    process.exit(1);
  }
  const [email, ...rest] = args.positionals;
  if (!email || rest.length) {
    console.error(usage);
    process.exit(1);
  }

  const { createRunnableDevEnvironment, loadEnv, resolveConfig } =
    await import("vite");
  // As a build, since resolving it for a dev server may create a database.
  const config = await resolveConfig(
    { logLevel: "silent" },
    "build",
    "development",
  );
  const plugin = startPlugin(config);
  // The server reads `process.env`, into which the app's Vite config may or
  // may not have loaded the `.env` files. The shell's variables win.
  if (config.envDir) {
    const env = loadEnv(config.mode, config.envDir, "");
    for (const [name, value] of Object.entries(env)) {
      process.env[name] ??= value;
    }
  }

  let environment;
  try {
    if (!plugin.api.features().auth) {
      throw new Error(
        "Auth is off in this app, so it has no users. Turn it on with start({ auth: true }).",
      );
    }
    if (!process.env.DATABASE_URL) {
      throw new Error(
        "DATABASE_URL is not set, so there are no users to find.",
      );
    }
    // Vite's `runnerImport`, but with the app's `VITE_` variables, which the
    // app's files may read, and open until the command is done, so that
    // whatever the package imports lazily still loads. Of the app's plugins
    // only `start()` runs: a framework's are made for its own environments.
    environment = createRunnableDevEnvironment(
      "inline",
      await resolveConfig(
        {
          configFile: false,
          root: config.root,
          envDir: config.envDir,
          envPrefix: config.envPrefix,
          cacheDir: config.cacheDir,
          logLevel: "silent",
          plugins: [plugin],
          resolve: {
            alias: config.resolve.alias,
            tsconfigPaths: config.resolve.tsconfigPaths,
          },
          environments: {
            inline: {
              consumer: "server",
              dev: { moduleRunnerTransform: true },
              // The package's own files import what only the plugin resolves.
              resolve: { external: true, noExternal: [PACKAGE] },
            },
          },
        },
        "serve",
        config.mode,
      ),
      { runnerOptions: { hmr: false }, hot: false },
    );
    await environment.init();
    const { auth } = await environment.runner.import(
      `${PACKAGE}/auth/instance`,
    );
    const { grantAdmin } = await import("../dist/auth/grant-admin.js");
    const message = await grantAdmin(auth, {
      email,
      revoke: args.values.revoke,
      allowUnverified: args.values["allow-unverified"],
    });
    console.log(`${message}\nDatabase: ${databaseName()}`);
  } catch (error) {
    console.error(describe(error));
    process.exitCode = 1;
  } finally {
    await environment?.close();
  }
  // The database pool would hold the process open until its connections idle.
  process.exit();
}

/** Which database the command worked on, without its credentials. */
function databaseName() {
  const { host, pathname } = new URL(process.env.DATABASE_URL);
  return `${host}${pathname}`;
}

/** An error's message and those of its causes, where a driver says what failed. */
function describe(error) {
  if (!(error instanceof Error)) return String(error);
  // A refused connection to a name with several addresses has no message.
  const message = error.message || error.code || error.name;
  return error.cause ? `${message}\n  ${describe(error.cause)}` : message;
}
