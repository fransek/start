import { seo } from "@fransek/start/seo";
import { createFileRoute } from "@tanstack/react-router";
import z from "zod";
import GettingStarted from "../features/getting-started/getting-started";
import Greeting from "../features/greeting/greeting";
import { loadGreeting } from "../features/greeting/lib/loader";

export const Route = createFileRoute("/")({
  validateSearch: z.object({ name: z.string().optional() }),
  loaderDeps: ({ search }) => ({ name: search.name ?? "world" }),
  // Not awaited: the greeting suspends on its own while the rest renders.
  loader: ({ deps }) => ({ greeting: loadGreeting(deps.name) }),
  head: (ctx) =>
    seo(ctx, {
      title: { en: "Home" },
      description: { en: "An app built on @fransek/start." },
    }),
  component: Home,
});

function Home() {
  const { greeting } = Route.useLoaderData();
  const navigate = Route.useNavigate();

  return (
    <div className="flex w-full max-w-5xl flex-col gap-16">
      <Greeting
        data={greeting}
        onGreet={(name) => void navigate({ search: { name } })}
      />
      <GettingStarted />
    </div>
  );
}
