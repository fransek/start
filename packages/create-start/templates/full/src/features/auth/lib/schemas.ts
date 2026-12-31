import { getTranslation } from "@fransek/start/i18n";
import z from "zod";
import { translations } from "./translations";

/** For a password being chosen, when signing up or after a reset. */
export const newPasswordSchema = z
  .string()
  .min(8, { error: () => getTranslation(translations).passwordTooShort });
