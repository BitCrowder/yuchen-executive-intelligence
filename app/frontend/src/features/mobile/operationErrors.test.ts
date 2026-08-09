import { describe, expect, it } from "vitest";
import { operationErrorReducer } from "./operationErrors";

describe("operation error state", () => {
  it("preserves sequential rescan then refresh failures and clears only the retried operation", () => {
    let state = operationErrorReducer(undefined, { type: "rescan-failed", message: "扫描失败" });
    state = operationErrorReducer(state, { type: "refresh-failed", message: "刷新失败" });
    expect(state).toEqual({ rescan: "扫描失败", refresh: "刷新失败" });
    state = operationErrorReducer(state, { type: "rescan-started" });
    expect(state).toEqual({ rescan: null, refresh: "刷新失败" });
  });

  it("preserves sequential refresh then rescan failures and clears only a successful refresh", () => {
    let state = operationErrorReducer(undefined, { type: "refresh-failed", message: "刷新失败" });
    state = operationErrorReducer(state, { type: "rescan-failed", message: "扫描失败" });
    expect(state).toEqual({ rescan: "扫描失败", refresh: "刷新失败" });
    state = operationErrorReducer(state, { type: "refresh-succeeded" });
    expect(state).toEqual({ rescan: "扫描失败", refresh: null });
  });
});
