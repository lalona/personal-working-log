import { Fragment } from "react";
import { Link } from "react-email";
import { toSegments } from "@/domain/jira";
import { styles } from "./layout";

/** Text with its line breaks as <br>, for email clients that ignore `white-space`. */
function Lines({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return lines.map((line, index) => (
    <Fragment key={index}>
      {index > 0 && <br />}
      {line}
    </Fragment>
  ));
}

/**
 * An entry description: Jira keys linked (when the client has a Jira URL), line breaks
 * kept. Built from toSegments() and React text nodes, so user text is always escaped.
 */
export function EmailDescription({ text, jiraBaseUrl }: { text: string; jiraBaseUrl: string | null }) {
  return toSegments(text, jiraBaseUrl).map((segment, index) =>
    segment.type === "text" ? (
      <Lines key={index} text={segment.value} />
    ) : segment.url ? (
      <Link key={index} href={segment.url} style={styles.link}>
        {segment.key}
      </Link>
    ) : (
      <Fragment key={index}>{segment.key}</Fragment>
    ),
  );
}
