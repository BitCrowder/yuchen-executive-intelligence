// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DesktopOperationErrors } from "../../App";

describe("desktop operation failures", () => {
  it.each([
    ["扫描失败", "刷新失败"],
    ["后发生的扫描失败", "先发生的刷新失败"],
  ])("shows rescan %s and refresh %s independently", (rescanError, refreshError) => {
    const html = renderToStaticMarkup(<DesktopOperationErrors initialError={null} rescanError={rescanError} refreshError={refreshError} />);
    expect(html).toContain(rescanError);
    expect(html).toContain(refreshError);
    expect(html.match(/role="alert"/g)).toHaveLength(2);
    expect(html).toContain("重新扫描失败");
    expect(html).toContain("指标刷新失败");
  });
});
