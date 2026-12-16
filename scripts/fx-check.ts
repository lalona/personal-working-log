/**
 * Fetches the latest USD→MXN FIX rate from Banxico with BANXICO_TOKEN, to compare by hand
 * with Banxico's FIX page. Ignores FX_PROVIDER: it always calls Banxico.
 * Usage: `pnpm fx:check`.
 */
import { createBanxicoProvider } from "../src/lib/fx/banxico";
import { FxUnavailableError } from "../src/lib/fx/types";

async function main(): Promise<void> {
  const token = process.env.BANXICO_TOKEN?.trim();
  if (!token) {
    console.error("BANXICO_TOKEN is not set in .env.");
    process.exit(1);
  }
  try {
    const { rate, date } = await createBanxicoProvider({ token }).getLatestUsdMxn();
    console.log(`Banxico FIX (SF43718): ${rate} MXN per USD, dated ${date}.`);
  } catch (error) {
    if (error instanceof FxUnavailableError) {
      console.error(`Banxico rate unavailable (${error.reason}): ${error.message}`);
      process.exit(1);
    }
    throw error;
  }
}

void main();
