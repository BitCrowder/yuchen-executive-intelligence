import React from "react";
import ReactDOM from "react-dom/client";

import { DataCenterTabs } from "../src/App";
import "../src/styles.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <main className="mobile-app-shell">
    <section className="mobile-content">
      <div className="mobile-secondary-page">
        <DataCenterTabs
          activeTab="reports"
          tabBadges={{ reports: 8, lens: 6, metrics: 4 }}
          onActiveTabChange={() => undefined}
        >
          <span>报表状态面板</span>
        </DataCenterTabs>
        <section className="financial-statement-book">
          <button className="statement-expand-button" type="button">
            放大利润表
          </button>
        </section>
      </div>
    </section>
  </main>,
);
