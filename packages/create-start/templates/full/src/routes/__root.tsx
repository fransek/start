import interFont from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import { PostHogProvider } from "@fransek/start/analytics";
import { createRootRoute } from "@fransek/start/auth";
import { useLocale } from "@fransek/start/i18n";
import { ErrorBoundary, Suspense } from "@fransek/start/module";
import { OpenGraphLocales, getOrigin } from "@fransek/start/seo";
import { ThemeHead } from "@fransek/start/theme";
import { ToastProvider } from "@fransek/start/toast";
import { TanStackDevtools } from "@tanstack/react-devtools";
import {
  HeadContent,
  Scripts,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import type { ReactNode } from "react";
import Footer from "../features/footer/footer";
import Header from "../features/header/header";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
  beforeLoad: () => ({ origin: getOrigin() }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // Otherwise found only once the stylesheet has loaded. The other
      // character sets load when a page uses them.
      {
        rel: "preload",
        href: interFont,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      // The files in `public/`, which an app replaces under the same names.
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      {
        rel: "icon",
        href: "/favicon-96x96.png",
        type: "image/png",
        sizes: "96x96",
      },
      { rel: "shortcut icon", href: "/favicon.ico" },
      {
        rel: "apple-touch-icon",
        href: "/apple-touch-icon.png",
        sizes: "180x180",
      },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  }),
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const router = useRouter();
  const href = useRouterState({ select: (state) => state.location.href });

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <ThemeHead />
        <HeadContent />
        <OpenGraphLocales locale={locale} />
      </head>
      <body className="bg-background font-sans text-foreground antialiased">
        <PostHogProvider>
          {/* The page is one stacking context: its own z-indexes (the sticky
              header, an input's icon) order it inside, and never above a
              dialog, menu or toast, which portal to the end of <body>. Those
              stack by the order they open in, so need no z-index of their own. */}
          <div className="isolate flex min-h-screen flex-col">
            <Header />
            <main className="flex flex-1 flex-col items-center px-4 py-16 sm:py-24">
              <ErrorBoundary
                resetKeys={[href]}
                reload={() => void router.invalidate()}
              >
                <Suspense>{children}</Suspense>
              </ErrorBoundary>
            </main>
            <Footer />
          </div>
          <ToastProvider />
          <TanStackDevtools
            config={{ position: "bottom-right" }}
            plugins={[
              {
                name: "TanStack Router",
                render: <TanStackRouterDevtoolsPanel />,
              },
            ]}
          />
        </PostHogProvider>
        <Scripts />
      </body>
    </html>
  );
}
