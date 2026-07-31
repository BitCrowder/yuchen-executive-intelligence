# Backend

FastAPI 后端负责：

- 扫描月度 Excel 报表目录
- 识别报表年份、月份和期间
- 检查 Excel 文件是否可读取
- 解析利润表 / 资产负债表并产出统一指标层
- 计算风险信号、经营洞察和数据质量提示
- 提供登录、权限、审计、报告导出和 AI 诊断 API

## 启动

```bash
cd app/backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

默认报表目录为项目内的 `demo_reports/`。也可以通过环境变量覆盖：

```bash
REPORTS_DIR="/path/to/reports" uvicorn app.main:app --reload
```

本地开发可以复制 `.env.example` 为 `.env`，后端启动时会自动读取。

## AI 接入（BYOK）

服务端不保存任何模型 API Key。前端在弹窗中收集服务商、模型和 API Key，
随每次请求以 `ai_config` 字段传给后端，后端仅在该请求的生命周期内使用它。

相关接口：

```text
GET  /api/ai/providers          列出服务商预设（Base URL、推荐模型、协议）
POST /api/ai/diagnosis          经营诊断
POST /api/ai/diagnosis/stream   经营诊断（SSE 流式）
```

请求体示例：

```json
{
  "question": "本月现金压力大吗？",
  "ai_config": {
    "provider": "deepseek",
    "model": "deepseek-chat",
    "api_key": "<用户输入的 Key>",
    "base_url": "https://api.deepseek.com/v1",
    "wire_api": "chat_completions",
    "timeout_seconds": 60
  }
}
```

安全约束：

- `api_key` 使用 Pydantic `SecretStr`，日志与异常表示中自动脱敏。
- API Key 不写入 SQLite、审计表、导出文件和访问日志。
- 服务商返回的错误文本在回传前会剥离 Key 片段。
- 发送给外部模型的只有结构化指标、风险信号和数据质量提示，不含原始 Excel。
- 省略 `ai_config` 时接口自动使用本地规则诊断，不需要任何 Key。

## 验证

```bash
python scripts/scan_reports.py
python -m pytest
```
