/** Where the application runs, see `deploymentEnv`. */
export type DeploymentEnv = "development" | "preview" | "production";

declare global {
  interface ImportMetaEnv {
    /** Set by the package's Vite plugin. The value of `deploymentEnv`. */
    readonly DEPLOYMENT_ENV: DeploymentEnv;
  }
}

/**
 * Where the application runs: `development` under the dev server, `preview`
 * in a build for a Vercel preview, and `production` in any other build, one
 * run locally included.
 *
 * Safe on both sides. The Vite plugin fixes the value when the app is built,
 * so the server and the browser always agree, and a bundle leaves out the
 * code behind a comparison that is false in it. A module behind a dynamic
 * `import()` still gets a chunk, which nothing loads; compare
 * `import.meta.env.DEPLOYMENT_ENV` itself to leave that out too.
 */
export const deploymentEnv: DeploymentEnv = import.meta.env.DEPLOYMENT_ENV;
