import { describe, expect, it, vi } from "vitest";
import {
  clearNewEntryRequest,
  getNewEntryRequest,
  requestNewEntry,
  subscribeNewEntryRequest,
} from "@/lib/new-entry-request";

describe("new entry request store", () => {
  it("gives each request a new id, notifies, and clears", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeNewEntryRequest(listener);
    expect(getNewEntryRequest()).toBeNull();

    requestNewEntry();
    const first = getNewEntryRequest();
    requestNewEntry();
    expect(getNewEntryRequest()).not.toBe(first);
    expect(listener).toHaveBeenCalledTimes(2);

    clearNewEntryRequest();
    clearNewEntryRequest(); // nothing pending: no extra notification
    expect(getNewEntryRequest()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
    requestNewEntry();
    expect(listener).toHaveBeenCalledTimes(3);
    clearNewEntryRequest();
  });
});
