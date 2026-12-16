import { isValidCalendarDate } from "@/domain/dates";
import { formatFx } from "@/domain/format";
import { FxUnavailableError, type FxProvider, type FxQuote } from "./types";

/** Banxico's FIX rate (series SF43718), latest value only. */
export const BANXICO_FIX_URL =
  "https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF43718/datos/oportuno";

const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_CACHE_MS = 60 * 60 * 1000;

// "18.4930", or with thousands separators as Banxico writes large values ("1,234.5000").
const DATO_PATTERN = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;
const FECHA_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;

function invalid(message: string): FxUnavailableError {
  return new FxUnavailableError("invalid_response", message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Reads `bmx.series[0].datos[0]` from a SIE response. `fecha` is dd/MM/yyyy and `dato`
 * a decimal string. Banxico writes "N/E" when there is no value; that is `no_data`.
 */
export function parseBanxicoResponse(body: unknown): FxQuote {
  const series = isRecord(body) && isRecord(body.bmx) ? body.bmx.series : undefined;
  if (!Array.isArray(series)) throw invalid("Banxico response has no bmx.series");
  const first = series[0];
  if (!isRecord(first)) throw invalid("Banxico response has an empty bmx.series");
  if (first.datos === undefined) throw new FxUnavailableError("no_data", "Banxico returned no data points");
  if (!Array.isArray(first.datos)) throw invalid("Banxico series datos is not a list");
  const point = first.datos[0];
  if (point === undefined) throw new FxUnavailableError("no_data", "Banxico returned no data points");
  if (!isRecord(point) || typeof point.fecha !== "string" || typeof point.dato !== "string") {
    throw invalid("Banxico data point lacks fecha or dato");
  }

  const fecha = FECHA_PATTERN.exec(point.fecha.trim());
  const date = fecha ? `${fecha[3]}-${fecha[2]}-${fecha[1]}` : "";
  if (!isValidCalendarDate(date)) throw invalid(`Banxico date is not dd/MM/yyyy: "${point.fecha}"`);

  const dato = point.dato.trim();
  if (!DATO_PATTERN.test(dato)) {
    throw new FxUnavailableError("no_data", `Banxico value is not a number: "${point.dato}"`);
  }
  const rate = formatFx(dato.replaceAll(",", ""));
  if (Number(rate) <= 0)
    throw new FxUnavailableError("no_data", `Banxico value is not positive: "${point.dato}"`);
  return { rate, date };
}

export type BanxicoOptions = {
  token: string;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  timeoutMs?: number;
  cacheMs?: number;
};

/**
 * Banxico SIE provider. A successful answer is cached (1 hour by default); failures are
 * not, so the next call tries again. Concurrent calls share one request.
 */
export function createBanxicoProvider(options: BanxicoOptions): FxProvider {
  const doFetch = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheMs = options.cacheMs ?? DEFAULT_CACHE_MS;

  let cached: { quote: FxQuote; expiresAt: number } | undefined;
  let inFlight: Promise<FxQuote> | undefined;

  async function fetchQuote(): Promise<FxQuote> {
    let response: Response;
    try {
      response = await doFetch(BANXICO_FIX_URL, {
        headers: { "Bmx-Token": options.token, Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch (error) {
      if (error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError")) {
        throw new FxUnavailableError("timeout", `Banxico did not answer within ${timeoutMs} ms`, {
          cause: error,
        });
      }
      throw new FxUnavailableError("network", "Could not reach Banxico", { cause: error });
    }
    if (!response.ok) {
      throw new FxUnavailableError("http", `Banxico answered HTTP ${response.status}`);
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      if (error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError")) {
        throw new FxUnavailableError("timeout", `Banxico did not answer within ${timeoutMs} ms`, {
          cause: error,
        });
      }
      throw new FxUnavailableError("invalid_response", "Banxico response is not JSON", { cause: error });
    }
    return parseBanxicoResponse(body);
  }

  return {
    name: "banxico",
    getLatestUsdMxn() {
      if (cached && now() < cached.expiresAt) return Promise.resolve(cached.quote);
      inFlight ??= fetchQuote()
        .then((quote) => {
          cached = { quote, expiresAt: now() + cacheMs };
          return quote;
        })
        .finally(() => {
          inFlight = undefined;
        });
      return inFlight;
    },
  };
}
