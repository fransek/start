import type { AuthErrorMessages } from "@fransek/start/auth";
import { useTranslation } from "@fransek/start/i18n";

/** Only what several modules show; each keeps the rest of its strings itself. */
const en = {
  passwordHint: "At least 8 characters.",
  passwordTooShort: "Use at least 8 characters",
  goToSignIn: "Go to sign in",
};

export const translations = { en };

/**
 * What the auth forms show for the Better Auth error codes they can provoke.
 * Matched by code, not status: a 401 from sign-in is usually a wrong email or
 * password, but Better Auth also answers 401 when it fails to create the
 * session. A code not listed here falls back to the `AUTH` type's default.
 */
export const authErrorMessages: AuthErrorMessages = {
  INVALID_EMAIL_OR_PASSWORD: { en: "Invalid email or password." },
  INVALID_EMAIL: { en: "That email address is not valid." },
  EMAIL_NOT_VERIFIED: {
    en: "Verify your email to sign in. We have sent you a new link.",
  },
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: {
    en: "An account with that email already exists.",
  },
  PASSWORD_TOO_SHORT: { en: "That password is too short." },
  PASSWORD_TOO_LONG: { en: "That password is too long." },
  INVALID_TOKEN: {
    en: "This link has expired. Ask for a new one from the sign-in page.",
  },
};

export const useAuthTranslations = () => useTranslation(translations);
