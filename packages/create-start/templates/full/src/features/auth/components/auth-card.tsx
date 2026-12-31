import type { ModuleProps } from "@fransek/start/module";
import { Card } from "@fransek/ui/card";
import { mergeProps } from "@fransek/ui/utils";
import type { ReactNode } from "react";

export interface AuthCardProps extends ModuleProps<"div"> {
  title: string;
  description: string;
  children: ReactNode;
}

/** The card every auth module is drawn in; its title is the page's heading. */
export function AuthCard({
  title,
  description,
  children,
  ...props
}: AuthCardProps) {
  return (
    <Card {...mergeProps(props, { className: "w-full max-w-sm" })}>
      <Card.Content className="gap-6 p-6">
        <Card.Header className="flex flex-col gap-1">
          <Card.Title render={<h1 />} className="heading-lg">
            {title}
          </Card.Title>
          <Card.Description>{description}</Card.Description>
        </Card.Header>
        {children}
      </Card.Content>
    </Card>
  );
}
