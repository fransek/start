import { Form } from "@fransek/form";
import { zodValidator } from "@fransek/form/zod";
import { useDataOrThrow } from "@fransek/start/api";
import { useReloadSession } from "@fransek/start/auth";
import { FormInput } from "@fransek/start/form";
import { useLocale } from "@fransek/start/i18n";
import type { ModuleProps } from "@fransek/start/module";
import { createModule } from "@fransek/start/module";
import { Alert } from "@fransek/ui/alert";
import { buttonStyles } from "@fransek/ui/button";
import { cn } from "@fransek/ui/utils";
import { Link, useRouter } from "@tanstack/react-router";
import { useStore } from "dharma-react/useStore";
import { AuthCard } from "../../components/auth-card";
import { SubmitButton } from "../../components/submit-button";
import { newPasswordSchema } from "../../lib/schemas";
import { useAuthTranslations } from "../../lib/translations";
import type { AuthMode } from "./lib/auth-modes";
import type { loadAuthFeatures } from "./lib/loader";
import { signInSchema } from "./lib/schemas";
import {
  setEmail,
  setName,
  setPassword,
  signInStore,
  submit,
} from "./lib/store";
import { useSignInTranslations } from "./lib/translations";

export interface SignInProps extends ModuleProps<
  "div",
  typeof loadAuthFeatures
> {
  /** The form to show. The page keeps it in the URL, so each has its own link. */
  mode: AuthMode;
  /**
   * Where to go once signed in, in place of home: the page that sent the
   * visitor here. Must already be a path on this site; see `returnPath`.
   */
  returnTo?: string;
}

/**
 * Sign in, sign up and ask for a password reset link, with email and password,
 * through Better Auth's browser client. A starting point: add providers beside
 * it.
 */
function SignIn({
  data,
  mode: requestedMode,
  returnTo,
  ...props
}: SignInProps) {
  const t = useSignInTranslations();
  const shared = useAuthTranslations();
  const locale = useLocale();
  const router = useRouter();
  const reloadSession = useReloadSession();
  const features = useDataOrThrow(data);
  // A link can ask for a reset that this deployment has no email to send.
  const mode =
    requestedMode === "forgot-password" && !features.passwordReset
      ? "sign-in"
      : requestedMode;
  const { name, email, password, notice } = useStore(signInStore);
  const signingUp = mode === "sign-up";
  const forgotPassword = mode === "forgot-password";
  const copy = {
    "sign-in": {
      title: t.signInTitle,
      description: t.signInDescription,
      submit: t.signIn,
    },
    "sign-up": {
      title: t.signUpTitle,
      description: t.signUpDescription,
      submit: t.signUp,
    },
    "forgot-password": {
      title: t.forgotPasswordTitle,
      description: t.forgotPasswordDescription,
      submit: t.sendResetLink,
    },
  }[mode];
  const linkStyles = cn(
    buttonStyles({ variant: "link", size: "sm" }),
    "self-center",
  );

  async function handleSubmit() {
    const links = {
      resetPassword: router.buildLocation({
        to: "/$locale/reset-password",
        params: { locale },
      }).href,
      verifyEmail: router.buildLocation({
        to: "/$locale/verify-email",
        params: { locale },
      }).href,
    };
    if (!(await submit(mode, links))) return;
    await reloadSession(
      returnTo ? { href: returnTo } : { to: "/$locale", params: { locale } },
    );
  }

  return (
    <AuthCard {...props} title={copy.title} description={copy.description}>
      {notice?.mode === mode && (
        <Alert variant="success" role="status">
          <Alert.Description>{notice.text}</Alert.Description>
        </Alert>
      )}
      <Form noValidate className="flex flex-col gap-4" onSubmit={handleSubmit}>
        {signingUp && (
          <FormInput
            state={name}
            onChange={setName}
            validation={{ onChange: zodValidator(signInSchema.name) }}
            label={t.name}
            autoComplete="name"
          />
        )}
        <FormInput
          state={email}
          onChange={setEmail}
          validation={{ onChange: zodValidator(signInSchema.email) }}
          label={t.email}
          type="email"
          autoComplete="email"
        />
        {!forgotPassword && (
          <FormInput
            state={password}
            onChange={setPassword}
            validation={{
              onChange: zodValidator(
                signingUp ? newPasswordSchema : signInSchema.password,
              ),
            }}
            label={t.password}
            type="password"
            autoComplete={signingUp ? "new-password" : "current-password"}
            description={signingUp ? shared.passwordHint : undefined}
          />
        )}
        <SubmitButton>{copy.submit}</SubmitButton>
      </Form>
      {/* The same page with another mode keeps the store, so what was typed
            in the email field carries over. */}
      <div className="flex flex-col items-center">
        <Link
          to="/$locale/sign-in"
          params={{ locale }}
          search={{
            mode: mode === "sign-in" ? "sign-up" : "sign-in",
            redirect: returnTo,
          }}
          className={linkStyles}
        >
          {signingUp
            ? t.toSignIn
            : forgotPassword
              ? t.backToSignIn
              : t.toSignUp}
        </Link>
        {mode === "sign-in" && features.passwordReset && (
          <Link
            to="/$locale/sign-in"
            params={{ locale }}
            search={{ mode: "forgot-password", redirect: returnTo }}
            className={linkStyles}
          >
            {t.toForgotPassword}
          </Link>
        )}
      </div>
    </AuthCard>
  );
}

export default createModule(SignIn);
