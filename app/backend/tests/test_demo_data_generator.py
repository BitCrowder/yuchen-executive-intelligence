"""Financial articulation tests for the synthetic demo dataset.

The dataset is committed to the repository, so these tests protect the numbers
that ship: every statement must tie out, and every scripted business scenario
must stay recognisable to the risk rules and the AI prompt context.
"""

from __future__ import annotations

import unittest

from app.services.demo_data.scenario import (
    DEMO_PERIODS,
    INCOME_TAX_RATE,
    MONTH_COUNT,
    build_demo_dataset,
)

CENT = 0.011


class DemoDatasetShapeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.dataset = build_demo_dataset()

    def test_covers_42_consecutive_months(self) -> None:
        self.assertEqual(len(self.dataset), MONTH_COUNT)
        self.assertEqual(len(self.dataset), 42)
        self.assertEqual([item.period_key for item in self.dataset], DEMO_PERIODS)
        self.assertEqual(DEMO_PERIODS[0], "2023-01")
        self.assertEqual(DEMO_PERIODS[-1], "2026-06")

        for previous, current in zip(DEMO_PERIODS, DEMO_PERIODS[1:]):
            previous_year, previous_month = (int(part) for part in previous.split("-"))
            expected_year = previous_year + (1 if previous_month == 12 else 0)
            expected_month = 1 if previous_month == 12 else previous_month + 1
            self.assertEqual(current, f"{expected_year:04d}-{expected_month:02d}")

    def test_generation_is_deterministic(self) -> None:
        again = build_demo_dataset()
        self.assertEqual(
            [(item.period_key, item.income, item.balance) for item in self.dataset],
            [(item.period_key, item.income, item.balance) for item in again],
        )

    def test_every_core_line_item_is_present_and_positive(self) -> None:
        income_lines = (
            "revenue",
            "cost",
            "selling_expense",
            "admin_expense",
            "rd_expense",
            "finance_expense",
            "operating_profit",
            "profit_total",
            "net_profit",
        )
        balance_lines = (
            "cash",
            "accounts_receivable",
            "inventory",
            "current_assets",
            "total_assets",
            "short_term_debt",
            "accounts_payable",
            "current_liabilities",
            "total_liabilities",
            "equity",
        )
        for month in self.dataset:
            for key in income_lines:
                self.assertIn(key, month.income, f"{month.period_key} 缺少利润表科目 {key}")
                self.assertGreater(month.income[key], 0, f"{month.period_key} 的 {key} 应为正数")
                self.assertIn(key, month.income_ytd, f"{month.period_key} 缺少累计科目 {key}")
            for key in balance_lines:
                self.assertIn(key, month.balance, f"{month.period_key} 缺少资产负债表科目 {key}")
                self.assertGreater(month.balance[key], 0, f"{month.period_key} 的 {key} 应为正数")


class IncomeStatementArticulationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.dataset = build_demo_dataset()

    def test_gross_profit_equals_revenue_minus_cost(self) -> None:
        for month in self.dataset:
            self.assertAlmostEqual(
                month.income["gross_profit"],
                month.income["revenue"] - month.income["cost"],
                delta=CENT,
                msg=f"{month.period_key} 毛利勾稽不成立",
            )

    def test_operating_profit_ties_to_gross_profit_and_expenses(self) -> None:
        for month in self.dataset:
            expected = (
                month.income["gross_profit"]
                - month.income["selling_expense"]
                - month.income["admin_expense"]
                - month.income["rd_expense"]
                - month.income["finance_expense"]
                + month.income["other_income"]
            )
            self.assertAlmostEqual(
                month.income["operating_profit"], expected, delta=CENT, msg=f"{month.period_key} 营业利润勾稽不成立"
            )

    def test_profit_total_reflects_operating_result_plus_adjustments(self) -> None:
        for month in self.dataset:
            self.assertAlmostEqual(
                month.income["profit_total"],
                month.income["operating_profit"] + month.income["non_operating_net"],
                delta=CENT,
                msg=f"{month.period_key} 利润总额勾稽不成立",
            )

    def test_profit_total_tracks_revenue(self) -> None:
        """利润总额必须与收入趋势相关，不能是无关序列。"""
        revenue = [month.income["revenue"] for month in self.dataset]
        profit = [month.income["profit_total"] for month in self.dataset]
        mean_revenue = sum(revenue) / len(revenue)
        mean_profit = sum(profit) / len(profit)
        covariance = sum((r - mean_revenue) * (p - mean_profit) for r, p in zip(revenue, profit))
        revenue_spread = sum((r - mean_revenue) ** 2 for r in revenue) ** 0.5
        profit_spread = sum((p - mean_profit) ** 2 for p in profit) ** 0.5
        correlation = covariance / (revenue_spread * profit_spread)
        self.assertGreater(correlation, 0.7, "利润总额应与营业收入正相关")

    def test_net_profit_is_after_tax_and_never_above_profit_total(self) -> None:
        for month in self.dataset:
            self.assertLessEqual(month.income["net_profit"], month.income["profit_total"] + CENT)
            self.assertGreater(month.income["income_tax"], 0, f"{month.period_key} 应体现所得税影响")
            self.assertAlmostEqual(
                month.income["income_tax"],
                month.income["profit_total"] * INCOME_TAX_RATE,
                delta=CENT,
                msg=f"{month.period_key} 所得税计算口径不一致",
            )
            self.assertAlmostEqual(
                month.income["net_profit"],
                month.income["profit_total"] - month.income["income_tax"],
                delta=CENT,
                msg=f"{month.period_key} 净利润勾稽不成立",
            )

    def test_ytd_equals_sum_of_months_in_same_year(self) -> None:
        for key in ("revenue", "cost", "profit_total", "net_profit", "rd_expense"):
            for month in self.dataset:
                same_year = [
                    item.income[key]
                    for item in self.dataset
                    if item.year == month.year and item.month <= month.month
                ]
                self.assertAlmostEqual(
                    month.income_ytd[key],
                    sum(same_year),
                    delta=CENT,
                    msg=f"{month.period_key} 的 {key} 本年累计与月度之和不一致",
                )

    def test_january_ytd_equals_january_month(self) -> None:
        for month in self.dataset:
            if month.month == 1:
                self.assertAlmostEqual(month.income_ytd["revenue"], month.income["revenue"], delta=CENT)


class BalanceSheetArticulationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.dataset = build_demo_dataset()

    def test_assets_equal_liabilities_plus_equity(self) -> None:
        for month in self.dataset:
            self.assertAlmostEqual(
                month.balance["total_assets"],
                month.balance["total_liabilities"] + month.balance["equity"],
                delta=CENT,
                msg=f"{month.period_key} 资产 ≠ 负债 + 权益",
            )

    def test_current_assets_never_exceed_total_assets(self) -> None:
        for month in self.dataset:
            self.assertLessEqual(month.balance["current_assets"], month.balance["total_assets"] + CENT)
            self.assertAlmostEqual(
                month.balance["total_assets"],
                month.balance["current_assets"] + month.balance["non_current_assets"],
                delta=CENT,
            )

    def test_current_liabilities_never_exceed_total_liabilities(self) -> None:
        for month in self.dataset:
            self.assertLessEqual(month.balance["current_liabilities"], month.balance["total_liabilities"] + CENT)
            self.assertAlmostEqual(
                month.balance["total_liabilities"],
                month.balance["current_liabilities"] + month.balance["non_current_liabilities"],
                delta=CENT,
            )

    def test_current_asset_components_tie_to_subtotal(self) -> None:
        for month in self.dataset:
            expected = (
                month.balance["cash"]
                + month.balance["accounts_receivable"]
                + month.balance["inventory"]
                + month.balance["other_current_assets"]
            )
            self.assertAlmostEqual(month.balance["current_assets"], expected, delta=CENT)

    def test_current_liability_components_tie_to_subtotal(self) -> None:
        for month in self.dataset:
            expected = (
                month.balance["short_term_debt"]
                + month.balance["accounts_payable"]
                + month.balance["other_current_liabilities"]
            )
            self.assertAlmostEqual(month.balance["current_liabilities"], expected, delta=CENT)

    def test_equity_rolls_forward_with_net_profit_and_dividends(self) -> None:
        for previous, current in zip(self.dataset, self.dataset[1:]):
            expected = previous.balance["equity"] + current.income["net_profit"] - current.dividend
            self.assertAlmostEqual(
                current.balance["equity"],
                expected,
                delta=CENT,
                msg=f"{current.period_key} 所有者权益结转不成立",
            )

    def test_equity_components_tie_to_subtotal(self) -> None:
        for month in self.dataset:
            self.assertAlmostEqual(
                month.balance["equity"],
                month.balance["paid_in_capital"] + month.balance["retained_earnings"],
                delta=CENT,
            )


