import json
import tempfile
import unittest
import urllib.error
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.api import routes
from app.core.config import settings
from app.main import app
from app.services.ai import diagnosis as diagnosis_module
from app.services.ai.diagnosis import AiDiagnosisService
from app.services.ai.providers.base import AiProviderError, ChatProvider
from app.services.ai.providers.openai_compatible import OpenAiCompatibleProvider
from app.services.ai.runtime_config import PROVIDER_PRESETS, AiRuntimeConfig, redact_secrets
from app.services.metrics.extractor import FinancialMetricExtractor

DEMO_REPORTS_DIR = Path(__file__).resolve().parents[3] / "demo_reports"
SECRET = "sk-demo-super-secret-key-value"


def build_config(**overrides) -> AiRuntimeConfig:
    payload = {
        "provider": "deepseek",
        "model": "deepseek-chat",
        "api_key": SECRET,
        "base_url": "https://api.deepseek.com/v1",
    }
    payload.update(overrides)
    return AiRuntimeConfig(**payload)


class StubProvider(ChatProvider):
    def __init__(self, config, *, answer: str | None = None, error: Exception | None = None) -> None:
        super().__init__(config)
        self.answer = answer
        self.error = error

    def complete(self, messages):
        self.captured_messages = messages
        if self.error:
            raise self.error
        return self.answer

    def stream(self, messages):
        self.captured_messages = messages
        if self.error:
            raise self.error
        yield self.answer


class LocalRuleDiagnosisTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.overview = FinancialMetricExtractor(DEMO_REPORTS_DIR).build_overview()

    def test_without_configuration_falls_back_to_local_rules(self) -> None:
        diagnosis = AiDiagnosisService().diagnose(self.overview, "本月先处理哪个风险？")

        self.assertEqual(diagnosis.mode, "local_rules")
        self.assertEqual(diagnosis.provider, "local")
        self.assertEqual(diagnosis.period_key, "2026-06")
        self.assertGreater(diagnosis.confidence, 0.9)
        self.assertTrue(diagnosis.conclusion)
        self.assertTrue(diagnosis.evidence)
        self.assertTrue(diagnosis.actions)
        self.assertTrue(any("未配置 AI 服务" in gap for gap in diagnosis.gaps))

    def test_missing_month_question_reads_the_report_ledger(self) -> None:
        diagnosis = AiDiagnosisService().diagnose(
            self.overview, "23年到现在还有哪些月份的报表我还没录入？"
        )

        self.assertEqual(diagnosis.mode, "local_rules")
        self.assertIn("暂无未录入月份", diagnosis.conclusion)
        self.assertTrue(any(item.label == "未录入月份" for item in diagnosis.evidence))

    def test_missing_month_question_skips_the_external_model(self) -> None:
        """报表台账类问题由本地台账直接回答，不应消耗用户的 API 额度。"""
        config = build_config()
        with patch.object(diagnosis_module, "build_provider") as build:
            diagnosis = AiDiagnosisService(config).diagnose(self.overview, "还有哪些月份报表没录入？")
        build.assert_not_called()
        self.assertEqual(diagnosis.mode, "local_rules")

    def test_report_request_returns_management_actions(self) -> None:
        diagnosis = AiDiagnosisService().diagnose(self.overview, "生成经营会报告")

        self.assertEqual(diagnosis.mode, "local_rules")
        self.assertTrue(diagnosis.evidence)
        self.assertTrue(diagnosis.actions)

    def test_local_streaming_emits_status_and_final_events(self) -> None:
        events = list(AiDiagnosisService().stream_diagnose(self.overview, "现金安全吗？"))

        self.assertEqual(events[0]["type"], "status")
        self.assertEqual(events[-1]["type"], "final")
        self.assertEqual(events[-1]["diagnosis"]["mode"], "local_rules")

    def test_local_streaming_leaves_raw_text_empty_so_gaps_render_once(self) -> None:
        """raw_text means "the model said this". Filling it locally duplicated the gap line."""
        events = list(AiDiagnosisService().stream_diagnose(self.overview, "现金安全吗？"))
        diagnosis = events[-1]["diagnosis"]

        self.assertIsNone(diagnosis["raw_text"])
        streamed = "".join(event["text"] for event in events if event["type"] == "delta")
        self.assertEqual(streamed.count("数据缺口"), 1)


