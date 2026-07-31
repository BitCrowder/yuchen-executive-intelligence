from __future__ import annotations

import json
import re
from collections.abc import Iterator

from app.schemas.ai import AiConversationMessage, AiDiagnosisResponse, AiEvidenceItem
from app.schemas.metrics import DashboardOverviewResponse, FinancialPeriodMetric
from app.services.ai.providers import build_provider
from app.services.ai.providers.base import AiProviderError, ChatProvider
from app.services.ai.runtime_config import AiRuntimeConfig, redact_secrets

SYSTEM_PROMPT = (
    "你的身份是昱辰精密经营智能驾驶舱的经营分析助手，服务对象是企业老板和管理层。"
    "回答要直白、短句、像经营会现场讲话，但财务口径必须专业。"
    "必须先给结论，再列证据，再给动作；证据只能来自系统提供的结构化指标、风险信号和数据质量。"
    "严禁输出思考过程、分析步骤、字数检查、JSON查看记录或草稿，只输出最终答案。"
    "不要编造未提供的数据，不要写空泛鸡汤，不确定时明确说数据缺口。"
    "如果用户问缺哪些月份、哪些报表没录入，必须优先读取 report_coverage 中的 missing_report_periods 和 partial_report_periods 直接列明月份。"
    "如果用户追问，结合最近对话，但最终判断仍以最新结构化经营上下文为准。"
    "必须只回答当前问题，不要顺带回答上一轮问题，不要把多个答案拼在一起。"
)


