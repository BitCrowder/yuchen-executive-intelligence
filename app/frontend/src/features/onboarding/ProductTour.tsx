import { CircleHelp, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { MOBILE_PRODUCT_TOUR_STEPS, PRODUCT_TOUR_STEPS, type TourStep, type TourViewKey } from "./tourSteps";
import { markProductTourSeen } from "./tourStorage";

type SpotlightRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

type ProductTourProps = {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: TourViewKey) => void;
  mobile?: boolean;
};

function readTargetRect(target: string): SpotlightRect | null {
  const node = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  if (!node) return null;
  const rect = node.getBoundingClientRect();
  if (rect.width < 2 && rect.height < 2) return null;
  const pad = 8;
  return {
    top: Math.max(8, rect.top - pad),
    left: Math.max(8, rect.left - pad),
    width: Math.min(window.innerWidth - 16, rect.width + pad * 2),
    height: Math.min(window.innerHeight - 16, rect.height + pad * 2),
  };
}

function placeCard(rect: SpotlightRect, cardWidth: number, cardHeight: number) {
  const gap = 14;
  const viewportPad = 12;
  let top = rect.top + rect.height + gap;
  let left = rect.left;

  if (top + cardHeight > window.innerHeight - viewportPad) {
    top = rect.top - cardHeight - gap;
  }
  if (top < viewportPad) {
    top = Math.min(window.innerHeight - cardHeight - viewportPad, Math.max(viewportPad, rect.top));
    left = rect.left + rect.width + gap;
    if (left + cardWidth > window.innerWidth - viewportPad) {
      left = Math.max(viewportPad, rect.left - cardWidth - gap);
    }
  }

  left = Math.min(Math.max(viewportPad, left), window.innerWidth - cardWidth - viewportPad);
  top = Math.min(Math.max(viewportPad, top), window.innerHeight - cardHeight - viewportPad);
  return { top, left };
}

