// @vitest-environment jsdom

import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AiDiagnosisResponse, AiDiagnosisStreamEvent, DashboardOverviewResponse } from "../../api";
import { AiChatWorkspace, type AiChatSessionState } from "../../App";
import { acceptLocalRules } from "../ai/useAiRuntimeConfig";

const streamHarness = vi.hoisted(() => ({ stream: vi.fn() }));
vi.mock("../../api", async () => {
  const actual = await vi.importActual<typeof import("../../api")>("../../api");
  return { ...actual, streamAiDiagnosis: streamHarness.stream };
});

const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

type ViewportMock = {
  height: number;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
};

function overview(period: string | null): DashboardOverviewResponse {
  return {
    latest_period: period,
    latest_metric: null,
    period_metrics: [],
    report_coverage_note: null,
    kpis: [],
    trends: [],
    risk_signals: [],
    management_summary: [],
    data_quality_summary: "待确认",
  };
}

function session(diagnosis?: AiDiagnosisResponse, animatedReply?: string) {
  return {
    activeConversationId: "conversation-1",
    conversations: [
      {
        id: "conversation-1",
        title: "本月经营",
        createdAt: "2026-08-07T00:00:00.000Z",
        updatedAt: "2026-08-07T00:00:00.000Z",
        messages: animatedReply
          ? [{ id: "assistant-stream", role: "assistant" as const, content: animatedReply, animate: true }]
          : diagnosis
            ? [{ id: "assistant-1", role: "assistant" as const, content: diagnosis.conclusion, diagnosis }]
            : [],
        input: "",
        initializedPeriod: "2026-06",
      },
    ],
  };
}

function diagnosis(gaps: string[]): AiDiagnosisResponse {
  return {
    mode: "local_rules",
    provider: "local",
    model: null,
    period_key: "2026-06",
    confidence: 0.8,
    conclusion: "结论",
    evidence: [],
    actions: [],
    gaps,
    raw_text: null,
  };
}

function setTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(textarea, value);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("AiChatWorkspace mobile lifecycle", () => {
  let container: HTMLDivElement;
  let root: Root;
  let viewport: ViewportMock;

  beforeEach(() => {
    vi.useFakeTimers();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    acceptLocalRules();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: vi.fn(),
    });
    viewport = {
      height: 640,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: viewport,
    });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    streamHarness.stream.mockReset();
    streamHarness.stream.mockResolvedValue(undefined);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.documentElement.style.removeProperty("--mobile-visual-height");
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  function render(period: string | null = "2026-06", nextSession = session(), nextOverview = overview(period), onNavigateDataCenter = vi.fn()) {
    act(() => {
      root.render(
        <AiChatWorkspace
          data={null}
          overview={nextOverview}
          variant="mobile"
          session={nextSession}
          onSessionChange={() => undefined}
          onNavigateDataCenter={onNavigateDataCenter}
        />,
      );
    });
  }

  it("restarts the two-second notice for a new period and cleans it on unmount", () => {
    render();
    expect(container.querySelector(".mobile-context-toast")).not.toBeNull();

    act(() => vi.advanceTimersByTime(1999));
    render("2026-07");
    act(() => vi.advanceTimersByTime(1));
    expect(container.querySelector(".mobile-context-toast")).not.toBeNull();

    act(() => vi.advanceTimersByTime(1999));
    expect(container.querySelector(".mobile-context-toast")).toBeNull();

    render("2026-08");
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    act(() => root.unmount());
    expect(vi.getTimerCount()).toBe(0);
  });

  it("updates visual viewport height and removes the same listener on unmount", () => {
    render();
    expect(document.documentElement.style.getPropertyValue("--mobile-visual-height")).toBe("640px");
    expect(viewport.addEventListener).toHaveBeenCalledOnce();
    const listener = viewport.addEventListener.mock.calls[0][1] as EventListener;

    viewport.height = 390;
    act(() => listener(new Event("resize")));
    expect(document.documentElement.style.getPropertyValue("--mobile-visual-height")).toBe("390px");

    act(() => root.unmount());
    expect(viewport.removeEventListener).toHaveBeenCalledWith("resize", listener);
    expect(document.documentElement.style.getPropertyValue("--mobile-visual-height")).toBe("");
  });

  it("keeps exactly one mobile dialog while replacing history with context", () => {
    render();
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开历史问答"]')!.click());
    expect(container.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(container.textContent).toContain("历史问答");

    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!.click());
    expect(container.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(container.textContent).toContain("本轮经营上下文");
    expect(container.querySelector('[aria-label="关闭历史问答"]')).toBeNull();
  });

  it("keeps mobile quick prompts in the message flow and desktop prompts outside it", () => {
    render();
    const prompts = container.querySelector(".quick-prompts");
    expect(prompts?.parentElement).toBe(container.querySelector(".ai-message-list"));
    expect(prompts?.closest(".chat-composer")).toBeNull();

    act(() => root.render(
      <AiChatWorkspace
        data={null}
        overview={overview("2026-06")}
        variant="page"
        session={session()}
        onSessionChange={() => undefined}
      />,
    ));
    const desktopPrompts = container.querySelector(".quick-prompts");
    expect(desktopPrompts?.parentElement).toBe(container.querySelector(".ai-chat-main"));
    expect(desktopPrompts?.closest(".ai-message-list")).toBeNull();
  });

  it("ignores the wrapping placeholder when sizing an empty mobile composer and grows for typed lines", () => {
    vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockImplementation(function mockScrollHeight(this: HTMLTextAreaElement) {
      return this.value ? 118 : 122;
    });
    render();
    const textarea = container.querySelector<HTMLTextAreaElement>(".chat-composer textarea")!;

    expect(textarea.value).toBe("");
    expect(textarea.style.height).toBe("64px");

    const multiline = "第一行经营问题\n第二行继续核对\n第三行给出动作";
    const multilineSession = session();
    multilineSession.conversations[0].input = multiline;
    render("2026-06", multilineSession);
    expect(textarea.value).toBe(multiline);
    expect(textarea.style.height).toBe("118px");
  });

  it("removes low-value capability actions from the composer", () => {
    render();
    expect(container.querySelector(".composer-tools")).toBeNull();
    for (const label of ["1 个 Agent 持续跟进", "会话灵感", "消息总结", "全部知识"]) {
      expect(container.textContent).not.toContain(label);
    }
  });

  it("marks only the open mobile layer trigger as selected", () => {
    render();
    const history = container.querySelector<HTMLButtonElement>('[aria-label="打开历史问答"]')!;
    const context = container.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!;
    expect(history.getAttribute("aria-pressed")).toBe("false");
    expect(context.getAttribute("aria-pressed")).toBe("false");

    act(() => history.click());
    expect(history.getAttribute("aria-pressed")).toBe("true");
    expect(context.getAttribute("aria-pressed")).toBe("false");

    act(() => context.click());
    expect(history.getAttribute("aria-pressed")).toBe("false");
    expect(context.getAttribute("aria-pressed")).toBe("true");
  });

  it("preserves sheet focus when the context notice dismisses", () => {
    render();
    const trigger = container.querySelector<HTMLButtonElement>('[aria-label="打开历史问答"]')!;
    trigger.focus();
    act(() => trigger.click());
    const historyItem = container.querySelector<HTMLButtonElement>(".mobile-ai-history-list button")!;
    historyItem.focus();

    act(() => vi.advanceTimersByTime(2000));
    expect(container.querySelector(".mobile-context-toast")).toBeNull();
    expect(document.activeElement).toBe(historyItem);

    act(() => container.querySelector<HTMLButtonElement>('[aria-label="关闭历史问答"]')!.click());
    expect(document.activeElement).toBe(trigger);
  });

  it("reports gaps as pending before a diagnosis and verified empty only after one", () => {
    const withContext = { ...overview("2026-06"), latest_metric: { revenue: 100 } as DashboardOverviewResponse["latest_metric"] };
    render("2026-06", session(), withContext);
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!.click());
    expect(container.textContent).toContain("尚未生成诊断，数据缺口待确认。");
    expect(container.textContent).not.toContain("暂无关键缺口。");

    render("2026-06", session(diagnosis([])), withContext);
    expect(container.textContent).toContain("本轮诊断未发现关键数据缺口。");
    expect(container.textContent).not.toContain("数据缺口待确认");
  });

  it.each([
    ["history", "打开历史问答", "关闭历史问答"],
    ["context", "打开经营上下文", "关闭本轮经营上下文"],
  ])("closes the %s sheet on popstate and restores its trigger", (_kind, openLabel, closeLabel) => {
    render();
    const trigger = container.querySelector<HTMLButtonElement>(`[aria-label="${openLabel}"]`)!;
    trigger.focus();
    act(() => trigger.click());
    expect(container.querySelector(`[aria-label="${closeLabel}"]`)).not.toBeNull();
    expect(history.state).toMatchObject({ mobileSheet: expect.any(String) });
    act(() => window.dispatchEvent(new PopStateEvent("popstate", { state: {} })));
    expect(container.querySelector(`[aria-label="${closeLabel}"]`)).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("shows one honest recovery action for empty context instead of four pending badges", () => {
    const navigate = vi.fn();
    render("2026-06", session(), overview("2026-06"), navigate);
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!.click());
    expect(container.textContent).toContain("暂无可用经营上下文");
    expect(container.textContent?.match(/待确认/g) ?? []).toHaveLength(0);
    const recovery = [...container.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.includes("前往数据中心"))!;
    act(() => recovery.click());
    expect(navigate).toHaveBeenCalledOnce();
  });

  it("renders only usable partial context metrics and all populated metrics", () => {
    const partial = { ...overview("2026-06"), latest_metric: { revenue: 100 } as DashboardOverviewResponse["latest_metric"] };
    render("2026-06", session(), partial);
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!.click());
    expect(container.textContent).toContain("营收");
    expect(container.textContent).not.toContain("利润待确认");
    expect(container.querySelectorAll(".context-metric-grid > *")).toHaveLength(1);

    const populated = { ...overview("2026-06"), latest_metric: { revenue: 100, profit_total: 20, cash: 80, debt_ratio: .4 } as DashboardOverviewResponse["latest_metric"] };
    render("2026-06", session(), populated);
    expect(container.querySelectorAll(".context-metric-grid > *")).toHaveLength(4);
  });

  it("renders inventory-only context and keeps AI capabilities available", () => {
    const inventoryOnly = { ...overview("2026-06"), latest_metric: { inventory: 320 } as DashboardOverviewResponse["latest_metric"] };
    render("2026-06", session(), inventoryOnly);
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!.click());

    expect(container.textContent).toContain("库存");
    expect(container.textContent).not.toContain("暂无可用经营上下文");
    expect(container.querySelectorAll(".context-metric-grid > *")).toHaveLength(1);
    expect(container.querySelector<HTMLButtonElement>(".quick-prompts button")?.disabled).toBe(false);
  });

  it("treats inventory without a latest period as unavailable across every context surface", () => {
    const missingPeriod = { ...overview(null), latest_metric: { inventory: 320 } as DashboardOverviewResponse["latest_metric"] };
    render(null, session(), missingPeriod);

    expect(container.querySelector(".mobile-context-toast")?.textContent).toContain("暂无可用经营上下文");
    expect(container.querySelector(".mobile-context-toast")?.textContent).not.toContain("已接入本月经营上下文");
    expect(container.querySelector<HTMLButtonElement>(".quick-prompts button")?.disabled).toBe(true);
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!.click());
    expect(container.querySelectorAll(".context-metric-grid > *")).toHaveLength(0);
    expect(container.querySelector(".mobile-ai-sheet")?.textContent).toContain("暂无可用经营上下文");
    expect(container.querySelector(".mobile-ai-sheet")?.textContent).not.toContain("库存");
  });

  it("renders another supported non-core partial metric consistently", () => {
    const receivableOnly = { ...overview("2026-06"), latest_metric: { accounts_receivable: 210 } as DashboardOverviewResponse["latest_metric"] };
    render("2026-06", session(), receivableOnly);
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!.click());

    expect(container.textContent).toContain("应收账款");
    expect(container.textContent).not.toContain("暂无可用经营上下文");
    expect(container.querySelectorAll(".context-metric-grid > *")).toHaveLength(1);
    expect(container.querySelector<HTMLButtonElement>(".quick-prompts button")?.disabled).toBe(false);
  });

  it("shows the same unavailable-context message in the desktop context panel", () => {
    act(() => root.render(
      <AiChatWorkspace
        data={null}
        overview={overview("2026-06")}
        variant="page"
        session={session()}
        onSessionChange={() => undefined}
      />,
    ));

    const contextPanel = container.querySelector<HTMLElement>('[aria-label="本轮对话上下文"]');
    expect(contextPanel?.textContent).toContain("暂无可用经营上下文");
    expect(contextPanel?.querySelectorAll(".context-metric-grid > *")).toHaveLength(0);
  });

  it("follows the actual message scroller until user detaches, then offers an accessible return", () => {
    const scrollTo = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: scrollTo });
    render("2026-06", session(undefined, "这是一段逐字显示的新回复，用来验证用户阅读历史时不会被拉回底部。"));
    const scroller = container.querySelector<HTMLElement>(".ai-message-list")!;
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 300 },
      scrollTop: { configurable: true, writable: true, value: 700 },
    });

    act(() => {
      scroller.dispatchEvent(new Event("wheel"));
      scroller.scrollTop = 250;
      scroller.dispatchEvent(new Event("scroll"));
    });
    scrollTo.mockClear();
    act(() => vi.advanceTimersByTime(42));

    expect(scrollTo).not.toHaveBeenCalled();
    const status = container.querySelector<HTMLElement>('[role="status"].ai-new-response');
    expect(status?.textContent).toContain("有新回复");
    const returnButton = status?.querySelector<HTMLButtonElement>("button");
    expect(returnButton?.textContent).toContain("回到最新");

    act(() => returnButton?.click());
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 1000 }));
    expect(container.querySelector(".ai-new-response")).toBeNull();

    const removeListener = vi.spyOn(scroller, "removeEventListener");
    const removeMainListener = vi.spyOn(scroller.parentElement!, "removeEventListener");
    act(() => root.unmount());
    expect(removeListener).toHaveBeenCalledWith("scroll", expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith("focusin", expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith("pointermove", expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith("pointerup", expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith("touchmove", expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith("touchend", expect.any(Function));
    expect(removeMainListener).toHaveBeenCalledWith("keydown", expect.any(Function));
  });

  it("keeps confirmed direct-manipulation intent across pointer cancellation until scrolling begins", () => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
    render("2026-06", session(undefined, "这是一段逐字显示的新回复，用来验证触控手势被浏览器接管后的滚动意图。"));
    const scroller = container.querySelector<HTMLElement>(".ai-message-list")!;
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 300 },
      scrollTop: { configurable: true, writable: true, value: 700 },
    });

    act(() => {
      const pointerCancel = new Event("pointercancel");
      Object.defineProperty(pointerCancel, "pointerType", { value: "touch" });
      scroller.dispatchEvent(new Event("pointerdown"));
      scroller.dispatchEvent(new Event("pointermove"));
      scroller.dispatchEvent(pointerCancel);
      scroller.scrollTop = 250;
      scroller.dispatchEvent(new Event("scroll"));
    });
    act(() => vi.advanceTimersByTime(42));

    expect(container.querySelector<HTMLElement>('[role="status"].ai-new-response')?.textContent).toContain("有新回复");
  });

  it("uses instant scrolling for return-to-latest when reduced motion is requested", () => {
    const scrollTo = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: scrollTo });
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true }));
    render("2026-06", session(undefined, "这是一段逐字显示的新回复，用来验证减少动态效果。"));
    const scroller = container.querySelector<HTMLElement>(".ai-message-list")!;
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 300 },
      scrollTop: { configurable: true, writable: true, value: 200 },
    });
    act(() => {
      scroller.dispatchEvent(new Event("wheel"));
      scroller.dispatchEvent(new Event("scroll"));
    });
    act(() => vi.advanceTimersByTime(42));

    scrollTo.mockClear();
    act(() => container.querySelector<HTMLButtonElement>('.ai-new-response button')!.click());
    expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: "auto" });
  });

  it("restores follow mode when starting or switching sessions", () => {
    const scrollTo = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: scrollTo });
    const multiSession = session();
    multiSession.conversations.push({
      ...multiSession.conversations[0],
      id: "conversation-2",
      title: "历史会话",
    });
    render("2026-06", multiSession);
    const scroller = container.querySelector<HTMLElement>(".ai-message-list")!;
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 300 },
      scrollTop: { configurable: true, writable: true, value: 200 },
    });
    act(() => {
      scroller.dispatchEvent(new Event("wheel"));
      scroller.dispatchEvent(new Event("scroll"));
    });

    scrollTo.mockClear();
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="新建对话"]')!.click());
    expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: "auto" });

    scrollTo.mockClear();
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开历史问答"]')!.click());
    const secondConversation = container.querySelectorAll<HTMLButtonElement>(".mobile-ai-history-list > button")[1];
    act(() => secondConversation.click());
    expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: "auto" });
  });

  it("does not submit Enter during IME composition and submits after composition ends", async () => {
    const withContext = { ...overview("2026-06"), latest_metric: { revenue: 100 } as DashboardOverviewResponse["latest_metric"] };
    function Harness() {
      const [state, setState] = useState<AiChatSessionState>(session());
      return <AiChatWorkspace data={null} overview={withContext} variant="mobile" session={state} onSessionChange={setState} />;
    }
    act(() => root.render(<Harness />));
    const textarea = container.querySelector<HTMLTextAreaElement>(".chat-composer textarea")!;
    act(() => {
      setTextareaValue(textarea, "检查利润");
    });

    act(() => textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true })));
    expect(streamHarness.stream).not.toHaveBeenCalled();
    expect(container.querySelectorAll(".chat-row.user")).toHaveLength(0);

    await act(async () => textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    expect(streamHarness.stream).toHaveBeenCalledOnce();
  });

  it("blocks every Enter submission before message mutation when context is unavailable", () => {
    function Harness() {
      const [state, setState] = useState<AiChatSessionState>(session());
      return <AiChatWorkspace data={null} overview={overview("2026-06")} variant="mobile" session={state} onSessionChange={setState} />;
    }
    act(() => root.render(<Harness />));
    const textarea = container.querySelector<HTMLTextAreaElement>(".chat-composer textarea")!;
    act(() => {
      setTextareaValue(textarea, "不要把这条问题写进会话");
      textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    });

    expect(streamHarness.stream).not.toHaveBeenCalled();
    expect(container.querySelectorAll(".chat-row.user")).toHaveLength(0);
    expect(container.querySelector('[role="status"]')?.textContent).toContain("暂无可用经营上下文");
    expect(container.querySelector<HTMLButtonElement>(".quick-prompts button")?.disabled).toBe(true);
  });

  it("treats a latest-period shell with no observed metric value as unavailable context", () => {
    const emptyMetricOverview = {
      ...overview("2026-06"),
      latest_metric: { period_key: "2026-06", metric_confidence: 0.4, evidence: {} } as DashboardOverviewResponse["latest_metric"],
    };
    function Harness() {
      const [state, setState] = useState<AiChatSessionState>(session());
      return <AiChatWorkspace data={null} overview={emptyMetricOverview} variant="mobile" session={state} onSessionChange={setState} />;
    }
    act(() => root.render(<Harness />));

    expect(container.querySelector<HTMLButtonElement>(".quick-prompts button")?.disabled).toBe(true);
    expect(container.querySelector('[role="status"]')?.textContent).toContain("暂无可用经营上下文");
  });

  it("aborts and finalizes the exact old conversation before switching and ignores late callbacks", async () => {
    type StreamCall = { onEvent: (event: AiDiagnosisStreamEvent) => void; signal: AbortSignal };
    let call: StreamCall | null = null;
    streamHarness.stream.mockImplementation((_question, _period, _messages, onEvent, signal) => {
      call = { onEvent, signal };
      return new Promise<void>((_resolve, reject) => signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
    });
    const withContext = { ...overview("2026-06"), latest_metric: { revenue: 100 } as DashboardOverviewResponse["latest_metric"] };
    const initial = session();
    initial.conversations.push({ ...initial.conversations[0], id: "conversation-2", title: "另一个会话", messages: [] });

    function Harness() {
      const [state, setState] = useState<AiChatSessionState>(initial);
      return <AiChatWorkspace data={null} overview={withContext} variant="mobile" session={state} onSessionChange={setState} />;
    }
    act(() => root.render(<Harness />));
    await act(async () => container.querySelector<HTMLButtonElement>(".quick-prompts button")!.click());
    expect(call).not.toBeNull();
    act(() => call!.onEvent({ type: "delta", text: "旧回复" }));

    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开历史问答"]')!.click());
    const second = container.querySelectorAll<HTMLButtonElement>(".mobile-ai-history-list > button")[1];
    await act(async () => second.click());

    expect(call!.signal.aborted).toBe(true);
    act(() => call!.onEvent({ type: "delta", text: "迟到内容" }));
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开历史问答"]')!.click());
    const old = container.querySelectorAll<HTMLButtonElement>(".mobile-ai-history-list > button")[0];
    act(() => old.click());
    expect(container.textContent).toContain("旧回复");
    expect(container.textContent).not.toContain("迟到内容");
    expect(container.querySelector(".typing-dots")).toBeNull();
  });

  it("aborts and finalizes the old placeholder before reset creates a conversation", async () => {
    let signal: AbortSignal | null = null;
    streamHarness.stream.mockImplementation((_question, _period, _messages, _onEvent, nextSignal) => {
      signal = nextSignal;
      return new Promise<void>((_resolve, reject) => nextSignal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
    });
    const withContext = { ...overview("2026-06"), latest_metric: { revenue: 100 } as DashboardOverviewResponse["latest_metric"] };
    function Harness() {
      const [state, setState] = useState<AiChatSessionState>(session());
      return <AiChatWorkspace data={null} overview={withContext} variant="page" session={state} onSessionChange={setState} />;
    }
    act(() => root.render(<Harness />));
    await act(async () => container.querySelector<HTMLButtonElement>(".quick-prompts button")!.click());
    await act(async () => container.querySelector<HTMLButtonElement>('button[title="清空对话"]')!.click());
    expect(signal!.aborted).toBe(true);
    expect(container.querySelector(".typing-dots")).toBeNull();
  });
});
