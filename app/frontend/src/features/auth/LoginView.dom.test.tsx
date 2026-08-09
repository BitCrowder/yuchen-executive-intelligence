// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginView } from "../../App";

const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

describe("public demo LoginView", () => {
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
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("prefills the approved credentials and submits them from the existing button", async () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);

    act(() => root.render(
      <LoginView
        onLogin={onLogin}
        demoLogin={{ enabled: true, username: "demo_owner", password: "demo-password-change-me" }}
      />,
    ));

    const inputs = container.querySelectorAll<HTMLInputElement>("input");
    expect(inputs[0].value).toBe("demo_owner");
    expect(inputs[1].value).toBe("demo-password-change-me");
    expect(inputs[1].type).toBe("password");
    expect(container.textContent).toContain("公开演示账号已预填");

    await act(async () => {
      container.querySelector<HTMLFormElement>("form")!.dispatchEvent(
        new SubmitEvent("submit", { bubbles: true, cancelable: true }),
      );
      await Promise.resolve();
    });
    expect(onLogin).toHaveBeenCalledWith({ username: "demo_owner", password: "demo-password-change-me" });
  });
});
