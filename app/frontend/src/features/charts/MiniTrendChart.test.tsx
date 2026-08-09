// @ts-expect-error -- Vitest runs in Node; the browser-only frontend tsconfig intentionally omits Node types.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  getClampedTooltipPosition,
  getClampedTooltipStyle,
  getNearestTrendPointIndex,
  getPointerViewBoxX,
  getTooltipMeasurementKey,
  MiniTrendChart,
} from "./MiniTrendChart";

const points = [
  { period_key: "2026-05", value: 900 },
  { period_key: "2026-06", value: 943.5 },
];

describe("MiniTrendChart", () => {
  it("exposes each drawable point to keyboard and assistive technology", () => {
    const html = renderToStaticMarkup(<MiniTrendChart points={points} unit="万元" />);

    expect(html).toContain('role="group"');
    expect(html).not.toContain('role="img"');
    expect(html).toContain('aria-label="可交互趋势折线');
    expect(html).toContain('role="button"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-label="2026-05 900.0万"');
    expect(html).toContain('aria-label="2026-06 943.5万"');
  });

  it("renders an honest fallback when fewer than two points are drawable", () => {
    expect(
      renderToStaticMarkup(
        <MiniTrendChart
          points={[
            { period_key: "2026-05", value: null },
            { period_key: "2026-06", value: 943.5 },
          ]}
          unit="万元"
        />,
      ),
    ).toContain("数据不足");
  });

  it("retains the source time domain and splits geometry at missing periods", () => {
    const html = renderToStaticMarkup(
      <MiniTrendChart
        points={[
          { period_key: "2026-01", value: null },
          { period_key: "2026-02", value: 10 },
          { period_key: "2026-03", value: 12 },
          { period_key: "2026-04", value: null },
          { period_key: "2026-05", value: null },
          { period_key: "2026-06", value: 18 },
          { period_key: "2026-07", value: 20 },
          { period_key: "2026-08", value: null },
        ]}
        unit="万元"
      />,
    );

    expect(html.match(/mini-chart-line/g)).toHaveLength(2);
    expect(html.match(/mini-chart-area/g)).toHaveLength(2);
    expect(html).toContain("缺失 4 期");
    expect(html).toContain("2026-01、2026-04、2026-05、2026-08");
    expect(html).not.toContain('aria-label="2026-04');
    expect(html).toContain('aria-label="2026-06 18.0万"');
  });

  it("supports pointer selection and shell dismissal alongside keyboard controls", () => {
    const source = readFileSync(new URL("./MiniTrendChart.tsx", import.meta.url), "utf8");

    expect(source).toContain('className="mini-chart-pointer-surface"');
    expect(source).toContain("onPointerDown={activateNearestPoint}");
    expect(source).toContain("event.stopPropagation()");
    expect(source).toContain("onPointerDown={() => setHoverIndex(null)}");
    expect(source).toContain('className="mini-chart-keyboard-point"');
    expect(source).toContain('pointerEvents="none"');
    expect(source).toContain("onFocus={() => setHoverIndex(index)}");
    expect(source).toContain("onBlur={() => setHoverIndex(null)}");
  });

  it("converts rendered edge geometry into bounded inline positioning", () => {
    const leftEdge = getClampedTooltipPosition(
      "left",
      { left: 20, top: 100, width: 320, height: 180 },
      { left: 0, top: 92, width: 112, height: 58 },
    );
    const rightEdge = getClampedTooltipPosition(
      "right",
      { left: 20, top: 100, width: 320, height: 180 },
      { left: 320, top: 270, width: 112, height: 58 },
    );

    expect(leftEdge).toEqual({ key: "left", left: 8, top: 8 });
    expect(getClampedTooltipStyle(leftEdge)).toEqual({ left: 8, top: 8, right: "auto", transform: "none" });
    expect(rightEdge).toEqual({ key: "right", left: 200, top: 114 });
  });

  it("clamps the tooltip above a fixed bottom occluder in a short viewport", () => {
    expect(getClampedTooltipPosition(
      "landscape",
      { left: 20, top: 200, width: 320, height: 180 },
      { left: 320, top: 320, width: 112, height: 58 },
      { top: 0, bottom: 322 },
    )).toEqual({ key: "landscape", left: 200, top: 56 });
  });

  it("remeasures when tooltip content units change", () => {
    expect(getTooltipMeasurementKey(1, points, "万元")).not.toBe(getTooltipMeasurementKey(1, points, "%"));
  });

  it("resolves the nearest dense point and clamps both plot edges", () => {
    const densePointXs = Array.from({ length: 12 }, (_, index) => 28 + (index / 11) * 314);

    expect(getNearestTrendPointIndex(-100, densePointXs)).toBe(0);
    expect(getNearestTrendPointIndex(28, densePointXs)).toBe(0);
    expect(getNearestTrendPointIndex(198.7, densePointXs)).toBe(6);
    expect(getNearestTrendPointIndex(342, densePointXs)).toBe(11);
    expect(getNearestTrendPointIndex(999, densePointXs)).toBe(11);
  });

  it.each([
    ["singular inverse", () => ({ inverse: () => { throw new Error("singular"); } }), () => ({ x: 0, y: 0, matrixTransform: () => ({ x: 0, y: 0 }) })],
    ["throwing matrix transform", () => ({ inverse: () => ({}) }), () => ({ x: 0, y: 0, matrixTransform: () => { throw new Error("transform"); } })],
    ["non-finite matrix result", () => ({ inverse: () => ({}) }), () => ({ x: 0, y: 0, matrixTransform: () => ({ x: Number.NaN, y: 0 }) })],
  ])("falls back to responsive viewBox mapping for a %s CTM", (_label, getCtm, createPoint) => {
    const svg = {
      getScreenCTM: getCtm,
      createSVGPoint: createPoint,
      getBoundingClientRect: () => ({ left: 100, width: 180 }),
      viewBox: { baseVal: { x: 0, width: 360 } },
    } as unknown as SVGSVGElement;

    expect(getPointerViewBoxX(svg, 190, 20)).toBe(180);
    expect(getPointerViewBoxX(svg, 50, 20)).toBe(0);
    expect(getPointerViewBoxX(svg, 400, 20)).toBe(360);
  });
});