export function ProductTour({ open, onClose, onNavigate, mobile = false }: ProductTourProps) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [targetStatus, setTargetStatus] = useState<"measuring" | "available" | "unavailable">("measuring");
  const [retryToken, setRetryToken] = useState(0);
  const cardRef = useRef<HTMLElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const steps = mobile ? MOBILE_PRODUCT_TOUR_STEPS : PRODUCT_TOUR_STEPS;
  const step: TourStep | undefined = steps[index];

  useEffect(() => {
    if (!open) {
      setIndex(0);
      setRect(null);
      setTargetStatus("measuring");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const inerted = [...document.body.children]
      .filter((node): node is HTMLElement => node instanceof HTMLElement && !node.classList.contains("product-tour"))
      .map((node) => ({
        node,
        inertValue: node.inert,
        inertAttribute: node.getAttribute("inert"),
        ariaHidden: node.getAttribute("aria-hidden"),
      }));
    inerted.forEach(({ node }) => {
      node.inert = true;
      node.setAttribute("inert", "");
      node.setAttribute("aria-hidden", "true");
    });
    const focusTimer = window.setTimeout(() => {
      const first = cardRef.current?.querySelector<HTMLElement>('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])');
      (first ?? cardRef.current)?.focus();
    }, 0);
    return () => {
      window.clearTimeout(focusTimer);
      inerted.forEach(({ node, inertValue, inertAttribute, ariaHidden }) => {
        if (inertAttribute === null) node.removeAttribute("inert");
        else node.setAttribute("inert", inertAttribute);
        node.inert = inertValue;
        if (ariaHidden === null) node.removeAttribute("aria-hidden");
        else node.setAttribute("aria-hidden", ariaHidden);
      });
      const opener = openerRef.current;
      if (opener?.isConnected) opener.focus();
      openerRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !step?.view) return;
    onNavigate(step.view);
  }, [open, step?.id, step?.view, onNavigate]);

  useLayoutEffect(() => {
    if (!open || !step) return;
    let cancelled = false;
    let attempts = 0;
    let observedTarget: HTMLElement | null = null;
    let targetResizeObserver: ResizeObserver | null = null;

    // Do not render the next step with the previous target's geometry during
    // the delayed measure/navigation transition.
    setRect(null);
    setTargetStatus("measuring");

    const measure = () => {
      if (cancelled) return;
      const node = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      if (node && targetResizeObserver && observedTarget !== node) {
        if (observedTarget) targetResizeObserver.unobserve(observedTarget);
        observedTarget = node;
        targetResizeObserver.observe(node);
      }
      node?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
      const next = readTargetRect(step.target);
      if (next) {
        setRect(next);
        setTargetStatus("available");
        return;
      }
      attempts += 1;
      if (attempts < 12) {
        window.setTimeout(measure, 60);
      } else {
        setRect(null);
        setTargetStatus("unavailable");
      }
    };

    if (typeof ResizeObserver === "function") {
      targetResizeObserver = new ResizeObserver(() => measure());
    }
    const timer = window.setTimeout(measure, 80);
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      targetResizeObserver?.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [open, step, retryToken]);

  function finish(markSeen: boolean) {
    if (markSeen) markProductTourSeen();
    onClose();
  }

  function goNext() {
    if (index >= steps.length - 1) {
      finish(true);
      return;
    }
    setIndex((current) => current + 1);
  }

  function goPrev() {
    setIndex((current) => Math.max(0, current - 1));
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish(true);
      if (event.key === "Tab") {
        const controls = [...(cardRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])') ?? [])];
        if (!controls.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && (document.activeElement === first || !cardRef.current?.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      if (event.key === "ArrowRight") {
        if (index >= steps.length - 1) finish(true);
        else setIndex((current) => current + 1);
      }
      if (event.key === "ArrowLeft") setIndex((current) => Math.max(0, current - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, index, steps.length, onClose]);

  if (!open || !step) return null;

  const cardWidth = Math.min(360, window.innerWidth - 24);
  const cardHeight = 210;
  const cardPos = rect
    ? placeCard(rect, cardWidth, cardHeight)
    : { top: Math.max(12, (window.innerHeight - cardHeight) / 2), left: Math.max(12, (window.innerWidth - cardWidth) / 2) };
  const isLast = index === steps.length - 1;

  return createPortal(
    <div className="product-tour" role="dialog" aria-modal="true" aria-labelledby="product-tour-title">
      <div className="product-tour-backdrop" onClick={() => finish(true)} />
      {rect && targetStatus === "available" && (
        <div
          className="product-tour-spotlight"
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
        />
      )}
      <aside
        ref={cardRef}
        className="product-tour-card"
        style={{ top: cardPos.top, left: cardPos.left, width: cardWidth }}
        tabIndex={-1}
      >
        <div className="product-tour-card-head">
          <span>
            <CircleHelp size={15} />
            产品导引 {index + 1}/{steps.length}
          </span>
          <button type="button" className="product-tour-close" onClick={() => finish(true)} aria-label="关闭导引">
            <X size={16} />
          </button>
        </div>
        <h3 id="product-tour-title">{targetStatus === "unavailable" ? "暂时找不到导引目标" : step.title}</h3>
        <p>
          {targetStatus === "unavailable"
            ? "当前页面的目标尚未出现。你可以重试定位、跳过这一步，或安全关闭导引。"
            : targetStatus === "measuring"
              ? "正在定位页面目标…"
              : step.body}
        </p>
        <div className="product-tour-actions">
          <button type="button" className="secondary-button" onClick={() => finish(true)}>
            跳过
          </button>
          <div className="product-tour-nav">
            {targetStatus === "unavailable" && (
              <button type="button" className="secondary-button" aria-label="重试定位导引目标" onClick={() => setRetryToken((current) => current + 1)}>
                重试
              </button>
            )}
            <button type="button" className="secondary-button" onClick={goPrev} disabled={index === 0}>
              上一步
            </button>
            <button type="button" className="primary-button" onClick={goNext}>
              {isLast ? "完成" : "下一步"}
            </button>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
