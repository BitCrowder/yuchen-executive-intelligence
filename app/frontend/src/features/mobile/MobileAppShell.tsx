import {
  Bot,
  ArrowLeft,
  ChartNoAxesCombined,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Database,
  Ellipsis,
  Factory,
  LogOut,
  RefreshCw,
  Settings,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { closeMobileLayer, openMobileLayer, type MobileLayer } from "./layerState";
import { isMobileMoreSelected, MOBILE_PRIMARY_NAV, type ViewKey } from "./model";
import { useMobileSheetHistory } from "./useMobileSheetHistory";

const TITLES: Record<ViewKey, string> = {
  dashboard: "经营日报",
  analytics: "经营分析",
  "action-center": "行动中心",
  "ai-diagnosis": "经营问答",
  "data-center": "数据中心",
  settings: "系统管理",
  "table-lens": "报表透视",
  architecture: "系统架构",
};

const NAV_ICONS = {
  dashboard: Factory,
  analytics: ChartNoAxesCombined,
  "action-center": ClipboardCheck,
  "ai-diagnosis": Bot,
} as const;

export type MobileAppShellProps = {
  view: ViewKey;
  period: string | null;
  roleLabel: string;
  userName: string;
  isLoading: boolean;
  isRescanning: boolean;
  isRefreshingSnapshot: boolean;
  rescanError?: string | null;
  refreshSnapshotError?: string | null;
  loadError?: string | null;
  onNavigate: (view: ViewKey) => void;
  onRescan: () => void;
  onRefreshSnapshot: () => void;
  onRetryLoad?: () => void;
  onOpenHelp: () => void;
  onLogout: () => void;
  children: ReactNode;
};

export function MobileAppShell(props: MobileAppShellProps) {
  const [layer, setLayer] = useState<MobileLayer>("none");
  const previousPrimaryView = useRef<ViewKey>("dashboard");
  if (MOBILE_PRIMARY_NAV.some((item) => item.view === props.view)) previousPrimaryView.current = props.view;
  const openMore = () => setLayer((current) => openMobileLayer(current, "more"));
  const dismissMore = useMobileSheetHistory(layer === "more", () => setLayer((current) => closeMobileLayer(current, "more")));
  const closeMore = dismissMore;
  const navigateSecondary = (view: ViewKey) => {
    props.onNavigate(view);
    closeMore();
  };
  const moreSelected = isMobileMoreSelected(props.view, layer === "more");
  const showBack = props.view === "data-center" || props.view === "settings";

  return (
    <main className="mobile-app-shell">
      <header className={`mobile-app-header${showBack ? " secondary" : ""}`}>
        {showBack ? (
          <button className="mobile-back-button" type="button" onClick={() => props.onNavigate(previousPrimaryView.current)} aria-label={`返回${TITLES[previousPrimaryView.current]}`}>
            <ArrowLeft size={18} /><span>返回</span>
          </button>
        ) : <span className="mobile-brand-seal" aria-hidden="true">YR</span>}
        <div className="mobile-header-copy">
          <h1>{TITLES[props.view]}</h1>
          <p>{props.period ?? "经营月份待确认"}</p>
        </div>
        <button
          className={`mobile-more-button${moreSelected ? " active" : ""}`}
          type="button"
          onClick={openMore}
          aria-label="打开更多功能"
          aria-expanded={layer === "more"}
          aria-controls="mobile-more-sheet"
          data-tour="mobile-more"
        >
          <Ellipsis size={22} />
        </button>
      </header>
      {props.loadError && (
        <section className="mobile-load-error" role="alert">
          <strong>经营数据读取失败</strong><span>{props.loadError}</span>
          <button type="button" onClick={props.onRetryLoad}>重新读取</button>
        </section>
      )}
      <section className="mobile-content">{props.children}</section>
      <nav className="mobile-bottom-nav" aria-label="手机主导航">
        {MOBILE_PRIMARY_NAV.map((item) => {
          const Icon = NAV_ICONS[item.view];
          return (
            <button
              type="button"
              key={item.view}
              onClick={() => props.onNavigate(item.view)}
              aria-current={props.view === item.view ? "page" : undefined}
              data-tour={`mobile-nav-${item.view}`}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <MobileBottomSheet id="mobile-more-sheet" open={layer === "more"} title="更多功能" onClose={closeMore}>
        <button
          className={`mobile-more-row${props.view === "data-center" ? " active" : ""}`}
          type="button"
          onClick={() => navigateSecondary("data-center")}
        >
          <Database size={19} />
          <span>
            <b>数据中心</b>
            <small>上传、透视与证据</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <button
          className={`mobile-more-row${props.view === "settings" ? " active" : ""}`}
          type="button"
          onClick={() => navigateSecondary("settings")}
        >
          <Settings size={19} />
          <span>
            <b>系统管理</b>
            <small>目标、权限与健康</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <div className="mobile-more-operation">
          <button className="mobile-more-row" type="button" onClick={props.onRefreshSnapshot} disabled={props.isLoading || props.isRefreshingSnapshot}>
            <RefreshCw size={19} /><span><b>{props.isRefreshingSnapshot ? "正在刷新快照" : "刷新指标快照"}</b><small>更新首页经营指标</small></span>
          </button>
          {props.refreshSnapshotError && <div className="mobile-operation-error" role="alert"><span>{props.refreshSnapshotError}</span><button type="button" aria-label="重试刷新指标快照" onClick={props.onRefreshSnapshot}>重试</button></div>}
        </div>
        <div className="mobile-more-operation">
          <button className="mobile-more-row" type="button" onClick={props.onRescan} disabled={props.isLoading || props.isRescanning}>
            <RefreshCw size={19} /><span><b>{props.isRescanning ? "正在扫描报表" : "重新扫描报表"}</b><small>重新识别公开库报表</small></span>
          </button>
          {props.rescanError && <div className="mobile-operation-error" role="alert"><span>{props.rescanError}</span><button type="button" aria-label="重试重新扫描报表" onClick={props.onRescan}>重试</button></div>}
        </div>
        <button
          className="mobile-more-row"
          type="button"
          onClick={() => {
            closeMore();
            props.onOpenHelp();
          }}
        >
          <CircleHelp size={19} />
          <span>
            <b>帮助</b>
            <small>打开产品导引</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <div className="mobile-more-account">
          <span>
            <b>{props.roleLabel}</b>
            <small>{props.userName}</small>
          </span>
        </div>
        <button className="mobile-more-row" type="button" onClick={props.onLogout}>
          <LogOut size={19} />
          <span>
            <b>退出登录</b>
            <small>结束当前会话</small>
          </span>
        </button>
      </MobileBottomSheet>
    </main>
  );
}