class ByokRuntimeConfigTest(unittest.TestCase):
    def test_api_key_is_hidden_in_every_log_representation(self) -> None:
        config = build_config()

        self.assertNotIn(SECRET, repr(config))
        self.assertNotIn(SECRET, str(config))
        self.assertNotIn(SECRET, json.dumps(config.model_dump(mode="json")))
        self.assertNotIn(SECRET, json.dumps(config.redacted()))
        self.assertNotIn("api_key", config.redacted())
        self.assertEqual(config.secret(), SECRET)

    def test_presets_supply_base_url_and_wire_api(self) -> None:
        providers = {preset.provider for preset in PROVIDER_PRESETS}
        self.assertEqual(providers, {"openai", "volcengine_ark", "deepseek", "openai_compatible"})

        for preset in PROVIDER_PRESETS:
            if preset.provider == "openai_compatible":
                continue
            config = AiRuntimeConfig(provider=preset.provider, model="m", api_key=SECRET)
            self.assertEqual(config.resolved_base_url(), preset.base_url)
            self.assertTrue(config.resolved_base_url().startswith("https://"))

    def test_custom_endpoint_requires_an_explicit_base_url(self) -> None:
        config = AiRuntimeConfig(provider="openai_compatible", model="m", api_key=SECRET)
        with self.assertRaises(ValueError):
            config.resolved_base_url()

        configured = AiRuntimeConfig(
            provider="openai_compatible", model="m", api_key=SECRET, base_url="https://gateway.internal/v1/"
        )
        self.assertEqual(configured.resolved_base_url(), "https://gateway.internal/v1")

    def test_invalid_configuration_is_rejected(self) -> None:
        for overrides in (
            {"model": "   "},
            {"api_key": "  "},
            {"base_url": "gateway.internal/v1"},
            {"timeout_seconds": 2},
            {"timeout_seconds": 9999},
        ):
            with self.subTest(overrides=overrides), self.assertRaises(Exception):
                build_config(**overrides)

    def test_redact_secrets_strips_the_key_from_provider_text(self) -> None:
        config = build_config()
        leaked = f"invalid api key: {SECRET} rejected"
        cleaned = redact_secrets(leaked, config)
        self.assertNotIn(SECRET, cleaned)
        self.assertIn("***", cleaned)


class ProviderAdapterTest(unittest.TestCase):
    def test_chat_completions_request_shape(self) -> None:
        provider = OpenAiCompatibleProvider(build_config())
        request = provider._build_request("/chat/completions", {"model": "deepseek-chat"}, stream=False)

        self.assertEqual(request.full_url, "https://api.deepseek.com/v1/chat/completions")
        self.assertEqual(request.get_header("Authorization"), f"Bearer {SECRET}")
        self.assertEqual(request.get_header("Content-type"), "application/json")

    def test_responses_wire_api_uses_the_input_field(self) -> None:
        provider = OpenAiCompatibleProvider(build_config(wire_api="responses"))
        payload = provider._responses_payload([{"role": "user", "content": "hi"}], stream=True)

        self.assertIn("input", payload)
        self.assertNotIn("messages", payload)
        self.assertTrue(payload["stream"])

    def test_volcengine_and_openai_presets_build_valid_urls(self) -> None:
        for provider_name, expected in (
            ("openai", "https://api.openai.com/v1/chat/completions"),
            ("volcengine_ark", "https://ark.cn-beijing.volces.com/api/v3/chat/completions"),
        ):
            with self.subTest(provider=provider_name):
                provider = OpenAiCompatibleProvider(
                    AiRuntimeConfig(provider=provider_name, model="m", api_key=SECRET)
                )
                request = provider._build_request("/chat/completions", {}, stream=False)
                self.assertEqual(request.full_url, expected)

    def test_http_errors_map_to_actionable_messages_without_the_key(self) -> None:
        provider = OpenAiCompatibleProvider(build_config())
        cases = {
            401: "API Key 无效",
            404: "接口地址或模型不存在",
            429: "额度不足",
        }
        for status, expected_fragment in cases.items():
            with self.subTest(status=status):
                body = BytesIO(f"provider said {SECRET} is bad".encode())
                error = urllib.error.HTTPError("https://api.deepseek.com/v1", status, "err", {}, body)
                mapped = provider._http_error(error)
                self.assertIsInstance(mapped, AiProviderError)
                self.assertIn(expected_fragment, str(mapped))
                self.assertNotIn(SECRET, str(mapped))

    def test_network_errors_suggest_a_next_step_without_the_key(self) -> None:
        provider = OpenAiCompatibleProvider(build_config())
        mapped = provider._network_error(urllib.error.URLError(f"timed out using {SECRET}"))

        self.assertIn("超时", str(mapped))
        self.assertNotIn(SECRET, str(mapped))
        self.assertTrue(mapped.retryable)

    def test_stream_delta_parsing_covers_both_wire_formats(self) -> None:
        extract = OpenAiCompatibleProvider._extract_stream_delta

        chat_chunk = json.dumps({"choices": [{"delta": {"content": "现金"}}]})
        responses_chunk = json.dumps({"type": "response.output_text.delta", "delta": "充足"})

        self.assertEqual(extract(chat_chunk), "现金")
        self.assertEqual(extract(responses_chunk), "充足")
        self.assertEqual(extract("not json"), "")


class ByokDiagnosisTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.overview = FinancialMetricExtractor(DEMO_REPORTS_DIR).build_overview()

    def test_configured_model_answer_is_used(self) -> None:
        answer = "结论：现金还够用。\n证据：现金余额 1700 万。\n动作：盯住三季度备货。"
        stub = None

        def build(config):
            nonlocal stub
            stub = StubProvider(config, answer=answer)
            return stub

        config = build_config()
        with patch.object(diagnosis_module, "build_provider", side_effect=build):
            diagnosis = AiDiagnosisService(config).diagnose(self.overview, "现在现金安全吗？")

        self.assertEqual(diagnosis.mode, "external_model")
        self.assertEqual(diagnosis.provider, "deepseek")
        self.assertEqual(diagnosis.model, "deepseek-chat")
        self.assertIn("现金还够用", diagnosis.raw_text)
        self.assertEqual(diagnosis.period_key, "2026-06")

    def test_only_structured_context_is_sent_to_the_model(self) -> None:
        stub = None

        def build(config):
            nonlocal stub
            stub = StubProvider(config, answer="结论：稳。")
            return stub

        with patch.object(diagnosis_module, "build_provider", side_effect=build):
            AiDiagnosisService(build_config()).diagnose(self.overview, "本月经营如何？")

        prompt = "".join(message["content"] for message in stub.captured_messages)
        self.assertIn("latest_metrics", prompt)
        self.assertIn("risk_signals", prompt)
        self.assertNotIn(".xlsx", prompt)
        self.assertNotIn(SECRET, prompt)

    def test_provider_failure_falls_back_to_local_rules_without_leaking_the_key(self) -> None:
        error = AiProviderError(f"HTTP 401 rejected token {SECRET}")
        with patch.object(
            diagnosis_module, "build_provider", side_effect=lambda config: StubProvider(config, error=error)
        ):
            diagnosis = AiDiagnosisService(build_config()).diagnose(self.overview, "本月经营如何？")

        self.assertEqual(diagnosis.mode, "local_rules")
        serialised = json.dumps(diagnosis.model_dump(), ensure_ascii=False)
        self.assertNotIn(SECRET, serialised)
        self.assertTrue(any("已切换本地规则诊断" in gap for gap in diagnosis.gaps))

    def test_unexpected_exception_text_is_redacted_before_reaching_the_user(self) -> None:
        error = RuntimeError(f"boom {SECRET}")
        with patch.object(
            diagnosis_module, "build_provider", side_effect=lambda config: StubProvider(config, error=error)
        ):
            diagnosis = AiDiagnosisService(build_config()).diagnose(self.overview, "本月经营如何？")

        self.assertNotIn(SECRET, json.dumps(diagnosis.model_dump(), ensure_ascii=False))

    def test_empty_model_answer_falls_back_to_local_rules(self) -> None:
        with patch.object(
            diagnosis_module, "build_provider", side_effect=lambda config: StubProvider(config, answer="  ")
        ):
            diagnosis = AiDiagnosisService(build_config()).diagnose(self.overview, "本月经营如何？")

        self.assertEqual(diagnosis.mode, "local_rules")
        self.assertTrue(any("未返回有效文本" in gap for gap in diagnosis.gaps))

    def test_streaming_uses_the_configured_model_and_reports_the_model_name(self) -> None:
        answer = "结论：库存要盯。\n证据：库存 1622 万。\n动作：核对订单支撑。"
        with patch.object(
            diagnosis_module, "build_provider", side_effect=lambda config: StubProvider(config, answer=answer)
        ):
            events = list(AiDiagnosisService(build_config()).stream_diagnose(self.overview, "库存怎么样？"))

        labels = [event.get("label", "") for event in events if event["type"] == "status"]
        self.assertTrue(any("deepseek-chat" in label for label in labels))
        self.assertEqual(events[-1]["diagnosis"]["mode"], "external_model")

    def test_streaming_failure_falls_back_without_leaking_the_key(self) -> None:
        error = AiProviderError(f"stream broke {SECRET}")
        with patch.object(
            diagnosis_module, "build_provider", side_effect=lambda config: StubProvider(config, error=error)
        ):
            events = list(AiDiagnosisService(build_config()).stream_diagnose(self.overview, "库存怎么样？"))

        serialised = json.dumps(events, ensure_ascii=False)
        self.assertNotIn(SECRET, serialised)
        self.assertEqual(events[-1]["diagnosis"]["mode"], "local_rules")


class ConnectionTestEndpointTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.original_db_path = settings.db_path
        settings.db_path = Path(self.tmpdir.name) / "connection-test.db"
        self.client = TestClient(app)
        login = self.client.post(
            "/api/auth/login",
            json={"username": settings.login_username, "password": settings.login_password},
        )
        self.headers = {"Authorization": f"Bearer {login.json()['token']}"}

    def tearDown(self) -> None:
        settings.db_path = self.original_db_path
        self.tmpdir.cleanup()

    def _post(self, **overrides):
        payload = {
            "provider": "deepseek",
            "model": "deepseek-chat",
            "api_key": SECRET,
            "base_url": "https://api.deepseek.com/v1",
        }
        payload.update(overrides)
        return self.client.post("/api/ai/connection-test", headers=self.headers, json={"ai_config": payload})

    def test_successful_test_reports_latency_and_leaves_no_audit_trail(self) -> None:
        with patch.object(
            routes, "build_provider", side_effect=lambda config: StubProvider(config, answer="可用")
        ):
            response = self._post()

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["ok"])
        self.assertEqual(body["model"], "deepseek-chat")
        self.assertGreaterEqual(body["latency_ms"], 0)
        self.assertNotIn(SECRET, response.text)

        runs = self.client.get("/api/ai/runs", headers=self.headers)
        self.assertEqual(runs.json(), [])

    def test_failed_test_returns_a_redacted_reason_instead_of_an_error_status(self) -> None:
        error = AiProviderError(f"HTTP 401 rejected {SECRET}")
        with patch.object(
            routes, "build_provider", side_effect=lambda config: StubProvider(config, error=error)
        ):
            response = self._post()

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertFalse(body["ok"])
        self.assertIn("***", body["message"])
        self.assertNotIn(SECRET, response.text)

    def test_unexpected_provider_exception_is_also_redacted(self) -> None:
        with patch.object(
            routes, "build_provider", side_effect=lambda config: StubProvider(config, error=RuntimeError(SECRET))
        ):
            response = self._post()

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["ok"])
        self.assertNotIn(SECRET, response.text)

    def test_blank_model_is_rejected_before_any_network_call(self) -> None:
        with patch.object(routes, "build_provider") as build:
            response = self._post(model="   ")

        build.assert_not_called()
        self.assertEqual(response.status_code, 422)
        self.assertNotIn(SECRET, response.text)


if __name__ == "__main__":
    unittest.main()
