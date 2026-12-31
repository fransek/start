import { FormState } from "@fransek/form";
import { Button } from "@fransek/ui/button";
import type { ReactNode } from "react";

/** Submits the form it is in, and is disabled while that is in flight. */
export function SubmitButton({ children }: { children: ReactNode }) {
  return (
    <FormState>
      {({ isSubmitting }) => (
        <Button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 w-full"
          // Keeps focus in the field: its blur would show its error and push
          // the button out from under the pointer before mouseup, losing the
          // click. Submitting validates every field anyway.
          onMouseDown={(event) => event.preventDefault()}
        >
          {children}
        </Button>
      )}
    </FormState>
  );
}
