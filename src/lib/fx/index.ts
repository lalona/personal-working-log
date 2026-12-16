import { getEnv } from "@/env";
import { createBanxicoProvider } from "./banxico";
import { createFakeFxProvider } from "./fake";
import type { FxProvider, FxQuote } from "./types";

export { FxUnavailableError, type FxProvider, type FxQuote, type FxUnavailableReason } from "./types";

let provider: FxProvider | undefined;

/** The provider chosen by `FX_PROVIDER`. Server-only. Kept for the process, so its cache lasts. */
export function getFxProvider(): FxProvider {
  if (!provider) {
    const env = getEnv();
    provider =
      env.FX_PROVIDER === "banxico"
        ? createBanxicoProvider({ token: env.BANXICO_TOKEN! })
        : createFakeFxProvider();
  }
  return provider;
}

/** Replaces the provider (tests). `null` goes back to the one from the environment. */
export function setFxProvider(next: FxProvider | null): void {
  provider = next ?? undefined;
}

/** The latest USD→MXN rate. Throws `FxUnavailableError`; callers offer manual entry. */
export function getLatestUsdMxn(): Promise<FxQuote> {
  return getFxProvider().getLatestUsdMxn();
}
