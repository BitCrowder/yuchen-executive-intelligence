// @vitest-environment jsdom

import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataCenterTabs, type DataCenterTabKey } from "../../App";

const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

function Harness() {
  const [activeTab, setActiveTab] = useState<DataCenterTabKey>("reports");
  return (
    <DataCenterTabs
      activeTab={activeTab}
      onActiveTabChange={setActiveTab}
      tabBadges={{ reports: 8, lens: 6, metrics: 4 }}
    >
      <span data-testid="active-panel-content">{activeTab}</span>
    </DataCenterTabs>
  );
}

describe("DataCenterTabs keyboard behavior", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => root.render(<Harness />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  function assertActiveTab(expected: DataCenterTabKey) {
    const tabs = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const selected = tabs.find((tab) => tab.getAttribute("aria-selected") === "true");
    const panel = container.querySelector<HTMLElement>('[role="tabpanel"]');

    expect(selected?.id).toBe(`data-center-tab-${expected}`);
    expect(selected?.tabIndex).toBe(0);
    expect(document.activeElement).toBe(selected);
    expect(selected?.getAttribute("aria-controls")).toBe(`data-center-${expected}`);
    expect(tabs.filter((tab) => tab !== selected).every((tab) => tab.tabIndex === -1)).toBe(true);
    expect(tabs.filter((tab) => tab !== selected).every((tab) => !tab.hasAttribute("aria-controls"))).toBe(true);
    expect(container.querySelectorAll('[role="tabpanel"]')).toHaveLength(1);
    expect(panel?.id).toBe(`data-center-${expected}`);
    expect(panel?.getAttribute("aria-labelledby")).toBe(selected?.id);
    expect(panel?.textContent).toBe(expected);
  }

  function press(key: "ArrowLeft" | "ArrowRight" | "Home" | "End") {
    const selected = container.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')!;
    act(() => selected.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key })));
  }

  it("moves selection, focus, and the mounted labelled panel for every supported key", () => {
    container.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')!.focus();
    assertActiveTab("reports");

    press("ArrowRight");
    assertActiveTab("lens");
    press("ArrowRight");
    assertActiveTab("metrics");
    press("ArrowRight");
    assertActiveTab("reports");
    press("ArrowLeft");
    assertActiveTab("metrics");
    press("Home");
    assertActiveTab("reports");
    press("End");
    assertActiveTab("metrics");
  });
});
