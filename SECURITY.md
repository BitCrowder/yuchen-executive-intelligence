# 安全策略

## 报告漏洞

**请不要通过公开 Issue 报告安全漏洞。**

请使用 GitHub 的 [Private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) 功能提交（仓库 Security 标签页 → Report a vulnerability）。

报告时请尽量包含：

- 漏洞类型和影响范围
- 复现步骤或概念验证
- 受影响的版本或提交
- 你认为可行的修复方向（如果有）

我们会在收到报告后尽快确认，并在修复发布后于安全公告中致谢（如你愿意具名）。

## 本项目的安全设计

### AI 密钥（BYOK）

系统不内置、不存储任何模型 API Key。用户密钥的处理边界：

- 只存在于浏览器页面的 JavaScript 内存中，不写入 localStorage、sessionStorage、Cookie 或 URL。
- 随请求发送到后端，由后端转发给用户指定的服务商。
- 后端使用 Pydantic `SecretStr` 承载，不写入 SQLite、审计表和访问日志。
- 服务商返回的错误文本在回传给用户前经过 `redact_secrets()` 脱敏。
- 页面刷新后密钥消失。

相关约束由 `app/backend/tests/test_ai_diagnosis.py` 和 `test_auth_settings_exports.py` 中的测试守护。修改 AI 相关代码时请勿削弱这些测试。

### 部署凭据

- `.env.example` 中的登录凭据仅供本地演示。
- `APP_ENV=production` 时，后端检测到示例凭据会拒绝启动。
- 任何可被他人访问的部署都必须更换账号密码。

### 传输安全

BYOK 模式下 API Key 会经由后端转发。**任何非 localhost 的部署都必须启用 HTTPS**，否则密钥会以明文出现在网络链路上。建议在应用前放置带 TLS 的反向代理。

### 发送给外部模型的内容

AI 请求只包含结构化指标、风险信号和数据质量提示，不包含原始 Excel 文件内容。即便如此，这些指标仍属于经营数据——接入外部模型前请自行评估你所选服务商的数据处理政策。

## 支持范围

安全修复只在 `main` 分支上提供。
