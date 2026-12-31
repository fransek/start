import { useTranslation } from "@fransek/start/i18n";

const en = {
  signInTitle: "Welcome back",
  signInDescription: "Sign in to your account.",
  signUpTitle: "Create an account",
  signUpDescription: "It takes an email address and a password.",
  name: "Name",
  email: "Email",
  password: "Password",
  signIn: "Sign in",
  signUp: "Create account",
  toSignUp: "No account yet? Create one",
  toSignIn: "Have an account? Sign in",
  checkEmail: "Check your email for a link to verify your address.",
  forgotPasswordTitle: "Reset your password",
  forgotPasswordDescription:
    "Enter your email address and we will send you a link to choose a new password.",
  sendResetLink: "Send reset link",
  resetLinkSent: "If an account uses that address, a reset link is on its way.",
  toForgotPassword: "Forgot your password?",
  backToSignIn: "Back to sign in",
  nameRequired: "Enter your name",
  emailRequired: "Enter your email address",
  emailInvalid: "Enter a valid email address",
  passwordRequired: "Enter your password",
};

export const translations = { en };

export const useSignInTranslations = () => useTranslation(translations);
