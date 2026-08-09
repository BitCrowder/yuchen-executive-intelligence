// @vitest-environment jsdom

import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MobileBottomSheet } from "./MobileBottomSheet";

const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

function SheetHarness({ renderTick, onClose }: { renderTick: number; onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const close = () => {
    onClose();
    setOpen(false);
  };
  return (
    <>
      <button type="button" data-testid="trigger" onClick={() => setOpen(true)}>打开</button>
      <span>{renderTick}</span>
      <MobileBottomSheet id="test-sheet" open={open} title="测试表单" onClose={close}>
        <button type="button" data-testid="inside">表单操作</button>
      </MobileBottomSheet>
    </>
  );
}

describe("MobileBottomSheet focus lifecycle", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("preserves focus across parent rerenders and restores it once on close", () => {
    const firstClose = vi.fn();
    const latestClose = vi.fn();
    act(() => root.render(<SheetHarness renderTick={0} onClose={firstClose} />));
    const trigger = container.querySelector<HTMLButtonElement>('[data-testid="trigger"]')!;
    trigger.focus();
    const restoreFocus = vi.spyOn(trigger, "focus");

    act(() => trigger.click());
    const inside = container.querySelector<HTMLButtonElement>('[data-testid="inside"]')!;
    inside.focus();

    act(() => root.render(<SheetHarness renderTick={1} onClose={latestClose} />));
    expect(document.activeElement).toBe(inside);
    expect(restoreFocus).not.toHaveBeenCalled();

    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(firstClose).not.toHaveBeenCalled();
    expect(latestClose).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(trigger);
    expect(restoreFocus).toHaveBeenCalledOnce();
  });

  it("applies a stable caller-provided id to the dialog", () => {
    act(() => root.render(<SheetHarness renderTick={0} onClose={() => undefined} />));

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="trigger"]')!.click());

    expect(container.querySelector('[role="dialog"]')?.id).toBe("test-sheet");
  });
});
