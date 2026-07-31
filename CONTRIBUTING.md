# 参与贡献

感谢你愿意为「昱辰精密经营智能驾驶舱」出一份力。这份文档说明如何搭环境、提交改动和通过评审。

## 首要红线：不要提交真实数据

这是一个公开仓库，请务必确认你提交的内容里没有：

- 真实企业名称、真实财务报表、真实客户或员工信息
- API Key、Token、密码、证书、数据库文件
- 本机绝对路径、内网地址、服务器 IP
- 真实的 `.env` 文件

需要新的测试数据时，请用 `scripts/generate_demo_reports.py` 生成合成数据，或在测试里用临时目录构造最小夹具。

## 开发环境

```bash
# 后端
cd app/backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 前端
cd app/frontend
npm install
```

## 提交前必须通过

```bash
# 后端测试
cd app/backend && source .venv/bin/activate && python -m pytest -q

# 前端类型检查与构建
cd app/frontend && npx tsc --noEmit && npm run build
```

## 代码约定

- **测试先行**。新增功能或修复缺陷，先写会失败的测试，再写实现。
- **所有经营结论都要能追溯**。新增指标必须带证据字段（来源工作表、行号、列、公式），缺失时标记为待确认，不要用估算值填补。
- **不要绕开统一指标层**。页面、AI、导出如果各自重算，数字迟早对不上。
- **注释只写代码本身表达不了的约束**。不要写"这里调用了 X 函数"这种复述型注释。
- 后端遵循现有的 `services / schemas / api` 分层；前端组件放在 `src/features/<域>/` 下。
- 面向用户的文案用中文，站在老板和财务的视角表达，避免系统内部术语。

## 涉及 AI 功能的改动

BYOK 是这个项目的安全底线，改动 AI 相关代码时请确认：

- API Key 只在请求生命周期内存在，不写入数据库、日志、审计表或任何持久化位置。
- 新的错误路径都经过 `redact_secrets()` 脱敏。
- 前端只把脱敏后的摘要放进 React state，密钥留在模块内存里。
- 新增服务商预设时补上对应的适配器测试。

## 提交 Pull Request

1. 从 `main` 建分支，分支名用 `feat/`、`fix/`、`docs/` 等前缀。
2. 小步提交，提交信息说明"为什么改"，而不只是"改了什么"。
3. PR 描述里写清改动范围、验证方式和影响面。
4. 如果改了界面，附上桌面端和窄屏的截图。

## 报告问题

提 Issue 时请附上复现步骤、期望行为、实际行为、运行环境（操作系统、Python 版本、Node 版本）。涉及报表解析的问题，请提供一个**合成的**最小复现文件，不要上传真实报表。

安全漏洞请不要走公开 Issue，见 [SECURITY.md](SECURITY.md)。
