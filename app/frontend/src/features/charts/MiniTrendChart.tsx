import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import type { TrendSeries } from "../../api";
import { clampTooltipPosition, getTrendTooltipPlacement } from "../ui/layout";

export interface MiniTrendChartProps {
  points: TrendSeries["points"];
  unit: string;
}

type TooltipBounds = { left: number; top: number; width: number; height: number };
type VisibleTooltipBounds = { top: number; bottom: number };

export interface ClampedTooltipPosition {
  key: string;
  left: number;
  top: number;
}

export function getTooltipMeasurementKey(index: number, points: TrendSeries["points"], unit: string) {
  return `${unit}:${index}:${points.map((point) => `${point.period_key}:${point.value}`).join("|")}`;
}

export function getClampedTooltipPosition(
  key: string,
  shellBounds: TooltipBounds,
  tooltipBounds: TooltipBounds,
  visibleBounds?: VisibleTooltipBounds,
): ClampedTooltipPosition {
  const visibleTop = visibleBounds
    ? Math.min(shellBounds.height, Math.max(0, visibleBounds.top - shellBounds.top))
    : 0;
  const visibleBottom = visibleBounds
    ? Math.min(shellBounds.height, Math.max(visibleTop, visibleBounds.bottom - shellBounds.top))
    : shellBounds.height;
  const clamped = clampTooltipPosition(
    { left: tooltipBounds.left - shellBounds.left, top: tooltipBounds.top - shellBounds.top - visibleTop },
    { width: shellBounds.width, height: visibleBottom - visibleTop },
    { width: tooltipBounds.width, height: tooltipBounds.height },
  );
  return { key, left: clamped.left, top: clamped.top + visibleTop };
}

function getVisibleTooltipBounds(): VisibleTooltipBounds {
  const viewportTop = window.visualViewport?.offsetTop ?? 0;
  const viewportBottom = viewportTop + (window.visualViewport?.height ?? window.innerHeight);
  const dock = document.querySelector<HTMLElement>(".mobile-bottom-nav");
  const dockBounds = dock?.getBoundingClientRect();
  return {
    top: viewportTop,
    bottom: dockBounds && dockBounds.top < viewportBottom && dockBounds.bottom > viewportTop
      ? Math.max(viewportTop, dockBounds.top)
      : viewportBottom,
  };
}

export function getClampedTooltipStyle(position: ClampedTooltipPosition): CSSProperties {
  return { left: position.left, top: position.top, right: "auto", transform: "none" };
}

export function getNearestTrendPointIndex(pointerX: number, pointXs: number[]) {
  if (!pointXs.length) return -1;
  let nearestIndex = 0;
  let nearestDistance = Math.abs(pointerX - pointXs[0]);
  for (let index = 1; index < pointXs.length; index += 1) {
    const distance = Math.abs(pointerX - pointXs[index]);
    if (distance < nearestDistance) {
      nearestIndex = index;
      nearestDistance = distance;
    }
  }
  return nearestIndex;
}

export function getPointerViewBoxX(svg: SVGSVGElement, clientX: number, clientY: number) {
  try {
    const transform = svg.getScreenCTM();
    if (transform && typeof svg.createSVGPoint === "function") {
      const point = svg.createSVGPoint();
      point.x = clientX;
      point.y = clientY;
      const transformedX = point.matrixTransform(transform.inverse()).x;
      if (Number.isFinite(transformedX)) return transformedX;
    }
  } catch {
    // Singular or partially implemented SVG matrices fall through to viewBox mapping.
  }

  const bounds = svg.getBoundingClientRect();
  const viewBox = svg.viewBox.baseVal;
  const viewBoxX = Number.isFinite(viewBox.x) ? viewBox.x : 0;
  if (!Number.isFinite(bounds.width) || bounds.width <= 0 || !Number.isFinite(viewBox.width)) return viewBoxX;
  const ratio = Math.min(1, Math.max(0, (clientX - bounds.left) / bounds.width));
  return viewBoxX + ratio * viewBox.width;
}