class AiDiagnosisService:
    """Builds an operating diagnosis from the unified metric layer.

    Without an ``AiRuntimeConfig`` the service answers from local rules only and
    never leaves the process. With one, it forwards a structured summary — never
    raw Excel content — to the user's own model endpoint.
    """

    def __init__(self, ai_config: AiRuntimeConfig | None = None) -> None:
        self.ai_config = ai_config

    @property
    def model_name(self) -> str | None:
        return self.ai_config.model if self.ai_config else None

    def _provider(self) -> ChatProvider:
        assert self.ai_config is not None
        return build_provider(self.ai_config)

    def _messages_payload(self, prompt: str) -> list[dict[str, str]]:
        return [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ]

    def _failure_note(self, exc: Exception, *, streaming: bool) -> str:
        channel = "流式调用" if streaming else "调用"
        # Redact unconditionally: adapters already scrub their own messages, but
        # this note is the last hop before the key could reach a user response.
        detail = redact_secrets(str(exc) or exc.__class__.__name__, self.ai_config)
        return f"AI {channel}失败，已切换本地规则诊断：{detail}"

    def diagnose(
        self,
        overview: DashboardOverviewResponse,
        question: str | None = None,
        period_key: str | None = None,
        messages: list[AiConversationMessage] | None = None,
    ) -> AiDiagnosisResponse:
        messages = messages or []
        question = question or self._latest_user_question(messages) or "请生成本月经营诊断。"
        metric = self._select_metric(overview, period_key)
        fallback = self._rule_based_diagnosis(overview, metric, question)
        if self._is_missing_month_question(question):
            return fallback
        if not self.ai_config:
            fallback.gaps.append("未配置 AI 服务，当前使用本地规则诊断。")
            return fallback

        prompt = self._build_prompt(overview, metric, question, fallback, messages)
        try:
            raw_text = self._sanitize_ai_text(self._provider().complete(self._messages_payload(prompt)), question)
        except Exception as exc:
            fallback.gaps.append(self._failure_note(exc, streaming=False))
            return fallback

        if not raw_text:
            fallback.gaps.append("AI 未返回有效文本，已切换本地规则诊断。")
            return fallback

        return AiDiagnosisResponse(
            mode="external_model",
            provider=self.ai_config.provider,
            model=self.ai_config.model,
            period_key=metric.period_key if metric else overview.latest_period,
            confidence=fallback.confidence,
            conclusion=self._first_non_empty_line(raw_text) or fallback.conclusion,
            evidence=fallback.evidence,
            actions=fallback.actions,
            gaps=fallback.gaps,
            raw_text=raw_text,
        )

    def stream_diagnose(
        self,
        overview: DashboardOverviewResponse,
        question: str | None = None,
        period_key: str | None = None,
        messages: list[AiConversationMessage] | None = None,
    ) -> Iterator[dict]:
        messages = messages or []
        question = question or self._latest_user_question(messages) or "请生成本月经营诊断。"
        metric = self._select_metric(overview, period_key)
        fallback = self._rule_based_diagnosis(overview, metric, question)

        yield {"type": "status", "stage": "context", "label": "读取经营上下文"}

        if self._is_missing_month_question(question):
            yield from self._stream_local_response(fallback)
            return
        if not self.ai_config:
            fallback.gaps.append("未配置 AI 服务，当前使用本地规则诊断。")
            yield from self._stream_local_response(fallback)
            return

        prompt = self._build_prompt(overview, metric, question, fallback, messages)
        yield {"type": "status", "stage": "model", "label": f"连接 {self.ai_config.model} 流式通道"}
        text_parts: list[str] = []
        try:
            for chunk in self._provider().stream(self._messages_payload(prompt)):
                if not chunk:
                    continue
                text_parts.append(chunk)
        except Exception as exc:
            fallback.gaps.append(self._failure_note(exc, streaming=True))
            yield {"type": "status", "stage": "fallback", "label": "流式通道异常，切换本地规则"}
            yield from self._stream_local_response(fallback)
            return

        raw_text = self._sanitize_ai_text("".join(text_parts).strip(), question)
        if not raw_text:
            fallback.gaps.append("AI 未返回有效文本，已切换本地规则诊断。")
            yield from self._stream_local_response(fallback)
            return

        diagnosis = AiDiagnosisResponse(
            mode="external_model",
            provider=self.ai_config.provider,
            model=self.ai_config.model,
            period_key=metric.period_key if metric else overview.latest_period,
            confidence=fallback.confidence,
            conclusion=self._first_non_empty_line(raw_text) or fallback.conclusion,
            evidence=fallback.evidence,
            actions=fallback.actions,
            gaps=fallback.gaps,
            raw_text=raw_text,
        )
        yield {"type": "final", "diagnosis": diagnosis.model_dump()}

    def _stream_local_response(self, diagnosis: AiDiagnosisResponse) -> Iterator[dict]:
        yield {"type": "status", "stage": "local_rules", "label": "使用本地经营规则生成"}
        # raw_text stays None: it means "the model's own answer", and the client
        # re-renders the same text from the structured fields. Filling it here
        # made the client append the gap line a second time.
        for chunk in self._chunk_text(self._diagnosis_to_text(diagnosis)):
            yield {"type": "delta", "text": chunk}
        yield {"type": "final", "diagnosis": diagnosis.model_dump()}

    @staticmethod
    def _diagnosis_to_text(diagnosis: AiDiagnosisResponse) -> str:
        parts = [diagnosis.raw_text or diagnosis.conclusion]
        if not diagnosis.raw_text and diagnosis.evidence:
            parts.append(f"证据：{'；'.join(f'{item.label} {item.value}' for item in diagnosis.evidence[:3])}")
        if not diagnosis.raw_text and diagnosis.actions:
            parts.extend(f"{index + 1}. {action}" for index, action in enumerate(diagnosis.actions[:3]))
        if diagnosis.gaps:
            parts.append(f"数据缺口：{'；'.join(diagnosis.gaps)}")
        return "\n".join(parts)

    def _sanitize_ai_text(self, raw_text: str, question: str | None) -> str:
        text = raw_text.strip()
        if not text:
            return ""
        text = self._normalize_ai_text(text)
        candidates = self._answer_candidates(text)
        if candidates:
            text = self._pick_answer_candidate(candidates, question)
        text = self._strip_leaked_draft_prefix(text)
        text = self._normalize_ai_text(text)
        if "数据缺口" not in text:
            text = f"{text.rstrip()}\n数据缺口：暂无关键缺口。"
        return text.strip()

    @staticmethod
    def _normalize_ai_text(text: str) -> str:
        normalized = text.replace("\r\n", "\n").replace(";;;;", "\n")
        normalized = re.sub(r"\*\*(结论|证据|动作|数据缺口)[:：]\*\*", r"\1：", normalized)
        normalized = re.sub(r"\*\*([^*]+)\*\*", r"\1", normalized)
        replacements = {
            "debt_ratio": "负债率",
            "current_ratio": "流动比率",
            "cash": "现金",
            "total_liabilities": "总负债",
            "inventory": "库存",
            "warning": "预警",
        }
        for source, target in replacements.items():
            normalized = normalized.replace(source, target)
        normalized = re.sub(r"(结论|证据|动作|数据缺口)[:：]\s+", r"\1：", normalized)
        normalized = re.sub(r"(让我数一下字符|字数检查|控制字数在?\s*220[-–—~至到]\s*360\s*字?|合并精简[^。；\n]*|大致在范围内)[。；：:\s]*", "\n", normalized)
        normalized = re.sub(r"\n{3,}", "\n\n", normalized)
        return normalized.strip()

    @staticmethod
    def _answer_candidates(text: str) -> list[str]:
        starts = [match.start() for match in re.finditer(r"(?m)^结论[:：]", text)]
        if not starts:
            return []
        candidates: list[str] = []
        for index, start in enumerate(starts):
            end = starts[index + 1] if index + 1 < len(starts) else len(text)
            candidate = text[start:end].strip()
            if candidate:
                candidates.append(candidate)
        return candidates

    def _pick_answer_candidate(self, candidates: list[str], question: str | None) -> str:
        question_text = question or ""
        topic_keywords = self._question_topic_keywords(question_text)
        if topic_keywords:
            topic_candidates = [candidate for candidate in candidates if any(keyword in candidate for keyword in topic_keywords)]
            if topic_candidates:
                candidates = topic_candidates
        scored = [(self._answer_relevance_score(candidate, question_text), index, candidate) for index, candidate in enumerate(candidates)]
        scored.sort(key=lambda item: (item[0], item[1]))
        return scored[-1][2]

    @staticmethod
    def _question_topic_keywords(question: str) -> tuple[str, ...]:
        if any(keyword in question for keyword in ("负债", "杠杆", "债")):
            return ("负债", "偿债", "杠杆", "流动比率", "总负债")
        if any(keyword in question for keyword in ("库存", "存货")):
            return ("库存", "存货", "库龄", "呆滞")
        if any(keyword in question for keyword in ("现金", "资金")):
            return ("现金", "资金", "回款")
        return ()

    @staticmethod
    def _answer_relevance_score(candidate: str, question: str) -> int:
        score = 0
        if all(section in candidate for section in ("结论", "证据", "动作")):
            score += 5
        if "数据缺口" in candidate:
            score += 2
        keyword_pairs = [
            (("负债", "杠杆", "债"), ("负债", "debt", "liabilities", "current_ratio", "偿债", "杠杆")),
            (("库存", "存货"), ("库存", "存货", "inventory", "库龄", "呆滞")),
            (("现金", "资金"), ("现金", "cash", "资金", "回笼")),
        ]
        for question_keywords, answer_keywords in keyword_pairs:
            if any(keyword in question for keyword in question_keywords):
                score += sum(1 for keyword in answer_keywords if keyword in candidate)
        leak_penalty = ("让我数一下", "字数检查", "控制字数", "JSON", "latest_metrics", ";;;;")
        score -= sum(4 for keyword in leak_penalty if keyword in candidate)
        return score

    @staticmethod
    def _strip_leaked_draft_prefix(text: str) -> str:
        lines = text.split("\n")
        start_index = 0
        for index, line in enumerate(lines):
            if re.match(r"^\s*(结论|证据|动作|数据缺口)[:：]", line):
                start_index = index
                break
        return "\n".join(lines[start_index:]).strip()

    @staticmethod
    def _chunk_text(text: str) -> Iterator[str]:
        index = 0
        while index < len(text):
            step = 3 if text[index].isspace() else 6
            yield text[index : index + step]
            index += step

    def _build_prompt(
        self,
        overview: DashboardOverviewResponse,
        metric: FinancialPeriodMetric | None,
        question: str | None,
        fallback: AiDiagnosisResponse,
        messages: list[AiConversationMessage],
    ) -> str:
        facts = {
            "period_key": metric.period_key if metric else overview.latest_period,
            "question": question or "请生成本月经营诊断。",
            "recent_conversation": [
                {"role": item.role, "content": item.content[:280]}
                for item in messages[-4:-1]
                if item.role == "user" and item.content.strip()
            ],
            "latest_metrics": self._metric_snapshot(metric),
            "risk_signals": [risk.model_dump() for risk in overview.risk_signals[:5]],
            "management_summary": overview.management_summary,
            "data_quality_summary": overview.data_quality_summary,
            "report_coverage": {
                "coverage_note": overview.report_coverage_note,
                "expected_report_periods": overview.expected_report_periods,
                "available_report_periods": overview.report_periods,
                "missing_report_periods": overview.missing_report_periods,
                "complete_report_periods": overview.complete_report_periods,
                "partial_report_periods": overview.partial_report_periods,
            },
            "required_gaps": fallback.gaps,
            "response_rules": {
                "identity": "昱辰精密经营智能驾驶舱的经营分析助手",
                "tone": "直白老板口吻，专业但不绕弯",
                "max_length": "控制在 220-360 个中文字符，除非用户要求详细报告",
                "must_include": ["结论", "证据", "动作", "数据缺口"],
                "evidence_rule": "每条证据必须带指标名称和数值，不能只写趋势形容词",
                "action_rule": "动作必须可执行，能分配给财务、销售、采购或管理层",
                "uncertainty_rule": "缺失或无法判断时明确标注，不要用确定语气掩盖",
                "missing_month_rule": "当问题涉及缺失月份、未录入月份或报表缺口时，必须直接列出 missing_report_periods；partial_report_periods 只能表述为已录入但不完整，不能混同为未录入。",
                "no_thinking_trace_rule": "禁止输出“用户问、查看 latest_metrics、字数检查、合并精简”等思考过程或草稿，只输出最终答案。",
                "current_question_rule": "只回答 question 字段对应的当前问题。recent_conversation 只用于理解上下文，不能复述或回答历史问题。",
                "style_rule": "像 ChatGPT 一样自然解释，指标名可转成中文，不要堆英文键名；每段短一点，别把多个版本答案拼接。",
            },
        }
        return (
            "你是昱辰精密经营智能驾驶舱的经营分析助手。请基于下面 JSON 做经营诊断。只使用 JSON 中的数据。\n"
            f"当前用户问题是：{question or '请生成本月经营诊断。'}\n"
            "严禁输出思考过程、分析步骤、字数检查、JSON查看记录或草稿，只输出最终答案。\n"
            "只回答当前用户问题，不要回答历史问题，不要输出多个版本，不要用 ;;;; 拼接多个答案。\n"
            "输出格式固定为：\n"
            "结论：一句话，直白说管理层该盯什么。\n"
            "证据：3 条以内，每条必须引用指标名称和数值。\n"
            "动作：3 条以内，每条必须能落到责任人或经营动作。\n"
            "数据缺口：如没有缺口写“暂无关键缺口”。\n"
            "如果用户问报表缺哪些月份，必须列出未录入月份和已录入但不完整月份。\n"
            "禁止输出没有证据的泛泛建议。\n\n"
            f"{json.dumps(facts, ensure_ascii=False, indent=2)}"
        )

    @staticmethod
    def _select_metric(overview: DashboardOverviewResponse, period_key: str | None) -> FinancialPeriodMetric | None:
        if period_key:
            return next((metric for metric in overview.period_metrics if metric.period_key == period_key), overview.latest_metric)
        return overview.latest_metric

    def _rule_based_diagnosis(
        self,
        overview: DashboardOverviewResponse,
        metric: FinancialPeriodMetric | None,
        question: str | None,
    ) -> AiDiagnosisResponse:
        if not metric:
            return AiDiagnosisResponse(
                mode="local_rules",
                provider="local",
                model=self.model_name,
                period_key=overview.latest_period,
                confidence=0,
                conclusion="现在不能判断经营好坏，先把报表和关键指标读完整。",
                gaps=["缺少可用于诊断的最新月度指标。"],
            )

        if self._is_missing_month_question(question):
            return self._missing_month_diagnosis(overview, metric)
        if question and self._is_debt_risk_question(question):
            return self._debt_risk_diagnosis(metric)
        if question and self._is_inventory_cash_question(question):
            return self._inventory_cash_diagnosis(metric)

        evidence = self._build_evidence(metric)
        gaps = [f"缺少关键指标：{', '.join(metric.missing_required_metrics)}"] if metric.missing_required_metrics else []
        actions = [risk.action for risk in overview.risk_signals[:3]]
        if not actions:
            actions = [
                "先复核营收、利润、现金和负债四个核心指标。",
                "把本月异常费用和库存变化拆到科目层面。",
                "下次经营会重点看现金安全线和利润修复动作。",
            ]

        conclusion = self._build_conclusion(metric, overview.risk_signals)
        if question:
            conclusion = f"{conclusion} 针对你的问题：{question}，先看证据强弱，再决定动作，不要凭感觉拍板。"

        return AiDiagnosisResponse(
            mode="local_rules",
            provider="local",
            model=self.model_name,
            period_key=metric.period_key,
            confidence=metric.metric_confidence,
            conclusion=conclusion,
            evidence=evidence,
            actions=actions,
            gaps=gaps,
        )

    @staticmethod
    def _build_conclusion(metric: FinancialPeriodMetric, risks) -> str:
        if risks:
            return f"{metric.period_key} 先别只看收入，当前最该盯住的是{risks[0].title}。"
        if metric.profit_total is not None and metric.profit_total < 0:
            return f"{metric.period_key} 利润为负，收入规模不是重点，先把亏损原因拆清楚。"
        return f"{metric.period_key} 经营数据基本可读，下一步要看利润质量、现金压力和负债安全边界。"

    @staticmethod
    def _is_missing_month_question(question: str | None) -> bool:
        if not question:
            return False
        keywords = ("缺", "没录", "未录", "漏", "哪些月", "哪些月份", "报表")
        return ("月" in question or "报表" in question) and any(keyword in question for keyword in keywords)

    @staticmethod
    def _is_debt_risk_question(question: str) -> bool:
        return ("负债" in question or "杠杆" in question or "债" in question) and any(keyword in question for keyword in ("危险", "风险", "高", "安全吗", "红线"))

    @staticmethod
    def _is_inventory_cash_question(question: str) -> bool:
        return ("库存" in question or "存货" in question) and ("现金" in question or "资金" in question or "压" in question)

    @staticmethod
    def _debt_risk_diagnosis(metric: FinancialPeriodMetric) -> AiDiagnosisResponse:
        debt_ratio = _format_value(metric.debt_ratio, True)
        cash = _format_value(metric.cash)
        liabilities = _format_value(metric.total_liabilities)
        current_ratio = "缺失" if metric.current_ratio is None else f"{metric.current_ratio:.2f}"
        cash_cover = _safe_ratio(metric.cash, metric.total_liabilities)
        cash_cover_text = "缺失" if cash_cover is None else f"{cash_cover * 100:.1f}%"
        return AiDiagnosisResponse(
            mode="local_rules",
            provider="local",
            model=None,
            period_key=metric.period_key,
            confidence=metric.metric_confidence,
            conclusion=f"负债率{debt_ratio}偏高，但还不能简单说已经危险；真正要盯的是未来几个月现金能不能覆盖到期债务。",
            evidence=[
                AiEvidenceItem(label="负债率", value=debt_ratio, source="总负债 / 总资产"),
                AiEvidenceItem(label="现金覆盖", value=f"现金{cash}，总负债{liabilities}，现金/总负债约{cash_cover_text}", source="资产负债表"),
                AiEvidenceItem(label="流动比率", value=current_ratio, source="流动资产 / 流动负债"),
            ],
            actions=[
                "财务：本周排出未来3个月借款、应付和票据到期表，先看哪几周现金最紧。",
                "管理层：暂停没有订单回款支撑的新增负债，先保现金安全垫。",
                "采购和销售：联动压库存，把库存变现作为降杠杆的第一抓手。",
            ],
            gaps=[],
        )

    @staticmethod
    def _inventory_cash_diagnosis(metric: FinancialPeriodMetric) -> AiDiagnosisResponse:
        inventory = _format_value(metric.inventory)
        cash = _format_value(metric.cash)
        inventory_cash_ratio = _safe_ratio(metric.inventory, metric.cash)
        ratio_text = "缺失" if inventory_cash_ratio is None else f"{inventory_cash_ratio:.1f}倍"
        debt_ratio = _format_value(metric.debt_ratio, True)
        return AiDiagnosisResponse(
            mode="local_rules",
            provider="local",
            model=None,
            period_key=metric.period_key,
            confidence=metric.metric_confidence,
            conclusion=f"库存会压现金，是因为钱已经变成货躺在仓库里；现在库存{inventory}，约是现金{cash}的{ratio_text}，必须先分清有订单和呆滞库存。",
            evidence=[
                AiEvidenceItem(label="库存余额", value=inventory, source="资产负债表：存货"),
                AiEvidenceItem(label="现金余额", value=cash, source="资产负债表：货币资金"),
                AiEvidenceItem(label="负债率", value=debt_ratio, source="总负债 / 总资产"),
            ],
            actions=[
                "仓储和采购：两周内拉出库龄表，标出超90天库存，并逐项核对订单。",
                "销售：对没有订单支撑的库存做清货方案，能回款的先变现。",
                "管理层：新增采购必须绑定确认订单，非紧急备货先停。",
            ],
            gaps=[],
        )

    @staticmethod
    def _missing_month_diagnosis(overview: DashboardOverviewResponse, metric: FinancialPeriodMetric) -> AiDiagnosisResponse:
        missing = overview.missing_report_periods
        partial = overview.partial_report_periods
        coverage = overview.report_coverage_note or "系统已按自然月口径比对报表覆盖情况。"
        missing_text = "、".join(missing) if missing else "暂无未录入月份"
        partial_text = "、".join(partial) if partial else "暂无部分可用月份"
        conclusion = (
            f"按系统台账口径，未录入月份是：{missing_text}。"
            f"另外，已录入但不完整的月份是：{partial_text}。"
        )
        return AiDiagnosisResponse(
            mode="local_rules",
            provider="local",
            model=None,
            period_key=metric.period_key,
            confidence=1,
            conclusion=conclusion,
            evidence=[
                AiEvidenceItem(label="覆盖口径", value=coverage, source="报表扫描台账"),
                AiEvidenceItem(label="未录入月份", value=missing_text, source="expected_report_periods - available_report_periods"),
                AiEvidenceItem(label="部分可用月份", value=partial_text, source="已扫描报表完整性检查"),
            ],
            actions=[
                "财务：先补齐未录入月份的 Excel 报表，再点击重新扫描。",
                "财务：对部分可用月份补齐资产负债表或利润表，避免经营判断断层。",
                "管理层：把月度报表录入做成固定关账清单，缺月直接预警。",
            ],
            gaps=[],
        )

    @staticmethod
    def _build_evidence(metric: FinancialPeriodMetric) -> list[AiEvidenceItem]:
        items = [
            ("营收", metric.revenue, "利润表：营业收入"),
            ("利润总额", metric.profit_total, "利润表：利润总额"),
            ("现金余额", metric.cash, "资产负债表：货币资金"),
            ("库存余额", metric.inventory, "资产负债表：存货"),
            ("负债率", metric.debt_ratio, "总负债 / 总资产"),
        ]
        return [
            AiEvidenceItem(label=label, value=_format_value(value, label.endswith("率")), source=source)
            for label, value, source in items
            if value is not None
        ]

    @staticmethod
    def _metric_snapshot(metric: FinancialPeriodMetric | None) -> dict[str, str | float | None]:
        if not metric:
            return {}
        return {
            "period_key": metric.period_key,
            "revenue": metric.revenue,
            "profit_total": metric.profit_total,
            "cash": metric.cash,
            "inventory": metric.inventory,
            "total_assets": metric.total_assets,
            "total_liabilities": metric.total_liabilities,
            "gross_margin": metric.gross_margin,
            "profit_margin": metric.profit_margin,
            "debt_ratio": metric.debt_ratio,
            "current_ratio": metric.current_ratio,
            "roe": metric.roe,
            "metric_confidence": metric.metric_confidence,
            "missing_required_metrics": ", ".join(metric.missing_required_metrics),
        }

    @staticmethod
    def _first_non_empty_line(text: str) -> str | None:
        return next((line.strip(" -") for line in text.splitlines() if line.strip()), None)

    @staticmethod
    def _latest_user_question(messages: list[AiConversationMessage]) -> str | None:
        return next((item.content.strip() for item in reversed(messages) if item.role == "user" and item.content.strip()), None)


def _format_value(value: float | None, percent: bool = False) -> str:
    if value is None:
        return "缺失"
    if percent:
        return f"{value * 100:.2f}%"
    if abs(value) >= 10000:
        return f"{value / 10000:.2f} 万元"
    return f"{value:.2f}"


def _safe_ratio(numerator: float | None, denominator: float | None) -> float | None:
    if numerator is None or denominator in (None, 0):
        return None
    return numerator / denominator
