# Yuchen Executive Intelligence

<p align="center">
  <strong>Open-source executive cockpit for finance Excel packs.</strong><br/>
  Parse reports → unified metrics with evidence trails → plain-language insights → BYOK AI diagnosis → action loop.
</p>

<p align="center">
  <img src="docs/assets/hero.svg" alt="Yuchen executive intelligence cockpit preview" width="100%" />
</p>

<p align="center">
  <a href="#中文"><img src="https://img.shields.io/badge/中文-完整文档-red" alt="中文" /></a>
  <img src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" alt="license" />
  <img src="https://img.shields.io/badge/python-3.11%2B-3776ab.svg" alt="python" />
  <img src="https://img.shields.io/badge/node-18%2B-5fa04e.svg" alt="node" />
  <a href="https://github.com/BitCrowder/yuchen-executive-intelligence"><img src="https://img.shields.io/github/stars/BitCrowder/yuchen-executive-intelligence?style=social" alt="stars" /></a>
</p>

> **Synthetic demo data**  
> Files under `demo_reports/` (42 months), the company name “昱辰精密”, and all metric values are **program-generated**. They do not represent any real company. The generator is public and reproducible with a fixed seed.

---

## Why star this

Most “AI BI” demos chat about numbers they cannot prove. This project is built the other way around:

1. **Auto-read** monthly P&L / balance-sheet Excel packs  
2. **One metric layer** shared by dashboards, exports, and AI answers  
3. **Evidence trail** from insight → KPI → source cell  
4. **BYOK AI** — your key, in browser memory only, never stored server-side  
5. **Action loop** — risks explained in plain language with next steps  

## Quick start

**Requirements:** Python 3.11+, Node.js 18+

### One-click

- macOS: double-click `一键本地部署.command`  
- Windows: double-click `一键本地部署-Windows.bat`

### Manual

```bash
# backend
cd app/backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```bash
# frontend (new terminal)
cd app/frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173/ — API docs at http://127.0.0.1:8000/docs

**Demo login** (local only, from `.env.example`):

```text
username: demo_owner
password: demo-password-change-me
```

```bash
# use your own report folder
export REPORTS_DIR=/path/to/your/reports
```

```bash
# or Docker
docker compose up -d
```

## Capabilities

| Capability | What it means |
| --- | --- |
| Unified metrics | Charts, AI, and exports never recompute privately |
| Evidence chain | Every claim can be traced to parsed cells |
| Risk alerts | Leverage, cash, inventory pressure in plain language |
| BYOK AI | OpenAI / Volcengine Ark / DeepSeek / OpenAI-compatible gateways |
| Roles & audit | Owner/finance-friendly access patterns |
| Export | Board-ready reports without spreadsheet archaeology |

## BYOK privacy (short version)

- Keys live in **page JS memory only** (not localStorage / cookies / URL)  
- Backend forwards with `SecretStr`, no DB / audit / access-log persistence  
- Provider errors are redacted before returning to the browser  
- Refresh clears the key  

## Docs

- [`docs/01-系统架构.md`](docs/01-系统架构.md) — architecture  
- [`docs/02-数据指标与解析规范.md`](docs/02-数据指标与解析规范.md) — parsing & metric rules  
- [`docs/03-架构决策记录.md`](docs/03-架构决策记录.md) — ADRs  
- [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`SECURITY.md`](SECURITY.md) · [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)

## License

Apache License 2.0

---

## 中文

# 昱辰精密经营智能驾驶舱

把每月一堆 Excel 报表，变成老板一眼能看懂、每个结论都能追回到单元格的经营驾驶舱。

### 它解决什么问题

中小企业的经营数据通常散落在每月的利润表和资产负债表 Excel 里。这个项目做三件事：

1. **自动读**：扫描月度报表文件夹，识别月份、定位利润表和资产负债表、解析科目。  
2. **统一算**：所有页面、AI 回答和导出报告都走同一套指标口径层。  
3. **说人话**：把“负债率 52%”翻译成可执行的经营判断，并给出下一步动作。

### 快速开始 / 演示账号 / BYOK / Docker

与上文英文 Quick start 相同。一键脚本、手动启动、演示账号 `demo_owner`、Docker 与密钥处理规则均适用。

> **部署前必读**  
> `APP_ENV=production` 时默认拒绝示例凭据。只有公开体验部署才可设置 `APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION=true`。普通生产必须换密码并启用 HTTPS——BYOK 下 API Key 经后端转发，明文 HTTP 会暴露密钥。

### 重新生成合成数据

```bash
cd app/backend && source .venv/bin/activate
python ../../scripts/generate_demo_reports.py
python ../../scripts/verify_demo_reports.py
```

### 参与贡献

欢迎提 Issue / PR。安全问题请按 [`SECURITY.md`](SECURITY.md) 披露。

如果这个开源驾驶舱对你有启发，欢迎 ⭐ Star。
