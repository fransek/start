import { useTranslation } from "@fransek/start/i18n";

const en = {
  title: "Choose a new password",
  description: "Enter the password you want to sign in with from now on.",
  password: "New password",
  submit: "Save password",
  success: "Your password has been changed. Sign in with the new one.",
  expiredTitle: "This link has expired",
  expiredDescription:
    "A reset link works once, and not for long. Ask for a new one from the sign-in page.",
  askForNewLink: "Ask for a new link",
};

export const translations = { en };

export const useResetPasswordTranslations = () => useTranslation(translations);
