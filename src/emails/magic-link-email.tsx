import { Text } from "react-email";
import { emailTranslator, type EmailTranslator } from "./i18n";
import { ActionButton, EmailLayout, styles } from "./layout";
import { renderEmail, textBlocks, type RenderedEmail } from "./render";

export type MagicLinkEmailData = { url: string };

const LANGUAGE = "es";

function MagicLinkEmail({ data, t }: { data: MagicLinkEmailData; t: EmailTranslator }) {
  return (
    <EmailLayout lang={LANGUAGE} preview={t("magicLink.expiry")}>
      <Text style={styles.text}>{t("magicLink.intro")}</Text>
      <ActionButton href={data.url} label={t("magicLink.button")} fallback={t("common.linkFallback")} />
      <Text style={styles.muted}>
        {t("magicLink.expiry")}
        <br />
        {t("magicLink.ignore")}
      </Text>
    </EmailLayout>
  );
}

/** The owner's login link (Spanish). */
export async function magicLinkEmail(data: MagicLinkEmailData): Promise<RenderedEmail> {
  const t = emailTranslator(LANGUAGE);
  const text = textBlocks(
    t("magicLink.intro"),
    data.url,
    `${t("magicLink.expiry")}\n${t("magicLink.ignore")}`,
  );
  return renderEmail(t("magicLink.subject"), <MagicLinkEmail data={data} t={t} />, text);
}
