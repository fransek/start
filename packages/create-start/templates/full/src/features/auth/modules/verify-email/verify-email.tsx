import { useLocale } from "@fransek/start/i18n";
import type { ModuleProps } from "@fransek/start/module";
import { createModule } from "@fransek/start/module";
import { buttonStyles } from "@fransek/ui/button";
import { Link } from "@tanstack/react-router";
import { AuthCard } from "../../components/auth-card";
import { useAuthTranslations } from "../../lib/translations";
import { useVerifyEmailTranslations } from "./lib/translations";

export interface VerifyEmailProps extends ModuleProps<"div"> {
  /** Set when Better Auth rejected the link; it verifies before redirecting. */
  failed?: boolean;
}

/**
 * Where an email verification link lands. Better Auth has already verified the
 * address, and signed the user in, by the time this renders; all that is left
 * is to say how it went.
 */
function VerifyEmail({ failed, ...props }: VerifyEmailProps) {
  const t = useVerifyEmailTranslations();
  const shared = useAuthTranslations();
  const locale = useLocale();

  return (
    <AuthCard
      {...props}
      title={failed ? t.failedTitle : t.verifiedTitle}
      description={failed ? t.failedDescription : t.verifiedDescription}
    >
      {failed ? (
        <Link
          to="/$locale/sign-in"
          params={{ locale }}
          className={buttonStyles({ variant: "outline" })}
        >
          {shared.goToSignIn}
        </Link>
      ) : (
        <Link to="/$locale" params={{ locale }} className={buttonStyles({})}>
          {t.continue}
        </Link>
      )}
    </AuthCard>
  );
}

export default createModule(VerifyEmail);
