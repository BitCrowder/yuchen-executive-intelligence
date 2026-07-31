"""Deterministic synthetic financials for the 昱辰精密 demo company.

Everything here is fabricated. The numbers describe a mid-sized precision
components manufacturer and are shaped so that each scripted business scenario
stays visible to the risk rules, the metric layer and the AI prompt context.

The generator is seeded, so the same 42 months come out on every machine and in
CI. The balance sheet closes exactly because cash is derived as the plug:

    现金 = 流动资产合计 - 应收账款 - 存货 - 其他流动资产
    流动资产合计 = 资产总计 - 非流动资产合计
    资产总计 = 负债合计 + 所有者权益合计

Owner's equity rolls forward with net profit and dividends, so the cash path is
the honest consequence of the operating story rather than a hand-drawn curve.
"""

from __future__ import annotations

import random
from collections.abc import Sequence
from dataclasses import dataclass, field

SEED = 20260801
START_YEAR = 2023
START_MONTH = 1
MONTH_COUNT = 42
INCOME_TAX_RATE = 0.15

DEMO_COMPANY_NAME = "昱辰精密制造股份有限公司"
DEMO_DATA_NOTICE = "演示合成数据，不代表任何真实企业"

# 单位：元
OPENING_EQUITY = 42_000_000.0
PAID_IN_CAPITAL = 30_000_000.0
OPENING_NON_CURRENT_ASSETS = 38_000_000.0

# 应收与存货跟随近几个月的经营节奏，而不是单月收入，否则春节会造成不真实的跳变。
WORKING_CAPITAL_SMOOTHING_MONTHS = 3

BASE_MONTHLY_REVENUE = 6_200_000.0
MONTHLY_GROWTH = 1.0085
REVENUE_NOISE = 0.022

# 春节前后季节波动：2 月停工，年末冲量。
SEASONALITY = {
    1: 0.86,
    2: 0.58,
    3: 1.06,
    4: 1.04,
    5: 1.02,
    6: 1.07,
    7: 1.00,
    8: 0.97,
    9: 1.09,
    10: 1.05,
    11: 1.13,
    12: 1.16,
}

# 情景一：2023 年四季度起原材料涨价，2024 年初见底，其后逐步修复。
GROSS_MARGIN_ANCHORS = (
    ("2023-01", 0.302),
    ("2023-08", 0.298),
    ("2023-11", 0.266),
    ("2024-02", 0.234),
    ("2024-05", 0.259),
    ("2024-09", 0.287),
    ("2025-03", 0.299),
    ("2025-12", 0.309),
    ("2026-06", 0.315),
)

SELLING_RATIO_ANCHORS = (("2023-01", 0.068), ("2026-06", 0.063))
ADMIN_RATIO_ANCHORS = (("2023-01", 0.082), ("2024-12", 0.078), ("2026-06", 0.073))

# 情景四：研发投入逐步增加，但始终保持合理比例。
RD_RATIO_ANCHORS = (("2023-01", 0.030), ("2024-06", 0.040), ("2025-06", 0.049), ("2026-06", 0.056))

# 情景二 / 三：应收与库存先积压占用现金，2025 年起通过回款和库存治理释放。
AR_MONTHS_ANCHORS = (
    ("2023-01", 2.80),
    ("2024-03", 3.35),
    ("2024-12", 4.00),
    ("2025-06", 3.30),
    ("2025-12", 2.75),
    ("2026-06", 2.45),
)
INVENTORY_MONTHS_ANCHORS = (
    ("2023-01", 2.80),
    ("2024-03", 3.45),
    ("2024-12", 4.20),
    ("2025-06", 3.35),
    ("2025-12", 2.80),
    # 治理到位后库存天数企稳；此后备货随旺季订单走，仍会小幅占用现金。
    ("2026-03", 2.60),
    ("2026-06", 2.60),
)
PAYABLE_MONTHS_ANCHORS = (("2023-01", 2.20), ("2024-12", 2.55), ("2026-06", 2.40))
OTHER_CURRENT_ASSET_MONTHS = 0.35
OTHER_CURRENT_LIABILITY_MONTHS = 0.45

# 情景五：负债率在安全区间附近发生可解释变化。
SHORT_TERM_DEBT_ANCHORS = (
    ("2023-01", 19_000_000.0),
    ("2023-12", 26_000_000.0),
    ("2024-12", 38_000_000.0),
    ("2025-06", 36_000_000.0),
    ("2025-12", 31_000_000.0),
    ("2026-06", 27_000_000.0),
)
LONG_TERM_DEBT_ANCHORS = (
    ("2023-01", 12_500_000.0),
    ("2024-06", 14_000_000.0),
    ("2025-03", 13_000_000.0),
    ("2026-06", 10_000_000.0),
)
MONTHLY_INTEREST_RATE = 0.00375

# 产能扩张：两轮设备投入。
BASE_MONTHLY_CAPEX = 630_000.0
MONTHLY_DEPRECIATION = 480_000.0
CAPEX_BURSTS = (
    ("2023-10", "2024-02", 900_000.0),
    ("2025-03", "2025-09", 800_000.0),
)

