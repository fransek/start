/** The forms the `Auth` module can show. Apart from the view, for the page to import. */
export const authModes = ["sign-in", "sign-up", "forgot-password"] as const;
export type AuthMode = (typeof authModes)[number];
