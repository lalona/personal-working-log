import type { CSSProperties, ReactNode } from "react";
import { Body, Button, Container, Head, Hr, Html, Link, Preview, Section, Text } from "react-email";

// Inline styles only: email clients ignore most stylesheets. System fonts, one column,
// at most 600 px wide, so it reads the same in Gmail, Outlook and on phones.
export const colors = { text: "#18181b", muted: "#71717a", border: "#e4e4e7", soft: "#f4f4f5" };

export const styles = {
  body: {
    backgroundColor: "#ffffff",
    color: colors.text,
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji"',
    margin: 0,
    padding: "24px 0",
  },
  container: { maxWidth: "600px", padding: "0 16px" },
  text: { fontSize: "15px", lineHeight: "24px", margin: "0 0 16px" },
  muted: { fontSize: "13px", lineHeight: "20px", color: colors.muted, margin: "0 0 12px" },
  heading: {
    fontSize: "13px",
    lineHeight: "20px",
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    color: colors.muted,
    margin: "24px 0 8px",
  },
  hr: { borderColor: colors.border, margin: "24px 0" },
  link: { color: colors.text, textDecoration: "underline" },
  table: { width: "100%", borderCollapse: "collapse" },
  cell: {
    fontSize: "14px",
    lineHeight: "20px",
    padding: "8px 8px 8px 0",
    borderBottom: `1px solid ${colors.border}`,
    verticalAlign: "top",
    textAlign: "left",
  },
} satisfies Record<string, CSSProperties>;

export function EmailLayout({
  preview,
  lang,
  children,
}: {
  preview: string;
  lang: string;
  children: ReactNode;
}) {
  return (
    <Html lang={lang}>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>{children}</Container>
      </Body>
    </Html>
  );
}

/** The main action, plus the plain link for clients that block buttons. */
export function ActionButton({ href, label, fallback }: { href: string; label: string; fallback: string }) {
  return (
    <Section style={{ margin: "8px 0 24px" }}>
      <Button
        href={href}
        style={{
          backgroundColor: colors.text,
          color: "#ffffff",
          borderRadius: "8px",
          fontSize: "15px",
          fontWeight: 600,
          padding: "12px 20px",
          textDecoration: "none",
          display: "inline-block",
        }}
      >
        {label}
      </Button>
      <Text style={{ ...styles.muted, margin: "12px 0 0" }}>
        {fallback}{" "}
        <Link href={href} style={{ ...styles.link, color: colors.muted, wordBreak: "break-all" }}>
          {href}
        </Link>
      </Text>
    </Section>
  );
}

export function Divider() {
  return <Hr style={styles.hr} />;
}

/** Closing line with the owner's name, when Ajustes has one. */
export function Signoff({ signoff, name }: { signoff: string; name: string }) {
  return (
    <Text style={styles.text}>
      {signoff}
      {name && (
        <>
          <br />
          {name}
        </>
      )}
    </Text>
  );
}
