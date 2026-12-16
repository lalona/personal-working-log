import { afterEach, describe, expect, it } from "vitest";
import { getFxProvider, getLatestUsdMxn, setFxProvider } from "@/lib/fx";
import { FAKE_USD_MXN_RATE } from "@/lib/fx/fake";

describe("getLatestUsdMxn", () => {
  afterEach(() => setFxProvider(null));

  it("uses the provider chosen by FX_PROVIDER", async () => {
    expect(getFxProvider().name).toBe("fake");
    await expect(getLatestUsdMxn()).resolves.toMatchObject({ rate: FAKE_USD_MXN_RATE });
  });

  it("can be replaced in tests", async () => {
    setFxProvider({
      name: "banxico",
      getLatestUsdMxn: async () => ({ rate: "17.0000", date: "2026-12-15" }),
    });
    await expect(getLatestUsdMxn()).resolves.toEqual({ rate: "17.0000", date: "2026-12-15" });
  });
});