function formatTrendValue(value: number | null | undefined, unit: string) {
  if (value === null || value === undefined) return "待确认";
  if (unit === "%") return `${value.toFixed(1)}%`;
  if (unit === "万元") return `${value.toFixed(1)}万`;
  if (unit === "倍") return `${value.toFixed(2)}倍`;
  return value.toFixed(2);
}

export function MiniTrendChart({ points, unit }: MiniTrendChartProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState<ClampedTooltipPosition | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const drawable = points.flatMap((point, sourceIndex) => point.value === null ? [] : [{ point, sourceIndex }]);
  const missingPeriods = points.filter((point) => point.value === null).map((point) => point.period_key);
  const values = drawable.map(({ point }) => point.value as number);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 360;
  const height = 150;
  const padding = { top: 18, right: 18, bottom: 28, left: 28 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const coordinates = drawable.map(({ point, sourceIndex }) => {
    const x = padding.left + (sourceIndex / Math.max(points.length - 1, 1)) * plotWidth;
    const y = padding.top + (1 - ((point.value as number) - min) / range) * plotHeight;
    return { x, y, point, sourceIndex };
  });
  const segments = coordinates.reduce<Array<typeof coordinates>>((groups, coordinate) => {
    const current = groups[groups.length - 1];
    if (!current || current[current.length - 1].sourceIndex + 1 !== coordinate.sourceIndex) groups.push([coordinate]);
    else current.push(coordinate);
    return groups;
  }, []);
  const drawableSegments = segments.filter((segment) => segment.length >= 2);
  const active = hoverIndex === null ? null : coordinates[hoverIndex];
  const placement = active ? getTrendTooltipPlacement(active.x / width, active.y / height) : null;
  const tooltipKey = active ? getTooltipMeasurementKey(hoverIndex ?? -1, points, unit) : null;
  const clampedTooltip = tooltipPosition?.key === tooltipKey ? tooltipPosition : null;
  const gridLines = [0, 0.5, 1].map((ratio) => padding.top + ratio * plotHeight);
  const anchoredTooltipStyle: CSSProperties | undefined = active
    ? {
        ...(placement?.horizontal === "start"
          ? { left: 0 }
          : placement?.horizontal === "end"
            ? { right: 0 }
            : { left: `${(active.x / width) * 100}%` }),
        top: `${(active.y / height) * 100}%`,
      }
    : undefined;

  useLayoutEffect(() => {
    if (!tooltipKey) {
      if (tooltipPosition) setTooltipPosition(null);
      return;
    }
    if (clampedTooltip) return;
    const shell = shellRef.current;
    const tooltip = tooltipRef.current;
    if (!shell || !tooltip) return;
    const shellBounds = shell.getBoundingClientRect();
    const tooltipBounds = tooltip.getBoundingClientRect();
    setTooltipPosition(getClampedTooltipPosition(tooltipKey, shellBounds, tooltipBounds, getVisibleTooltipBounds()));
  }, [clampedTooltip, tooltipKey, tooltipPosition]);

  useEffect(() => {
    if (!tooltipKey) return;
    const resetTooltipPosition = () => setTooltipPosition(null);
    window.addEventListener("resize", resetTooltipPosition);
    window.addEventListener("scroll", resetTooltipPosition, true);
    window.visualViewport?.addEventListener("resize", resetTooltipPosition);
    window.visualViewport?.addEventListener("scroll", resetTooltipPosition);
    return () => {
      window.removeEventListener("resize", resetTooltipPosition);
      window.removeEventListener("scroll", resetTooltipPosition, true);
      window.visualViewport?.removeEventListener("resize", resetTooltipPosition);
      window.visualViewport?.removeEventListener("scroll", resetTooltipPosition);
    };
  }, [tooltipKey]);

  useEffect(() => {
    if (hoverIndex === null) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && shellRef.current?.contains(event.target)) return;
      setHoverIndex(null);
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [hoverIndex]);

  if (drawable.length < 2) {
    return <div className="empty-chart">数据不足{missingPeriods.length ? `，缺失 ${missingPeriods.length} 期：${missingPeriods.join("、")}` : ""}</div>;
  }

  function activateNearestPoint(event: ReactPointerEvent<SVGRectElement>) {
    event.preventDefault();
    event.stopPropagation();
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    setHoverIndex(getNearestTrendPointIndex(
      getPointerViewBoxX(svg, event.clientX, event.clientY),
      coordinates.map((item) => item.x),
    ));
  }

  return (
    <div
      ref={shellRef}
      className="mini-chart-shell"
      onMouseLeave={() => setHoverIndex(null)}
      onPointerDown={() => setHoverIndex(null)}
    >
      <svg
        className="mini-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label={`可交互趋势折线${missingPeriods.length ? `，缺失 ${missingPeriods.length} 期` : "，无缺失期间"}`}
      >
        <defs>
          <linearGradient id="trendAreaGradient" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {gridLines.map((y) => (
          <line className="mini-chart-grid" x1={padding.left} x2={width - padding.right} y1={y} y2={y} key={y} />
        ))}
        {drawableSegments.map((segment) => {
          const linePoints = segment.map((item) => `${item.x},${item.y}`).join(" ");
          const first = segment[0];
          const last = segment[segment.length - 1];
          const areaPoints = `${first.x},${height - padding.bottom} ${linePoints} ${last.x},${height - padding.bottom}`;
          const key = `${first.point.period_key}-${last.point.period_key}`;
          return (
            <g key={key}>
              <polyline className="mini-chart-area" points={areaPoints} />
              <polyline className="mini-chart-line" points={linePoints} fill="none" />
            </g>
          );
        })}
        {coordinates.map((item, index) => (
          <g key={item.point.period_key}>
            <rect
              className="mini-chart-keyboard-point"
              x={item.x - 1}
              y={item.y - 1}
              width="2"
              height="2"
              pointerEvents="none"
              onFocus={() => setHoverIndex(index)}
              onBlur={() => setHoverIndex(null)}
              tabIndex={0}
              role="button"
              aria-pressed={hoverIndex === index}
              aria-label={`${item.point.period_key} ${formatTrendValue(item.point.value, unit)}`}
            />
            <circle
              className={active?.point.period_key === item.point.period_key ? "active-dot" : ""}
              cx={item.x}
              cy={item.y}
              r={active?.point.period_key === item.point.period_key ? 4.8 : 3.2}
              pointerEvents="none"
            />
          </g>
        ))}
        {active && (
          <>
            <line
              className="mini-chart-crosshair"
              x1={active.x}
              x2={active.x}
              y1={padding.top - 4}
              y2={height - padding.bottom + 4}
              pointerEvents="none"
            />
            <circle className="active-ring" cx={active.x} cy={active.y} r="8" pointerEvents="none" />
          </>
        )}
        <rect
          className="mini-chart-pointer-surface"
          x={padding.left}
          y={padding.top - 8}
          width={plotWidth}
          height={plotHeight + 18}
          onPointerMove={activateNearestPoint}
          onPointerDown={activateNearestPoint}
        />
      </svg>
      {active && (
        <div
          ref={tooltipRef}
          className={`mini-chart-tooltip anchor-${placement?.horizontal} placement-${placement?.vertical}`}
          style={
            clampedTooltip ? getClampedTooltipStyle(clampedTooltip) : anchoredTooltipStyle
          }
        >
          <strong>{active.point.period_key}</strong>
          <span>{formatTrendValue(active.point.value, unit)}</span>
        </div>
      )}
      {missingPeriods.length > 0 && (
        <p className="mini-chart-gap-summary" role="note">
          缺失 {missingPeriods.length} 期：{missingPeriods.join("、")}；折线已在缺口处断开。
        </p>
      )}
    </div>
  );
}
