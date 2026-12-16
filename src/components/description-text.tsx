import { toSegments } from "@/domain/jira";
import { cn } from "@/lib/utils";

/**
 * An entry description with its Jira keys as links (when the client has a Jira URL).
 * Built from toSegments(), so user text is never turned into HTML. Line breaks are kept.
 */
export function DescriptionText({
  text,
  jiraBaseUrl,
  className,
}: {
  text: string;
  jiraBaseUrl: string | null;
  className?: string;
}) {
  return (
    <p className={cn("break-words whitespace-pre-line", className)}>
      {toSegments(text, jiraBaseUrl).map((segment, index) =>
        segment.type === "text" ? (
          segment.value
        ) : segment.url ? (
          <a
            key={index}
            href={segment.url}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary underline underline-offset-2"
          >
            {segment.key}
          </a>
        ) : (
          <span key={index} className="font-medium">
            {segment.key}
          </span>
        ),
      )}
    </p>
  );
}
