import { describe, expect, it, vi } from "vitest";
import { BANXICO_FIX_URL, createBanxicoProvider, parseBanxicoResponse } from "@/lib/fx/banxico";
import { createFakeFxProvider, FAKE_USD_MXN_RATE } from "@/lib/fx/fake";
import { FxUnavailableError } from "@/lib/fx/types";

function sieBody(dato: string, fecha = "15/12/2026") {
  return {
    bmx: {
      series: [{ idSerie: "SF43718", titulo: "Tipo de cambio FIX", datos: [{ fecha, dato }] }],
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** A fetch that answers `respond()` each time, recording the calls. */
function mockFetch(respond: () => Response | Promise<Response>) {
  return vi.fn<typeof fetch>(async () => respond());
}

/** A fetch that never answers until its signal aborts, like a hung server. */
function hangingFetch() {
  return vi.fn<typeof fetch>(
    (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }),
  );
}

async function failure(promise: Promise<unknown>): Promise<FxUnavailableError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(FxUnavailableError);
  return error as FxUnavailableError;
}

describe("parseBanxicoResponse", () => {
  it("reads the rate and turns dd/MM/yyyy into yyyy-MM-dd", () => {
    expect(parseBanxicoResponse(sieBody("18.4930", "05/01/2026"))).toEqual({
      rate: "18.4930",
      date: "2026-01-05",
    });
  });

  it("pads the rate to 4 decimals and accepts thousands separators", () => {
    expect(parseBanxicoResponse(sieBody("18.49")).rate).toBe("18.4900");
    expect(parseBanxicoResponse(sieBody(" 1,018.4930 ")).rate).toBe("1018.4930");
  });

  it.each(["N/E", "", "-18.49", "18,49", "abc", "0.0000"])("rejects %j as no data", (dato) => {
    expect(() => parseBanxicoResponse(sieBody(dato))).toThrow(
      expect.objectContaining({ name: "FxUnavailableError", reason: "no_data" }),
    );
  });

  it("treats a series without data points as no data", () => {
    expect(() => parseBanxicoResponse({ bmx: { series: [{ idSerie: "SF43718" }] } })).toThrow(
      expect.objectContaining({ reason: "no_data" }),
    );
    expect(() => parseBanxicoResponse({ bmx: { series: [{ datos: [] }] } })).toThrow(
      expect.objectContaining({ reason: "no_data" }),
    );
  });

  it.each([
    ["null", null],
    ["no bmx", {}],
    ["empty series", { bmx: { series: [] } }],
    ["datos not a list", { bmx: { series: [{ datos: "x" }] } }],
    ["numeric dato", { bmx: { series: [{ datos: [{ fecha: "15/12/2026", dato: 18.49 }] }] } }],
    ["bad date format", sieBody("18.4930", "2026-12-15")],
    ["impossible date", sieBody("18.4930", "31/02/2026")],
  ])("rejects a malformed response (%s)", (_label, body) => {
    expect(() => parseBanxicoResponse(body)).toThrow(expect.objectContaining({ reason: "invalid_response" }));
  });
});

describe("createBanxicoProvider", () => {
  it("calls the SIE endpoint with the token and returns the quote", async () => {
    const fetch = mockFetch(() => jsonResponse(sieBody("18.4930")));
    const provider = createBanxicoProvider({ token: "secret-token", fetch });

    await expect(provider.getLatestUsdMxn()).resolves.toEqual({ rate: "18.4930", date: "2026-12-15" });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(BANXICO_FIX_URL);
    expect(init?.headers).toEqual({ "Bmx-Token": "secret-token", Accept: "application/json" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("fails with no_data when Banxico answers N/E", async () => {
    const provider = createBanxicoProvider({
      token: "t",
      fetch: mockFetch(() => jsonResponse(sieBody("N/E"))),
    });
    expect((await failure(provider.getLatestUsdMxn())).reason).toBe("no_data");
  });

  it("times out when Banxico does not answer", async () => {
    const provider = createBanxicoProvider({ token: "t", fetch: hangingFetch(), timeoutMs: 20 });
    const error = await failure(provider.getLatestUsdMxn());
    expect(error.reason).toBe("timeout");
  });

  it("uses a 5-second timeout by default", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const provider = createBanxicoProvider({
      token: "t",
      fetch: mockFetch(() => jsonResponse(sieBody("18.4930"))),
    });
    await provider.getLatestUsdMxn();
    expect(timeout).toHaveBeenCalledWith(5_000);
    timeout.mockRestore();
  });

  it("fails with invalid_response on malformed JSON", async () => {
    const fetch = mockFetch(() => new Response("<html>Mantenimiento</html>", { status: 200 }));
    const provider = createBanxicoProvider({ token: "t", fetch });
    expect((await failure(provider.getLatestUsdMxn())).reason).toBe("invalid_response");
  });

  it("fails with invalid_response on JSON of the wrong shape", async () => {
    const provider = createBanxicoProvider({
      token: "t",
      fetch: mockFetch(() => jsonResponse({ error: "x" })),
    });
    expect((await failure(provider.getLatestUsdMxn())).reason).toBe("invalid_response");
  });

  it("fails with http on an error status, without leaking the token", async () => {
    const provider = createBanxicoProvider({
      token: "secret-token",
      fetch: mockFetch(() => new Response("Unauthorized", { status: 401 })),
    });
    const error = await failure(provider.getLatestUsdMxn());
    expect(error.reason).toBe("http");
    expect(error.message).toContain("401");
    expect(error.message).not.toContain("secret-token");
  });

  it("fails with network when the request cannot be made", async () => {
    const fetch = mockFetch(() => Promise.reject(new TypeError("fetch failed")));
    const provider = createBanxicoProvider({ token: "t", fetch });
    expect((await failure(provider.getLatestUsdMxn())).reason).toBe("network");
  });

  it("caches a successful answer for an hour", async () => {
    let time = 0;
    let dato = "18.4930";
    const fetch = mockFetch(() => jsonResponse(sieBody(dato)));
    const provider = createBanxicoProvider({ token: "t", fetch, now: () => time });

    await provider.getLatestUsdMxn();
    dato = "18.5000";
    time = 60 * 60 * 1000 - 1;
    expect((await provider.getLatestUsdMxn()).rate).toBe("18.4930");
    expect(fetch).toHaveBeenCalledTimes(1);

    time = 60 * 60 * 1000;
    expect((await provider.getLatestUsdMxn()).rate).toBe("18.5000");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not cache failures", async () => {
    let fail = true;
    const fetch = mockFetch(() =>
      fail ? new Response("", { status: 503 }) : jsonResponse(sieBody("18.4930")),
    );
    const provider = createBanxicoProvider({ token: "t", fetch });

    await failure(provider.getLatestUsdMxn());
    fail = false;
    await expect(provider.getLatestUsdMxn()).resolves.toMatchObject({ rate: "18.4930" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("shares one request between concurrent calls", async () => {
    const fetch = mockFetch(() => jsonResponse(sieBody("18.4930")));
    const provider = createBanxicoProvider({ token: "t", fetch });
    const [a, b] = await Promise.all([provider.getLatestUsdMxn(), provider.getLatestUsdMxn()]);
    expect(a).toEqual(b);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("createFakeFxProvider", () => {
  it("returns the fixed rate dated today in Mexico City", async () => {
    // 03:00 UTC on Dec 16 is still Dec 15 in Mexico City.
    const provider = createFakeFxProvider({ now: () => new Date("2026-12-16T03:00:00Z") });
    await expect(provider.getLatestUsdMxn()).resolves.toEqual({
      rate: FAKE_USD_MXN_RATE,
      date: "2026-12-15",
    });
  });
});
