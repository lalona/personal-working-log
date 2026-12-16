/** The USD→MXN exchange rate and the date it is for. */
export type FxQuote = {
  /** MXN per USD with Banxico's 4 decimals, e.g. `"18.4930"`. */
  rate: string;
  /** The rate's calendar date, yyyy-MM-dd. */
  date: string;
};

export type FxProvider = {
  readonly name: "banxico" | "fake";
  /** The latest published rate. Throws `FxUnavailableError` when there is none to use. */
  getLatestUsdMxn(): Promise<FxQuote>;
};

/** Why no rate could be fetched. The UI offers manual entry for every reason. */
export type FxUnavailableReason = "timeout" | "network" | "http" | "invalid_response" | "no_data";

/** The rate could not be fetched or used. Messages never include the token. */
export class FxUnavailableError extends Error {
  override readonly name = "FxUnavailableError";

  constructor(
    readonly reason: FxUnavailableReason,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}
