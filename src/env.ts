import { z } from "zod";

const postgresUrl = z
  .url()
  .refine((value) => /^postgres(ql)?:\/\//.test(value), "Must be a postgres:// or postgresql:// URL");

const httpUrl = z.url({ protocol: /^https?$/ }).transform((value) => value.replace(/\/+$/, ""));

export const envSchema = z
  .object({
    DATABASE_URL: postgresUrl,
    APP_URL: httpUrl,
    BETTER_AUTH_SECRET: z.string().min(32, "Must be at least 32 characters"),
    OWNER_EMAIL: z.email(),
    MAIL_TRANSPORT: z.enum(["smtp", "mailpit", "console"]),
    GMAIL_USER: z.email().optional(),
    // Google shows the app password in groups of four separated by spaces.
    GMAIL_APP_PASSWORD: z
      .string()
      .transform((value) => value.replace(/\s+/g, ""))
      .pipe(z.string().length(16, "Must be the 16-character Gmail app password"))
      .optional(),
    FX_PROVIDER: z.enum(["banxico", "fake"]),
    BANXICO_TOKEN: z.string().min(1).optional(),
    CRON_SECRET: z.string().min(16, "Must be at least 16 characters"),
  })
  .superRefine((env, ctx) => {
    if (env.MAIL_TRANSPORT === "smtp") {
      if (!env.GMAIL_USER) {
        ctx.addIssue({ code: "custom", path: ["GMAIL_USER"], message: "Required when MAIL_TRANSPORT=smtp" });
      }
      if (!env.GMAIL_APP_PASSWORD) {
        ctx.addIssue({
          code: "custom",
          path: ["GMAIL_APP_PASSWORD"],
          message: "Required when MAIL_TRANSPORT=smtp",
        });
      }
    }
    if (env.FX_PROVIDER === "banxico" && !env.BANXICO_TOKEN) {
      ctx.addIssue({ code: "custom", path: ["BANXICO_TOKEN"], message: "Required when FX_PROVIDER=banxico" });
    }
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Validates environment variables. Empty strings count as unset, so `.env.example`
 * placeholders like `GMAIL_USER=` don't fail as invalid emails.
 * Error messages name the variables but never include their values.
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ""),
  );
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Invalid environment variables:\n${lines.join("\n")}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** The validated environment. Server-only: never import it from a client component. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
