import { Form } from "@fransek/form";
import { zodValidator } from "@fransek/form/zod";
import { useReloadSession } from "@fransek/start/auth";
import { FormInput } from "@fransek/start/form";
import { useLocale } from "@fransek/start/i18n";
import type { ModuleProps } from "@fransek/start/module";
import { createModule } from "@fransek/start/module";
import { buttonStyles } from "@fransek/ui/button";
import { cn } from "@fransek/ui/utils";
import { Link } from "@tanstack/react-router";
import { useStore } from "dharma-react/useStore";
import { AuthCard } from "../../components/auth-card";
import { SubmitButton } from "../../components/submit-button";
import { newPasswordSchema } from "../../lib/schemas";
import { useAuthTranslations } from "../../lib/translations";
import { resetPasswordStore, setPassword, submit } from "./lib/store";
import { useResetPasswordTranslations } from "./lib/translations";

export interface ResetPasswordProps extends ModuleProps<"div"> {
  /**
   * From the emailed link, by way of Better Auth's redirect. Absent when the
   * link was invalid or expired, which Better Auth reports instead of a token.
   */
  token?: string;
}

/** Choosing a new password from the link a password reset email carries. */
function ResetPassword({ token, ...props }: ResetPasswordProps) {
  const t = useResetPasswordTranslations();
  const shared = useAuthTranslations();
  const locale = useLocale();
  const reloadSession = useReloadSession();
  const password = useStore(resetPasswordStore, (state) => state.password);
  const linkStyles = cn(
    buttonStyles({ variant: "link", size: "sm" }),
    "self-center",
  );

  async function handleSubmit() {
    if (!token || !(await submit(token))) return;
    // The reset revoked every session, this browser's included, so the
    // session the page loaded with is stale.
    await reloadSession({ to: "/$locale/sign-in", params: { locale } });
  }

  return (
    <AuthCard
      {...props}
      title={token ? t.title : t.expiredTitle}
      description={token ? t.description : t.expiredDescription}
    >
      {token && (
        <Form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={handleSubmit}
        >
          <FormInput
            state={password}
            onChange={setPassword}
            validation={{ onChange: zodValidator(newPasswordSchema) }}
            label={t.password}
            type="password"
            autoComplete="new-password"
            description={shared.passwordHint}
          />
          <SubmitButton>{t.submit}</SubmitButton>
        </Form>
      )}
      <Link
        to="/$locale/sign-in"
        params={{ locale }}
        search={token ? {} : { mode: "forgot-password" }}
        className={linkStyles}
      >
        {token ? shared.goToSignIn : t.askForNewLink}
      </Link>
    </AuthCard>
  );
}

export default createModule(ResetPassword);
