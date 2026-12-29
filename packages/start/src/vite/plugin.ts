import { existsSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { loadEnv } from "vite";
import type { DeploymentEnv } from "../env/deployment";
import type { AnalyticsProxy } from "./analytics-proxy";
import { createAnalyticsProxy } from "./analytics-proxy";
import { createClaimableDatabase, writeDatabaseUrl } from "./neon";

export interface StartPluginOptions {
  /** The application's config, built with `defineConfig`. Default: `start.config.ts`. */
  config?: string;
  /**
   * The application's `translations` for the package's own strings. Default:
   * `start.translations.ts`, or the package's English strings when that file
   * does not exist.
   */
  translations?: string;
  /**
   * The application's Drizzle schema module: a file, or a directory with an
   * `index.ts`. Default: `src/db/schema.ts`, else `src/db/schema/index.ts`,
   * or an empty schema when neither exists.
   */
  dbSchema?: string;
  /**
   * Better Auth: the session behind every request (`getUser`), the auth
   * client and the `/api/auth` endpoints. Needs a database, with the Better
   * Auth tables in its schema, and `better-auth`, `drizzle-orm` and `pg`
   * installed. Default: off, so every request is a signed-out visitor's.
   */
  auth?: boolean;
  /**
   * PostHog: `AppError` reports itself, and the API's middleware records each
   * request. Needs `posthog-js`, `posthog-node` and `@posthog/react`
   * installed. Default: on when `POSTHOG_KEY` or `VITE_POSTHOG_KEY` is set
   * where the app is built (the shell or a `.env` file), off otherwise.
   */
  analytics?: boolean;
  /**
   * The path on the app's own domain that the browser reaches PostHog through,
   * so that adblockers, which block PostHog's domains, do not drop events. Set
   * another if a blocklist takes up the default, or `false` to send to PostHog
   * directly. Served by Nitro, and only for PostHog Cloud: without the
   * `nitro()` plugin, or with any other `VITE_POSTHOG_HOST`, the browser always
   * sends directly. Default: `/api/relay`.
   */
  analyticsProxy?: false | `/${string}`;
  /**
   * The application's replacements for the package's own React components:
   * a module whose default export is built with `defineComponents`. Default:
   * `src/start.components.tsx`, or the package's own components when that file
   * does not exist.
   */
  components?: string;
  /**
   * In development, with `DATABASE_URL` unset, creates a claimable Neon
   * database, writes its URL to `.env.local` and sets it for the dev server.
   * Such a database needs no account, arrives empty and is deleted after 72
   * hours unless claimed at the link logged with it. Default: on when the
   * application uses a database, which is when auth is on or the schema file
   * exists. Never in a build, a test run or CI.
   */
  claimableDatabase?: boolean;
  /**
   * The application's Better Auth server instance: a module exporting `auth`,
   * built with `createAuth` from `@fransek/start/auth/create`. Default:
   * `src/start.auth.ts`, or `createAuth()` when that file does not exist.
   * Only read with `auth` on.
   */
  authServer?: string;
  /**
   * The application's Better Auth browser client: a module exporting
   * `authClient`, built with `createAuthClient` from
   * `@fransek/start/auth/create-client`. Default: `src/start.auth-client.ts`,
   * or `createAuthClient()` when that file does not exist.
   */
  authClient?: string;
  /**
   * The application's own server variables: a module exporting
   * `serverEnvSchema`, a Zod object. They are validated with the package's
   * and read from `serverEnv` in `@fransek/start/env/server`. Default:
   * `src/start.env.ts`, or none when that file does not exist.
   */
  envServer?: string;
  /**
   * The application's own `VITE_` variables: a module exporting
   * `clientEnvSchema`, a Zod object. They are validated with the package's
   * and read from `clientEnv` in `@fransek/start/env`. Apart from the server's,
   * since the browser loads this one. Default: `src/start.env-client.ts`, or
   * none when that file does not exist.
   */
  envClient?: string;
}

/** What the plugin tells other tools, through its `api`. */
export interface StartPluginApi {
  /**
   * The optional features the application turned on, as the build sees
   * them. Settled once the config is resolved: analytics may depend on the
   * environment. `fransek-start check-env` reads it to validate the
   * environment the way the built server will.
   */
  features: () => { auth: boolean; analytics: boolean };
  /**
   * The absolute paths of the files that declare the application's own
   * environment variables, or `undefined` for one it does not have. For
   * `fransek-start check-env` too.
   */
  envFiles: () => { server?: string; client?: string };
}

/** What Nitro calls on any Vite plugin that has one, when the app uses Nitro. */
interface NitroModule {
  name: string;
  setup: (nitro: { options: { routeRules: Record<string, object> } }) => void;
}

const PACKAGE = "@fransek/start";
// Where the schema is looked for when `dbSchema` does not say, in order.
const DEFAULT_SCHEMAS = ["src/db/schema.ts", "src/db/schema/index.ts"];
const virtual = (name: string) => `virtual:${PACKAGE}/${name}`;
// Rollup's convention for a module no file backs, so no other plugin tries to
// load it from disk.
const loaded = (id: string) => `\0${id}`;

// What the package's browser code imports from other packages, by feature.
// Excluding the package from pre-bundling hides these from Vite's scan, so
// it would serve them unbundled, and a CommonJS module among them breaks the
// page: `@base-ui/react`, under `@fransek/ui`, imports
// `use-sync-external-store/shim`. Named through the package, since an app
// need not depend on them itself.
const clientDependencies = {
  core: [
    "@fransek/ui/button",
    "@fransek/ui/dialog",
    "@fransek/ui/spinner",
    "@fransek/ui/toast",
    "@fransek/ui/utils",
    "lucide-react",
  ],
  auth: ["better-auth/react"],
  analytics: ["posthog-js", "@posthog/react/slim"],
  form: [
    "@fransek/form",
    "@fransek/ui/autocomplete",
    "@fransek/ui/checkbox",
    "@fransek/ui/checkbox-group",
    "@fransek/ui/combobox",
    "@fransek/ui/input",
    "@fransek/ui/number-field",
    "@fransek/ui/otp-field",
    "@fransek/ui/radio-group",
    "@fransek/ui/select",
    "@fransek/ui/slider",
    "@fransek/ui/switch",
    "@fransek/ui/textarea",
  ],
};

/** Whether the application has `dependency` installed. */
function isInstalled(dependency: string, appRoot: string) {
  // By hand rather than with `require.resolve`, which also searches
  // `NODE_PATH`: pnpm points that at every package in the workspace.
  let directory = appRoot;
  for (;;) {
    if (existsSync(path.join(directory, "node_modules", dependency))) {
      return true;
    }
    const parent = path.dirname(directory);
    if (parent === directory) return false;
    directory = parent;
  }
}

/**
 * Which deployment the app is served or built for. Only the dev server is
 * development: a build that is not a Vercel preview's is production, so one
 * made elsewhere never shows what production hides.
 */
function deploymentOf(command: "serve" | "build"): DeploymentEnv {
  if (command === "serve") return "development";
  // The process's own variable, not a `.env` file's: `vercel env pull` writes
  // `VERCEL_ENV` to one, where it says nothing about a build made locally.
  return process.env.VERCEL_ENV === "preview" ? "preview" : "production";
}

/**
 * Connects the package to the application: its config, translations,
 * database schema, environment variables and replacement components, each read
 * by the package through a virtual module that this resolves, and the optional
 * features it turned on. A feature left off is replaced by a stand-in that imports nothing, so its dependencies need
 * not be installed and never reach a bundle. Paths are relative to the Vite
 * root.
 *
 * Add it before `tanstackStart()`. The files' types are registered
 * separately, through `Register` in `@fransek/start/app/register`.
 */
export function start(
  options: StartPluginOptions = {},
): Plugin<StartPluginApi> & { nitro: NitroModule } {
  const auth = options.auth ?? false;
  // Settled in `configResolved`, once the environment can be read.
  let analytics = options.analytics ?? false;
  let posthogHost: string | undefined;
  // Set once Nitro has taken the rules, which it does while Vite's config is
  // resolved: an app without Nitro has nothing to serve the path.
  let analyticsProxy: AnalyticsProxy | undefined;
  let root = process.cwd();

  /** The schema's path, or `undefined` when the application has none. */
  const findSchema = (appRoot: string) =>
    (options.dbSchema ? [options.dbSchema] : DEFAULT_SCHEMAS)
      .map((file) => path.resolve(appRoot, file))
      .find((file) => existsSync(file));

  // Each optional file, with the module that stands in when it is missing.
  // One the application names explicitly must exist.
  const files: Record<string, { file: string; fallback?: string }> = {
    [virtual("config")]: {
      file: options.config ?? "start.config.ts",
    },
    [virtual("translations")]: {
      file: options.translations ?? "start.translations.ts",
      fallback: options.translations
        ? undefined
        : `export { defaultTranslations as translations } from "${PACKAGE}/app/default-translations";`,
    },
    [virtual("db-schema")]: {
      file: options.dbSchema ?? DEFAULT_SCHEMAS[0],
      fallback: options.dbSchema ? undefined : "export {};",
    },
    [virtual("auth")]: {
      file: options.authServer ?? "src/start.auth.ts",
      fallback: options.authServer
        ? undefined
        : `import { createAuth } from "${PACKAGE}/auth/create";\nexport const auth = createAuth();`,
    },
    [virtual("auth-client")]: {
      file: options.authClient ?? "src/start.auth-client.ts",
      fallback: options.authClient
        ? undefined
        : `import { createAuthClient } from "${PACKAGE}/auth/create-client";\nexport const authClient = createAuthClient();`,
    },
    [virtual("env")]: {
      file: options.envServer ?? "src/start.env.ts",
      fallback: options.envServer
        ? undefined
        : "export const serverEnvSchema = undefined;",
    },
    [virtual("env-client")]: {
      file: options.envClient ?? "src/start.env-client.ts",
      fallback: options.envClient
        ? undefined
        : "export const clientEnvSchema = undefined;",
    },
    [virtual("components")]: {
      file: options.components ?? "src/start.components.tsx",
      fallback: options.components ? undefined : "export default {};",
    },
  };

  /** Where a file is, or `undefined` when its fallback stands in for it. */
  const locate = (id: string) => {
    if (id === virtual("db-schema") && !options.dbSchema) {
      return findSchema(root);
    }
    const { file, fallback } = files[id];
    const absolute = path.resolve(root, file);
    return fallback !== undefined && !existsSync(absolute)
      ? undefined
      : absolute;
  };

  const generate = (): Record<string, string> => ({
    [virtual("features")]: [
      analytics
        ? `export { captureAppError, identifyUser, resetIdentity } from "${PACKAGE}/analytics/utils";`
        : "export function captureAppError() {}\nexport function identifyUser() {}\nexport function resetIdentity() {}",
      auth
        ? `export { getClientUser } from "${PACKAGE}/auth/client";`
        : "export async function getClientUser() { return null; }",
    ].join("\n"),
    [virtual("server-features")]: [
      analytics
        ? `export { distinctIdFromRequest } from "${PACKAGE}/analytics/cookie";`
        : "export function distinctIdFromRequest() { return undefined; }",
      auth
        ? `export { sessionFromRequest } from "${PACKAGE}/auth/session";`
        : `import { Result } from "evercatch";\nexport async function sessionFromRequest() { return Result.ok(null); }`,
    ].join("\n"),
    [virtual("enabled-features")]:
      `export const auth = ${auth};\nexport const analytics = ${analytics};\nexport const analyticsProxy = ${JSON.stringify(analyticsProxy)};`,
  });
  let generated = generate();

  return {
    name: PACKAGE,
    enforce: "pre",
    api: {
      features: () => ({ auth, analytics }),
      envFiles: () => ({
        server: locate(virtual("env")),
        client: locate(virtual("env-client")),
      }),
    },
    nitro: {
      name: PACKAGE,
      setup(nitro) {
        const proxyPath = options.analyticsProxy ?? "/api/relay";
        if (!analytics || proxyPath === false) return;
        const created = createAnalyticsProxy(proxyPath, posthogHost);
        created?.addTo(nitro);
        analyticsProxy = created?.proxy;
        generated = generate();
      },
    },
    config(config, { command, mode }) {
      const appRoot = path.resolve(config.root ?? process.cwd());
      const envDir = config.envDir
        ? path.resolve(appRoot, config.envDir)
        : appRoot;
      // Read when the app is built, not when it runs: leaving PostHog out of
      // the bundle is only possible then. The key is fixed at build time
      // anyway, since Vite inlines `VITE_POSTHOG_KEY` into the client. Read
      // here rather than once the config is resolved, because which
      // dependencies to pre-bundle depends on it.
      //
      // The shell's variables and the app's `.env` files, as Vite reads them; a
      // blank one counts as unset, as in the package's own env.
      const env = loadEnv(mode, envDir, "");
      analytics =
        options.analytics ?? Boolean(env.POSTHOG_KEY || env.VITE_POSTHOG_KEY);
      posthogHost = env.VITE_POSTHOG_HOST;
      generated = generate();
      const include = [
        ...clientDependencies.core,
        ...(auth ? clientDependencies.auth : []),
        ...(analytics ? clientDependencies.analytics : []),
        // No option turns the form components on, so having their optional
        // peer installed stands in for one; Vite warns about a dependency
        // listed here that it cannot find.
        ...(isInstalled("@fransek/form", appRoot)
          ? clientDependencies.form
          : []),
      ];
      const resolved = {
        // Replaced in the source before bundling, so code it rules out takes
        // the modules only that code imports with it, lazy ones included. A
        // constant in a virtual module would leave a lazy one's chunk behind.
        define: {
          "import.meta.env.DEPLOYMENT_ENV": JSON.stringify(
            deploymentOf(command),
          ),
        },
        // The package imports the virtual modules above, which only this
        // plugin can resolve. Pre-bundling it (in the browser) or leaving it
        // for Node to load (on the server) would both bypass the plugin.
        optimizeDeps: {
          exclude: [PACKAGE],
          include: include.map((dependency) => `${PACKAGE} > ${dependency}`),
        },
        ssr: { noExternal: [PACKAGE] },
      };
      const wantsDatabase =
        command === "serve" &&
        mode !== "test" &&
        !process.env.CI &&
        (options.claimableDatabase ??
          (auth || findSchema(appRoot) !== undefined)) &&
        !loadEnv(mode, envDir, "DATABASE_URL").DATABASE_URL;
      // Only awaited when there is a database to create, so the hook stays
      // synchronous otherwise.
      return wantsDatabase
        ? provisionDatabase(envDir).then(() => resolved)
        : resolved;
    },
    configResolved(config) {
      root = config.root;
      if (auth && findSchema(root) === undefined) {
        const schema = options.dbSchema ?? DEFAULT_SCHEMAS.join(" or ");
        throw new Error(
          `${PACKAGE}: auth stores its users in the database, but there is no schema at ${schema}. Add one with the Better Auth tables, or turn auth off.`,
        );
      }
    },
    resolveId(id) {
      if (Object.hasOwn(generated, id)) return loaded(id);
      if (!Object.hasOwn(files, id)) return null;
      const file = locate(id);
      return file === undefined ? loaded(id) : this.resolve(file);
    },
    load(id) {
      if (!id.startsWith("\0")) return null;
      const name = id.slice(1);
      if (Object.hasOwn(generated, name)) return generated[name];
      if (Object.hasOwn(files, name)) return files[name].fallback ?? null;
      return null;
    },
  };
}

// Two configs resolved at once (a restart racing the first start) would each
// see DATABASE_URL unset and create a database. Once one exists it is in
// `process.env`, which `loadEnv` reads, so nothing needs remembering after.
let provisioning: Promise<void> | undefined;

function provisionDatabase(envDir: string) {
  provisioning ??= (async () => {
    const file = path.join(envDir, ".env.local");
    try {
      const database = await createClaimableDatabase();
      writeDatabaseUrl(file, database);
      // The `.env` files were read into `process.env` before this ran, if at
      // all, and the server reads `DATABASE_URL` from there.
      process.env.DATABASE_URL = database.url;
      console.info(
        [
          `${PACKAGE}: DATABASE_URL was unset, so a claimable Neon database was created and written to ${path.relative(process.cwd(), file) || file}.`,
          `  It is empty: run your migrations (\`db:migrate\`) before using it.`,
          `  It is deleted ${database.expiresAt.toUTCString()} unless claimed at ${database.claimUrl}`,
        ].join("\n"),
      );
    } catch (error) {
      // The dev server still starts; the database client says DATABASE_URL is
      // missing when first used, as it would without this.
      console.warn(
        `${PACKAGE}: DATABASE_URL is unset and creating a claimable Neon database failed (${error instanceof Error ? error.message : String(error)}). Set DATABASE_URL in .env.local.`,
      );
    }
  })().finally(() => {
    provisioning = undefined;
  });
  return provisioning;
}
