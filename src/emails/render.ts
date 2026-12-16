import type { ReactElement } from "react";
import { render } from "react-email";

/** A ready-to-send email: subject, HTML and plain-text versions. */
export type RenderedEmail = { subject: string; html: string; text: string };

export async function renderEmail(
  subject: string,
  element: ReactElement,
  text: string,
): Promise<RenderedEmail> {
  return { subject, html: await render(element), text: text.trim() + "\n" };
}

/** Joins plain-text blocks with a blank line between them, skipping empty ones. */
export function textBlocks(...blocks: (string | null | undefined | false)[]): string {
  return blocks.filter((block): block is string => typeof block === "string" && block !== "").join("\n\n");
}