# 政府补助与其他收益，只出现在半年度节点。
OTHER_INCOME_BY_MONTH = {6: 400_000.0, 12: 600_000.0}
NON_OPERATING_NET_BY_MONTH = {3: 80_000.0, 9: 120_000.0}

DIVIDENDS = {
    "2023-12": 3_000_000.0,
    "2024-12": 3_000_000.0,
    "2025-12": 4_000_000.0,
}


def _period_keys() -> list[str]:
    keys: list[str] = []
    year, month = START_YEAR, START_MONTH
    for _ in range(MONTH_COUNT):
        keys.append(f"{year:04d}-{month:02d}")
        month += 1
        if month > 12:
            month = 1
            year += 1
    return keys


DEMO_PERIODS: list[str] = _period_keys()
_INDEX_BY_PERIOD = {key: index for index, key in enumerate(DEMO_PERIODS)}


def _curve(anchors: Sequence[tuple[str, float]]) -> list[float]:
    """Piecewise-linear interpolation between anchor months."""
    points = sorted((_INDEX_BY_PERIOD[key], value) for key, value in anchors)
    values: list[float] = []
    for index in range(MONTH_COUNT):
        if index <= points[0][0]:
            values.append(points[0][1])
            continue
        if index >= points[-1][0]:
            values.append(points[-1][1])
            continue
        for (left_index, left_value), (right_index, right_value) in zip(points, points[1:]):
            if left_index <= index <= right_index:
                weight = (index - left_index) / (right_index - left_index)
                values.append(left_value + (right_value - left_value) * weight)
                break
    return values


def _trailing_average(series: Sequence[float], window: int) -> list[float]:
    """Trailing mean, used so receivables and inventory reflect the recent run rate."""
    averages: list[float] = []
    for index in range(len(series)):
        chunk = series[max(0, index - window + 1) : index + 1]
        averages.append(sum(chunk) / len(chunk))
    return averages


def _capex_curve() -> list[float]:
    values = [BASE_MONTHLY_CAPEX] * MONTH_COUNT
    for start, end, extra in CAPEX_BURSTS:
        for index, key in enumerate(DEMO_PERIODS):
            if start <= key <= end:
                values[index] += extra
    return values


def _round(value: float) -> float:
    return round(value + 0.0, 2)


@dataclass(frozen=True)
class MonthlyFinancials:
    period_key: str
    year: int
    month: int
    income: dict[str, float]
    income_ytd: dict[str, float]
    balance: dict[str, float]
    opening_balance: dict[str, float]
    dividend: float = 0.0
    notes: tuple[str, ...] = field(default=())


