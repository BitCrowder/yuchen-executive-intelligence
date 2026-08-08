import { describe, expect, it } from "vitest";
import { closeMobileLayer, openMobileLayer } from "./layerState";

describe("mobile layer state", () => {
  it("keeps only one sheet open", () => {
    expect(openMobileLayer("history", "context")).toBe("context");
    expect(openMobileLayer("more", "history")).toBe("history");
  });

  it("closes only the top matching layer", () => {
    expect(closeMobileLayer("history", "history")).toBe("none");
    expect(closeMobileLayer("context", "history")).toBe("context");
  });
});
