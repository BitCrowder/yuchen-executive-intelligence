# 昱辰精密经营智能驾驶舱

把每月一堆 Excel 报表，变成老板一眼能看懂、每个结论都能追回到单元格的经营驾驶舱。

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
![Python](https://img.shields.io/badge/python-3.11%2B-3776ab.svg)
![Node](https://img.shields.io/badge/node-18%2B-5fa04e.svg)

> **演示数据声明**
> 仓库内 `demo_reports/` 下的 42 个月报表、企业名称「昱辰精密」以及全部指标数值均为**程序生成的合成数据**，不对应任何真实企业、真实经营情况或真实财务记录。合成脚本完全公开，可用固定随机种子一键复现。

---

## 目录

- [它解决什么问题](#它解决什么问题)
- [核心能力](#核心能力)
- [系统架构](#系统架构)
- [快速开始](#快速开始)
- [演示账号与凭据](#演示账号与凭据)
- [配置 AI 模型（BYOK）](#配置-ai-模型byok)
- [重新生成合成数据](#重新生成合成数据)
- [测试与验证](#测试与验证)
- [Docker 部署](#docker-部署)
- [项目结构](#项目结构)
- [路线图](#路线图)
- [参与贡献](#参与贡献)
- [许可证](#许可证)

---

## 它解决什么问题

中小企业的经营数据通常散落在每月的利润表和资产负债表 Excel 里。老板想知道"这个月到底赚没赚钱、现金还够不够、库存是不是压住了资金"，往往要等财务手工汇总，而且看到的数字很难追溯是怎么算出来的。

这个项目做三件事：

1. **自动读**：扫描月度报表文件夹，识别月份、定位利润表和资产负债表、解析科目。
2. **统一算**：所有页面、AI 回答和导出报告都走同一套指标口径层，不允许某个图表自己重算一遍。
3. **说人话**：把"负债率 52%"翻译成"资金杠杆变重，抗风险空间变小"，并给出下一步动作。

每个指标都带证据链：来自哪个文件、哪张工作表、第几行、哪一列、用什么公式算的，都能在界面上查。指标缺失时系统会明确标为"待确认"，不会用估算值填补成看起来完整的样子。

## 核心能力

### 统一指标层与证据链

报表解析结果先进入统一指标层，再供看板、分析页、AI 诊断和导出报告使用。每个指标携带 `sheet_name / row_index / value_column / formula` 等证据字段，月份的完整度分为 `complete / partial / failed` 三档并对外可见。

### 经营洞察与风险预警

营收、利润、毛利率、费用、现金、库存、应收、负债率、ROE 等指标按月成序列，结合目标线和安全线自动生成风险信号，并给出可执行的下一步动作，而不是只标红。

### BYOK AI 诊断

AI 分析支持**自带密钥**（Bring Your Own Key）。你的 API Key 只存在于当前浏览器页面的内存中，随请求转发给你自己选择的服务商，服务端不落库、不写日志、不进审计表，刷新页面即失效。未配置密钥时，系统自动使用本地规则诊断，结论同样基于统一指标层的真实数据。

发送给外部模型的只有结构化指标、风险信号和数据质量提示，**不包含原始 Excel 文件内容**。

### 权限与审计

四类角色（老板 / 财务 / 部门负责人 / 只读顾问）对应不同接口权限。报表重扫、设置修改、报告导出和 AI 调用都会写入审计记录，可在系统设置中查看。

### 报告导出

一键导出 Markdown、PDF 和 Excel 三种格式的经营会报告，内容与页面读取同一指标层，附带审计编号。

## 系统架构

```text
月度 Excel 报表（demo_reports/ 或自有目录）
        │
        ▼
┌─────────────────────────────────────────────┐
│ 数据源层  ReportScanner                     │
│ 识别月份 / 定位报表 / 标记读取与完整度       │
└─────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────┐
│ 指标口径层  FinancialMetricExtractor        │
│ 科目映射 / 指标计算 / 证据链 / 质量标记      │
└─────────────────────────────────────────────┘
        │
   ┌────┴─────┬──────────────┬────────────────┐
   ▼          ▼              ▼                ▼
经营分析层   风险预警      AI 诊断层        导出层
趋势 / 杜邦  安全线对照   BYOK + 本地规则   MD/PDF/Excel
   │          │              │                │
   └────┬─────┴──────────────┴────────────────┘
        ▼
   React 前端工作台（看板 / 分析 / 行动 / 报表透视 / 设置）
        │
   权限与审计层  SQLite 会话 · 角色校验 · 操作留痕
```

更详细的说明见 [`docs/01-系统架构.md`](docs/01-系统架构.md) 和 [`docs/02-数据指标与解析规范.md`](docs/02-数据指标与解析规范.md)。

## 快速开始

### 环境要求

- Python 3.11 或以上
- Node.js 18 或以上

### 一键启动

macOS：双击项目根目录的 `一键本地部署.command`
Windows：双击 `一键本地部署-Windows.bat`

脚本会创建虚拟环境、安装依赖、写入本地配置、启动前后端并打开浏览器。

### 手动启动

后端：

```bash
cd app/backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

前端（另开一个终端）：

```bash
cd app/frontend
npm install
npm run dev
```

打开 <http://127.0.0.1:5173/> 即可。后端接口文档在 <http://127.0.0.1:8000/docs>。

### 使用自己的报表

默认读取项目内的 `demo_reports/`。换成自己的报表目录：

```bash
export REPORTS_DIR=/path/to/your/reports
```

解析器识别的文件名和表格格式见 [`docs/02-数据指标与解析规范.md`](docs/02-数据指标与解析规范.md)。

## 演示账号与凭据

演示凭据定义在 `.env.example` 中，仅用于本地体验：

```text
用户名：demo_owner
密码：  demo-password-change-me
```

修改方式：复制 `.env.example` 为 `.env`，改写 `APP_LOGIN_USERNAME` 和 `APP_LOGIN_PASSWORD`。

> **部署前必读**
> 设置 `APP_ENV=production` 时，后端默认拒绝使用上面这组示例凭据启动。只有明确用于公开体验的部署才可以同时设置 `APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION=true`；这会把拥有 `owner_admin` 权限的演示账号公开给所有访问者。普通生产部署必须更换账号密码，并在反向代理上启用 HTTPS——BYOK 模式下 API Key 会经由后端转发，明文 HTTP 会让密钥暴露在链路上。

## 配置 AI 模型（BYOK）

系统不内置也不存储任何模型 API Key。首次进入 AI 功能时会弹出配置窗口，你可以填写自己的密钥，也可以选择"先用本地规则"继续使用。

内置服务商预设：

| 服务商 | 默认 Base URL | 推荐模型 |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini`、`gpt-4o` |
| 火山方舟 | `https://ark.cn-beijing.volces.com/api/v3` | `doubao-pro-32k` |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| 其他 OpenAI 兼容接口 | 自行填写 | 自行填写 |

高级设置支持自定义 Base URL、`chat/completions` 与 `responses` 两种接口协议以及超时时间，可对接自建网关。填写后可点"测试连接"验证，再保存启用。

### 密钥怎么被处理

- 只保存在当前浏览器页面的 JavaScript 内存中，**不写入** localStorage、sessionStorage、Cookie 或 URL。
- 随每次 AI 请求发送给后端，由后端转发给你指定的服务商；浏览器不直接跨域调用服务商。
- 后端用 Pydantic `SecretStr` 承载，不写入 SQLite、不进审计表、不进访问日志。
- 服务商返回的错误文本在回传前会做脱敏替换，避免密钥出现在报错信息里。
- 刷新页面后密钥消失，需要重新填写。

上述行为有对应的自动化测试覆盖，见 `app/backend/tests/test_ai_diagnosis.py` 和 `test_auth_settings_exports.py`。

## 重新生成合成数据

`demo_reports/` 中的 42 个月报表由确定性脚本生成，同样的种子总是产出完全相同的数字：

```bash
cd app/backend
source .venv/bin/activate
python ../../scripts/generate_demo_reports.py
```

确认生成结果与仓库内文件一致：

```bash
python ../../scripts/verify_demo_reports.py
```

数据模型模拟了一家精密制造企业 2023-01 至 2026-06 的经营过程：营收增长伴随季节波动、2024 年原材料涨价导致的毛利率承压、应收和存货占用带来的现金低谷与后续改善、研发投入持续加码、负债率先升后降。所有月份都满足"资产 = 负债 + 所有者权益"、年度累计与月度累加一致等财务勾稽关系，由 `tests/test_demo_data_generator.py` 断言。

## 测试与验证

后端：

```bash
cd app/backend
source .venv/bin/activate
python -m pytest -q
```

前端：

```bash
cd app/frontend
npx tsc --noEmit
npm run build
```

数据完整性快速检查：

```bash
cd app/backend
source .venv/bin/activate
python -c "
from app.services.reports.scanner import ReportScanner
from pathlib import Path
s = ReportScanner(Path('../../demo_reports')).scan().summary
print(s.total_files, s.complete_files, s.partial_files, s.failed_files, s.latest_period)
"
```

预期输出 `42 42 0 0 2026-06`。

密钥扫描（可选，需要安装 [gitleaks](https://github.com/gitleaks/gitleaks)）：

```bash
gitleaks git --no-banner -v -c .gitleaks.toml .
```

## Docker 部署

```bash
cp .env.example .env
# 编辑 .env，至少修改 APP_LOGIN_USERNAME 和 APP_LOGIN_PASSWORD
docker compose up -d
```

前端在 <http://127.0.0.1:8080>，后端在 <http://127.0.0.1:8000>。报表目录挂载自 `./demo_reports`，SQLite 数据落在 `./data`。生产环境请在前面加一层带 HTTPS 的反向代理。

## 项目结构

```text
.
├── app/
│   ├── backend/              FastAPI 后端
│   │   ├── app/
│   │   │   ├── api/          路由
│   │   │   ├── core/         配置
│   │   │   ├── schemas/      接口模型
│   │   │   └── services/     扫描 / 指标 / 洞察 / AI / 导出
│   │   └── tests/            pytest 测试
│   └── frontend/             React + TypeScript + ECharts
│       └── src/features/ai/  BYOK 配置弹窗与页面内存状态
├── demo_reports/             42 个月合成报表（可重新生成）
├── docs/                     架构与指标口径文档
├── scripts/                  部署与数据生成脚本
└── docker-compose.yml
```

## 路线图

- [ ] 现金流量表解析与三表联动
- [ ] 多公司 / 多账套支持
- [ ] 预算与实际对比
- [ ] PostgreSQL 存储选项
- [ ] 报表上传的在线科目映射编辑器
- [ ] 英文界面

## 参与贡献

欢迎提 Issue 和 Pull Request。提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，并确保后端测试和前端构建通过。行为准则见 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)，安全问题报告方式见 [SECURITY.md](SECURITY.md)。

**请不要在 Issue、PR 或测试数据中提交任何真实企业数据、真实财务报表或 API Key。**

## 许可证

本项目使用 [Apache License 2.0](LICENSE)。
