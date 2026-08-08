import {
  ChartNoAxesCombined,
  CircleAlert,
  ClipboardCheck,
  Factory,
  Landmark,
  Percent,
  TrendingUp,
} from "lucide-react";
import type { ActionItem, DashboardOverviewResponse } from "../../api";
import { buildMobileDashboardModel } from "./model";

const KPI_ICONS = {
  revenue: TrendingUp,
  profit_total: ChartNoAxesCombined,
  cash: Landmark,
  debt_ratio: Percent,
} as const;

export type MobileDashboardProps = {
  overview: DashboardOverviewResponse | null;
  fallbackPeriod: string | null;
  actions: readonly ActionItem[] | null;
  onOpenAnalytics: () => void;
  onOpenActionCenter: () => void;
};

export function MobileDashboard({
  overview,
  fallbackPeriod,
  actions,
  onOpenAnalytics,
  onOpenActionCenter,
}: MobileDashboardProps) {
  const model = buildMobileDashboardModel(overview, fallbackPeriod, actions);

  return (
    <div className="mobile-ledger-page mobile-dashboard">
      <div className="mobile-section-label">
        <b>本月经营判断</b>
        <span>{model.period}</span>
      </div>
      <section className="mobile-daily-brief" data-tour="mobile-dashboard-summary">
        <h2>{model.headline}</h2>
        <p>{model.summary}</p>
        {model.risk ? (
          <button className="mobile-production-alert" type="button" onClick={onOpenAnalytics}>
            <Factory size={18} />
            <span>
              <b>{model.risk.title}</b>
              <small>{model.risk.evidence}</small>
            </span>
            <em>查看</em>
          </button>
        ) : null}
      </section>

      <div className="mobile-section-label">
        <b>关键经营数据</b>
        <span>{model.kpisVerified ? "已核验指标" : "指标待刷新"}</span>
      </div>
      <section className="mobile-daily-kpis">
        {model.kpis.map((kpi) => {
          const Icon = KPI_ICONS[kpi.key as keyof typeof KPI_ICONS] ?? ChartNoAxesCombined;
          return (
            <article className={`mobile-daily-kpi ${kpi.status}`} key={kpi.key}>
              <span className="mobile-daily-kpi-label">
                <Icon size={15} />
                {kpi.label}
              </span>
              <strong>{kpi.display_value}</strong>
              <small>{kpi.change_label ?? kpi.helper}</small>
            </article>
          );
        })}
      </section>

      <div className="mobile-section-label">
        <b>首要风险</b>
        <span>
          {model.riskState === "risk"
            ? "只显示一项"
            : model.riskState === "none"
              ? "本期检查结果"
              : "数据待刷新"}
        </span>
      </div>
      <button className="mobile-risk-row" type="button" onClick={onOpenAnalytics}>
        <CircleAlert size={19} />
        <span>
          <b>
            {model.riskState === "risk"
              ? model.risk?.title
              : model.riskState === "none"
                ? "本期未生成风险信号"
                : "经营风险暂无法判断"}
          </b>
          <small>
            {model.riskState === "risk"
              ? model.risk?.detail
              : model.riskState === "none"
                ? "基于当前已核验指标，继续关注经营变化。"
                : "指标数据不可用，请刷新后再判断。"}
          </small>
        </span>
        <i aria-hidden="true">→</i>
      </button>

      <div className="mobile-section-label">
        <b>负责人动作</b>
        <span>
          {model.action.priority ?? (model.action.kind === "empty" ? "无处置项" : "待读取")}
        </span>
      </div>
      <button className="mobile-action-row" type="button" onClick={onOpenActionCenter}>
        <ClipboardCheck size={19} />
        <span>
          <b>{model.action.title}</b>
          <small>{model.action.detail}</small>
          <em>{model.action.meta}</em>
        </span>
        <i aria-hidden="true">→</i>
      </button>
    </div>
  );
}

export function MobileDashboardSkeleton() {
  return (
    <div className="mobile-ledger-page mobile-dashboard mobile-dashboard-skeleton" aria-label="正在读取经营日报" aria-busy="true">
      <div className="mobile-section-label"><b>本月经营判断</b><span>读取中</span></div>
      <section className="mobile-daily-brief mobile-skeleton-block"><i /><i /></section>
      <div className="mobile-section-label"><b>关键经营数据</b><span>读取中</span></div>
      <section className="mobile-daily-kpis">{[0, 1, 2, 3].map((item) => <article className="mobile-daily-kpi mobile-skeleton-block" key={item}><i /><i /></article>)}</section>
      <div className="mobile-section-label"><b>首要风险</b><span>读取中</span></div>
      <div className="mobile-risk-row mobile-skeleton-block"><i /></div>
      <div className="mobile-section-label"><b>负责人动作</b><span>读取中</span></div>
      <div className="mobile-action-row mobile-skeleton-block"><i /></div>
    </div>
  );
}
