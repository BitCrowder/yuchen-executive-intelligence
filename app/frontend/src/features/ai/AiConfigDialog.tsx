import { AlertTriangle, CheckCircle2, ExternalLink, KeyRound, Loader2, ShieldCheck, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { fetchAiProviders, getAiRuntimeConfigSummary, setAiRuntimeConfig, testAiConnection } from "../../api";
import type { AiProviderPreset, AiRuntimeConfig, AiWireApi } from "../../api";

interface AiConfigDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (model: string) => void;
  /** First-run gate: offer an explicit "keep using local rules" exit instead of a plain close. */
  onUseLocalRules?: () => void;
}

interface TestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

const DEFAULT_TIMEOUT_SECONDS = 60;

export function AiConfigDialog({ open, onClose, onSaved, onUseLocalRules }: AiConfigDialogProps) {
  const [presets, setPresets] = useState<AiProviderPreset[]>([]);
  const [provider, setProvider] = useState("openai");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [wireApi, setWireApi] = useState<AiWireApi>("chat_completions");
  const [timeoutSeconds, setTimeoutSeconds] = useState(DEFAULT_TIMEOUT_SECONDS);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLSelectElement>(null);

  const activePreset = useMemo(
    () => presets.find((preset) => preset.provider === provider) ?? null,
    [presets, provider],
  );
  const savedSummary = open ? getAiRuntimeConfigSummary() : null;

  useEffect(() => {
    if (!open || presets.length) return;
    let cancelled = false;
    fetchAiProviders()
      .then((response) => {
        if (cancelled) return;
        setPresets(response);
        const summary = getAiRuntimeConfigSummary();
        const initial = response.find((preset) => preset.provider === (summary?.provider ?? "openai")) ?? response[0];
        if (!initial) return;
        setProvider(initial.provider);
        setModel(summary?.model ?? initial.recommended_models[0] ?? "");
        setBaseUrl(summary?.base_url ?? "");
        setWireApi(summary?.wire_api ?? initial.wire_api);
        setTimeoutSeconds(summary?.timeout_seconds ?? DEFAULT_TIMEOUT_SECONDS);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(`服务商清单读取失败：${err.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [open, presets.length]);

  useEffect(() => {
    if (!open) return;
    firstFieldRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    document.body.classList.add("statement-modal-open");
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("statement-modal-open");
    };
  }, [open, onClose]);

  function selectProvider(nextProvider: string) {
    const preset = presets.find((item) => item.provider === nextProvider);
    setProvider(nextProvider);
    setTestResult(null);
    setError(null);
    if (!preset) return;
    setWireApi(preset.wire_api);
    setBaseUrl(preset.base_url ? "" : baseUrl);
    if (preset.recommended_models.length) setModel(preset.recommended_models[0]);
    if (!preset.base_url) setShowAdvanced(true);
  }

  function buildConfig(): AiRuntimeConfig | string {
    const trimmedModel = model.trim();
    const trimmedKey = apiKey.trim();
    const trimmedBaseUrl = baseUrl.trim().replace(/\/+$/, "");
    if (!trimmedModel) return "请填写模型名称。";
    if (!trimmedKey) return "请填写 API Key。";
    if (!activePreset?.base_url && !trimmedBaseUrl) return "当前服务商没有默认地址，请填写 API Base URL。";
    if (trimmedBaseUrl && !/^https?:\/\//.test(trimmedBaseUrl)) return "API Base URL 需要以 http:// 或 https:// 开头。";
    if (timeoutSeconds < 5 || timeoutSeconds > 300) return "超时时间需要在 5 到 300 秒之间。";
    return {
      provider,
      model: trimmedModel,
      api_key: trimmedKey,
      base_url: trimmedBaseUrl || null,
      wire_api: wireApi,
      timeout_seconds: timeoutSeconds,
    };
  }

  async function runConnectionTest() {
    const config = buildConfig();
    if (typeof config === "string") {
      setError(config);
      return;
    }
    setError(null);
    setIsTesting(true);
    setTestResult(null);
    try {
      const result = await testAiConnection(config);
      setTestResult({ ok: result.ok, message: result.message, latencyMs: result.latency_ms });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : "连接测试失败。",
        latencyMs: 0,
      });
    } finally {
      setIsTesting(false);
    }
  }

  function save() {
    const config = buildConfig();
    if (typeof config === "string") {
      setError(config);
      return;
    }
    setAiRuntimeConfig(config);
    setApiKey("");
    setTestResult(null);
    onSaved?.(config.model);
    onClose();
  }

  function clearConfig() {
    setAiRuntimeConfig(null);
    setApiKey("");
    setTestResult(null);
    setError(null);
    onSaved?.("本地规则");
    onClose();
  }

  if (!open) return null;

  return (
    <div className="ai-config-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="ai-config-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="AI 模型配置"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="ai-config-head">
          <div>
            <p className="panel-kicker">BYOK · 自带模型密钥</p>
            <h3>配置 AI 分析模型</h3>
          </div>
          <button className="ai-config-close" type="button" onClick={onClose} aria-label="关闭 AI 配置">
            <X size={18} />
          </button>
        </header>

        <p className="ai-config-privacy">
          <ShieldCheck size={15} />
          <span>
            API Key 只保存在当前浏览器页面的内存里，随请求发送给你自己填写的模型服务。系统不会写入数据库、日志、审计记录或
            localStorage，刷新页面即失效。
          </span>
        </p>

        {savedSummary && (
          <p className="ai-config-current">
            当前已配置：<strong>{savedSummary.model}</strong>
            <span>（{savedSummary.provider} · 密钥尾号 {savedSummary.api_key_tail}）</span>
          </p>
        )}

        <div className="ai-config-grid">
          <label className="ai-config-field">
            <span>服务商</span>
            <select ref={firstFieldRef} value={provider} onChange={(event) => selectProvider(event.target.value)}>
              {presets.map((preset) => (
                <option key={preset.provider} value={preset.provider}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>

          <label className="ai-config-field">
            <span>模型名称</span>
            <input
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder={activePreset?.recommended_models[0] ?? "例如 gpt-4o-mini"}
              list="ai-config-model-options"
              autoComplete="off"
            />
            <datalist id="ai-config-model-options">
              {(activePreset?.recommended_models ?? []).map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </label>

          <label className="ai-config-field span-2">
            <span>API Key</span>
            <div className="ai-config-key-row">
              <KeyRound size={15} />
              <input
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={activePreset?.api_key_hint ?? "填写你自己的 API Key"}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            {activePreset?.docs_url && (
              <a className="ai-config-doc-link" href={activePreset.docs_url} target="_blank" rel="noreferrer">
                <ExternalLink size={13} />
                <span>去 {activePreset.label} 控制台获取 Key</span>
              </a>
            )}
          </label>
        </div>

        <button className="ai-config-advanced-toggle" type="button" onClick={() => setShowAdvanced((value) => !value)}>
          {showAdvanced ? "收起高级设置" : "展开高级设置（自建网关、超时、接口协议）"}
        </button>

        {showAdvanced && (
          <div className="ai-config-grid">
            <label className="ai-config-field span-2">
              <span>API Base URL</span>
              <input
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder={activePreset?.base_url || "https://your-gateway.example.com/v1"}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <label className="ai-config-field">
              <span>接口协议</span>
              <select value={wireApi} onChange={(event) => setWireApi(event.target.value as AiWireApi)}>
                <option value="chat_completions">chat/completions</option>
                <option value="responses">responses</option>
              </select>
            </label>
            <label className="ai-config-field">
              <span>超时（秒）</span>
              <input
                type="number"
                min={5}
                max={300}
                value={timeoutSeconds}
                onChange={(event) => setTimeoutSeconds(Number(event.target.value) || DEFAULT_TIMEOUT_SECONDS)}
              />
            </label>
          </div>
        )}

        {error && (
          <p className="ai-config-alert error">
            <AlertTriangle size={15} />
            <span>{error}</span>
          </p>
        )}

        {testResult && (
          <p className={testResult.ok ? "ai-config-alert ok" : "ai-config-alert error"}>
            {testResult.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
            <span>
              {testResult.message}
              {testResult.ok ? `（${testResult.latencyMs} ms）` : ""}
            </span>
          </p>
        )}

        <footer className="ai-config-actions">
          {savedSummary ? (
            <button className="ghost-button danger" type="button" onClick={clearConfig}>
              <Trash2 size={15} />
              <span>清除配置</span>
            </button>
          ) : (
            onUseLocalRules && (
              <button className="ghost-button" type="button" onClick={onUseLocalRules}>
                <span>先用本地规则</span>
              </button>
            )
          )}
          <div className="ai-config-actions-right">
            <button className="secondary-button" type="button" onClick={runConnectionTest} disabled={isTesting}>
              {isTesting ? <Loader2 size={15} className="spin" /> : <ShieldCheck size={15} />}
              <span>{isTesting ? "测试中" : "测试连接"}</span>
            </button>
            <button className="primary-button" type="button" onClick={save}>
              保存并启用
            </button>
          </div>
        </footer>

        <p className="ai-config-footnote">
          不配置也能用：系统会自动使用本地规则诊断，结论同样基于统一指标层的真实数据，只是不具备自由对话能力。
        </p>
      </div>
    </div>
  );
}
