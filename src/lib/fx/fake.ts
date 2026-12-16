import { todayIn } from "@/domain/dates";
import type { FxProvider } from "./types";

/** The rate the fake provider always returns. */
export const FAKE_USD_MXN_RATE = "18.4930";

/** A fixed rate dated today in Mexico City, for development and E2E. No network. */
export function createFakeFxProvider(options: { rate?: string; now?: () => Date } = {}): FxProvider {
  const rate = options.rate ?? FAKE_USD_MXN_RATE;
  const now = options.now ?? (() => new Date());
  return {
    name: "fake",
    async getLatestUsdMxn() {
      return { rate, date: todayIn("America/Mexico_City", now()) };
    },
  };
}