class BusinessScenarioSignalTests(unittest.TestCase):
    """演示情景必须能被风险规则和 AI 诊断识别。"""

    @classmethod
    def setUpClass(cls) -> None:
        cls.dataset = build_demo_dataset()
        cls.by_period = {month.period_key: month for month in cls.dataset}

    def _gross_margin(self, period_key: str) -> float:
        month = self.by_period[period_key]
        return month.income["gross_profit"] / month.income["revenue"]

    def _debt_ratio(self, period_key: str) -> float:
        month = self.by_period[period_key]
        return month.balance["total_liabilities"] / month.balance["total_assets"]

    def test_long_run_growth(self) -> None:
        first_year = sum(m.income["revenue"] for m in self.dataset if m.year == 2023)
        second_year = sum(m.income["revenue"] for m in self.dataset if m.year == 2024)
        third_year = sum(m.income["revenue"] for m in self.dataset if m.year == 2025)
        self.assertGreater(second_year, first_year)
        self.assertGreater(third_year, second_year)
        self.assertLess(third_year, first_year * 1.5, "增长应温和，不应出现不合理跳涨")

    def test_spring_festival_seasonality(self) -> None:
        for year in (2023, 2024, 2025, 2026):
            february = self.by_period[f"{year}-02"].income["revenue"]
            march = self.by_period[f"{year}-03"].income["revenue"]
            self.assertLess(february, march * 0.8, f"{year} 年春节月份应明显低于 3 月")

    def test_raw_material_cost_shock_compresses_gross_margin(self) -> None:
        """2023-11 至 2024-05 出现毛利率承压窗口，可被 0.26 风险阈值捕捉。"""
        pressure_window = [key for key in DEMO_PERIODS if "2023-11" <= key <= "2024-05"]
        flagged = [key for key in pressure_window if self._gross_margin(key) < 0.26]
        self.assertGreaterEqual(len(flagged), 4, "承压窗口内应有足够多的月份触发毛利率预警")

        outside = [key for key in DEMO_PERIODS if not ("2023-10" <= key <= "2024-06")]
        for key in outside:
            self.assertGreaterEqual(
                self._gross_margin(key), 0.26, f"{key} 不在承压窗口内，毛利率不应触发预警"
            )

        trough = min(DEMO_PERIODS, key=self._gross_margin)
        self.assertTrue("2024-01" <= trough <= "2024-03", f"毛利率低点应落在 2024 年初，实际为 {trough}")

    def test_working_capital_pressure_then_recovery(self) -> None:
        def wc_months(period_key: str) -> float:
            """应收加库存相当于几个月的营收，用近三个月均值消除春节噪声。"""
            index = DEMO_PERIODS.index(period_key)
            recent = self.dataset[max(0, index - 2) : index + 1]
            run_rate = sum(item.income["revenue"] for item in recent) / len(recent)
            month = self.by_period[period_key]
            return (month.balance["accounts_receivable"] + month.balance["inventory"]) / run_rate

        cash_series = {key: self.by_period[key].balance["cash"] for key in DEMO_PERIODS}
        trough_period = min(cash_series, key=cash_series.get)
        self.assertTrue(
            "2024-09" <= trough_period <= "2025-03",
            f"现金低点应出现在库存与应收高峰期，实际为 {trough_period}",
        )
        self.assertGreater(
            cash_series["2026-06"],
            cash_series[trough_period] * 1.4,
            "后续回款与库存治理应带来明显现金改善",
        )
        self.assertGreater(wc_months("2024-12"), wc_months("2026-06"), "营运资金占用应在治理后下降")

    def test_rd_investment_grows_but_stays_reasonable(self) -> None:
        ratios = [month.income["rd_expense"] / month.income["revenue"] for month in self.dataset]
        self.assertGreater(ratios[-1], ratios[0] * 1.4, "研发投入占比应逐步提高")
        for period_key, ratio in zip(DEMO_PERIODS, ratios):
            self.assertTrue(0.02 <= ratio <= 0.08, f"{period_key} 研发费用率 {ratio:.3f} 超出合理区间")

    def test_debt_ratio_moves_within_an_explainable_band(self) -> None:
        ratios = {key: self._debt_ratio(key) for key in DEMO_PERIODS}
        self.assertGreaterEqual(min(ratios.values()), 0.35)
        self.assertLessEqual(max(ratios.values()), 0.65)
        peak = max(ratios, key=ratios.get)
        self.assertGreater(ratios[peak], 0.55, "应存在可被负债率规则捕捉的高点")
        self.assertTrue("2024-06" <= peak <= "2025-06", f"负债率高点应落在现金压力期，实际为 {peak}")
        self.assertLess(ratios["2026-06"], 0.52, "去杠杆后负债率应回到安全区间")

    def test_never_reports_a_loss_making_month_by_accident(self) -> None:
        """本演示企业设定为持续盈利；亏损应是显式设计而非噪声结果。"""
        for month in self.dataset:
            self.assertGreater(month.income["profit_total"], 0, f"{month.period_key} 不应出现意外亏损")


if __name__ == "__main__":
    unittest.main()
