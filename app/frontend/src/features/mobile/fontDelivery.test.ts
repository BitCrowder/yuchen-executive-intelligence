// @ts-expect-error -- Vitest runs in Node; the browser frontend config omits Node types.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const indexHtml = readFileSync(new URL("../../../index.html", import.meta.url), "utf8");
const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
const mobileStyles = readFileSync(new URL("./mobile.css", import.meta.url), "utf8");

describe("system font delivery", () => {
  it("contains no external font request or Sora/Literata family", () => {
    expect(indexHtml).not.toMatch(/fonts\.(googleapis|gstatic)\.com/i);
    expect(`${styles}\n${mobileStyles}`).not.toMatch(/Sora|Literata/);
  });
});