def build_demo_dataset() -> list[MonthlyFinancials]:
    """Return 42 months of internally consistent synthetic statements."""
    rng = random.Random(SEED)

    gross_margins = _curve(GROSS_MARGIN_ANCHORS)
    selling_ratios = _curve(SELLING_RATIO_ANCHORS)
    admin_ratios = _curve(ADMIN_RATIO_ANCHORS)
    rd_ratios = _curve(RD_RATIO_ANCHORS)
    ar_months = _curve(AR_MONTHS_ANCHORS)
    inventory_months = _curve(INVENTORY_MONTHS_ANCHORS)
    payable_months = _curve(PAYABLE_MONTHS_ANCHORS)
    short_term_debts = _curve(SHORT_TERM_DEBT_ANCHORS)
    long_term_debts = _curve(LONG_TERM_DEBT_ANCHORS)
    capex = _capex_curve()

    # Draw all noise up front so the sequence never depends on branching below.
    revenue_noise = [rng.uniform(-REVENUE_NOISE, REVENUE_NOISE) for _ in range(MONTH_COUNT)]
    margin_noise = [rng.uniform(-0.004, 0.004) for _ in range(MONTH_COUNT)]
    expense_noise = [rng.uniform(-0.0018, 0.0018) for _ in range(MONTH_COUNT)]

    # Pass 1: the profit and loss statement, which also fixes the revenue and
    # cost run rates that working capital is later scaled from.
    incomes: list[dict[str, float]] = []
    previous_debt_total = SHORT_TERM_DEBT_ANCHORS[0][1] + LONG_TERM_DEBT_ANCHORS[0][1]

    for index, period_key in enumerate(DEMO_PERIODS):
        month = int(period_key[5:7])

        revenue = _round(
            BASE_MONTHLY_REVENUE
            * (MONTHLY_GROWTH**index)
            * SEASONALITY[month]
            * (1 + revenue_noise[index])
        )
        gross_margin = gross_margins[index] + margin_noise[index]
        cost = _round(revenue * (1 - gross_margin))
        gross_profit = _round(revenue - cost)

        selling_expense = _round(revenue * (selling_ratios[index] + expense_noise[index]))
        admin_expense = _round(revenue * (admin_ratios[index] + expense_noise[index]))
        rd_expense = _round(revenue * rd_ratios[index])
        finance_expense = _round(previous_debt_total * MONTHLY_INTEREST_RATE)
        other_income = _round(OTHER_INCOME_BY_MONTH.get(month, 0.0))
        non_operating_net = _round(NON_OPERATING_NET_BY_MONTH.get(month, 0.0))

        operating_profit = _round(
            gross_profit - selling_expense - admin_expense - rd_expense - finance_expense + other_income
        )
        profit_total = _round(operating_profit + non_operating_net)
        income_tax = _round(profit_total * INCOME_TAX_RATE)
        net_profit = _round(profit_total - income_tax)

        incomes.append(
            {
                "revenue": revenue,
                "cost": cost,
                "gross_profit": gross_profit,
                "selling_expense": selling_expense,
                "admin_expense": admin_expense,
                "rd_expense": rd_expense,
                "finance_expense": finance_expense,
                "other_income": other_income,
                "operating_profit": operating_profit,
                "non_operating_net": non_operating_net,
                "profit_total": profit_total,
                "income_tax": income_tax,
                "net_profit": net_profit,
            }
        )
        previous_debt_total = short_term_debts[index] + long_term_debts[index]

    revenue_run_rate = _trailing_average(
        [item["revenue"] for item in incomes], WORKING_CAPITAL_SMOOTHING_MONTHS
    )
    cost_run_rate = _trailing_average([item["cost"] for item in incomes], WORKING_CAPITAL_SMOOTHING_MONTHS)

    # Pass 2: balance sheets rolled forward from equity, with cash as the plug.
    dataset: list[MonthlyFinancials] = []
    equity = OPENING_EQUITY
    non_current_assets = OPENING_NON_CURRENT_ASSETS
    ytd_totals: dict[int, dict[str, float]] = {}
    previous_balance: dict[str, float] = {}

    for index, period_key in enumerate(DEMO_PERIODS):
        year, month = (int(part) for part in period_key.split("-"))
        income = incomes[index]

        running = ytd_totals.setdefault(year, {})
        income_ytd = {}
        for key, value in income.items():
            running[key] = _round(running.get(key, 0.0) + value)
            income_ytd[key] = running[key]

        dividend = DIVIDENDS.get(period_key, 0.0)
        equity = _round(equity + income["net_profit"] - dividend)
        non_current_assets = _round(non_current_assets + capex[index] - MONTHLY_DEPRECIATION)

        accounts_receivable = _round(revenue_run_rate[index] * ar_months[index])
        inventory = _round(cost_run_rate[index] * inventory_months[index])
        other_current_assets = _round(revenue_run_rate[index] * OTHER_CURRENT_ASSET_MONTHS)

        accounts_payable = _round(cost_run_rate[index] * payable_months[index])
        other_current_liabilities = _round(revenue_run_rate[index] * OTHER_CURRENT_LIABILITY_MONTHS)
        short_term_debt = _round(short_term_debts[index])
        non_current_liabilities = _round(long_term_debts[index])

        current_liabilities = _round(short_term_debt + accounts_payable + other_current_liabilities)
        total_liabilities = _round(current_liabilities + non_current_liabilities)
        total_assets = _round(total_liabilities + equity)
        current_assets = _round(total_assets - non_current_assets)
        cash = _round(current_assets - accounts_receivable - inventory - other_current_assets)

        balance = {
            "cash": cash,
            "accounts_receivable": accounts_receivable,
            "inventory": inventory,
            "other_current_assets": other_current_assets,
            "current_assets": current_assets,
            "non_current_assets": non_current_assets,
            "total_assets": total_assets,
            "short_term_debt": short_term_debt,
            "accounts_payable": accounts_payable,
            "other_current_liabilities": other_current_liabilities,
            "current_liabilities": current_liabilities,
            "non_current_liabilities": non_current_liabilities,
            "total_liabilities": total_liabilities,
            "paid_in_capital": PAID_IN_CAPITAL,
            "retained_earnings": _round(equity - PAID_IN_CAPITAL),
            "equity": equity,
        }

        dataset.append(
            MonthlyFinancials(
                period_key=period_key,
                year=year,
                month=month,
                income=income,
                income_ytd=income_ytd,
                balance=balance,
                opening_balance=previous_balance or _opening_balance(balance),
                dividend=dividend,
            )
        )

        previous_balance = balance

    return dataset


def _opening_balance(first_balance: dict[str, float]) -> dict[str, float]:
    """A plausible 年初数 column for the very first month of the series."""
    return {key: _round(value * 0.97) for key, value in first_balance.items()}


def year_opening_balances(dataset: Sequence[MonthlyFinancials]) -> dict[int, dict[str, float]]:
    """年初数 for each year: the previous December close, or the synthetic opening."""
    openings: dict[int, dict[str, float]] = {}
    for index, month in enumerate(dataset):
        if month.year in openings:
            continue
        openings[month.year] = dataset[index - 1].balance if index > 0 else month.opening_balance
    return openings
