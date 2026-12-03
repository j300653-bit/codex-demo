# Agent Lab：Codex Cloud 后端联调

日期：2026-12-03（Asia/Singapore）。代码基线：`71247450880f936f7035d95d8c4bc7aa2810b505`。

本次在 Codex Cloud Linux 环境实际执行，不沿用 Windows 的登录或验收结论。Node.js 为 `v24.22.3`，官方 CLI 为 `0.172.0-alpha.2`。

## 已通过

- 仓库可读，工作区与远端 `main` 基线一致，开始时无未提交改动。
- 执行 `.github/workflows/agent-lab-check.yml` 中现有的两段检查命令：5 个 JavaScript 文件语法检查通过；模拟 CLI 驱动实际后端，未确认任务被拒绝，三阶段上下文、非空结果、继承密钥隔离及 API/历史 JSON 一致性均通过。
- 模拟任务 `7622e9aa-e1ad-4f87-8e48-105146cbc809` 返回 `success`、`turns: 3`、`persisted: true`。随后停止并重启测试服务，重新读取的记录仍为成功且包含三阶段。
- 模拟检查使用独立临时历史目录及端口 4318，未调用真实模型。
- 当前云环境执行 `codex login status` 返回 `Logged in using ChatGPT`。这只证明 CLI 可读取登录状态，不能证明令牌当前可用于模型请求。

## 真实模型验证：被环境阻塞

先在端口 4317 启动未修改的后端，执行现有 `node panel/check-local.mjs`。任务 `9d896d70-c7be-498f-9865-9e8e82fcb118` 在首稿阶段失败，0 条发言；失败状态已保存。后端提示“Codex 执行失败。请在终端检查 CLI 登录和运行环境。”

使用相同 CLI 参数直接诊断后，发现两个独立问题：

1. **运行目录只读。** CLI 报 `failed to initialize in-process app-server client: Read-only file system (os error 30)`。文件访问诊断确认它尝试在平台的只读 Codex 目录创建 `state_5.sqlite`、`installation_id`，以及调整临时目录权限。仅设置 `CODEX_SQLITE_HOME` 后，`installation_id` 仍报只读错误。
2. **模型目的域名被代理拒绝。** 为诊断创建忽略目录下的可写运行目录，通过符号链接读取原有平台 `auth.json`；未复制或输出凭据，未修改平台目录权限。以命令级 `CODEX_HOME` 使用该目录后，CLI 已完成初始化并进入请求阶段，但 WebSocket 连接失败，回退 HTTPS 后明确报告 `Proxy connection failed: HTTP CONNECT failed with status 403`。独立无认证 HTTPS 探测 `https://chatgpt.com/backend-api/codex/models` 也返回 CONNECT 403（未取得目标服务 HTTP 响应）。当前已生效网络策略仅包含包管理器预设，未允许 `chatgpt.com`。

诊断中的最小请求“只回复 OK”未获得模型文本；网络重连已主动停止。未完成真实三阶段验收，不能声称 Cloud 真实模型可用，也不能据此判定登录凭据失效。未修改应用代码、超时、TLS 校验或沙箱策略。测试服务均已停止。

## 配置与下一步

- 已保存环境配置草稿：在原有受限网络授权上增加 `chatgpt.com`，并在 `start_skill` 补充只读目录诊断、可写运行目录及复验说明。未新增密钥要求。
- 草稿保存不代表当前机器网络已更新，也不代表环境已经发布。用户需在环境设置中审阅并保存网络更改；供后续任务复用时还需发布环境。
- 配置生效后，先以新连接确认 CONNECT 拒绝已解除，再使用可写运行目录启动服务，运行一次 `panel/check-local.mjs`；验证三阶段文本、API/落盘一致和重启读取。认证与任何后续网络错误仍需按实际结果判断。
- 本轮 GitHub 同步仅提交本文及进度记录；临时诊断、日常历史、可写 Codex 状态和认证符号链接均不提交。
- GitHub 托管运行器调用真实模型仍是另一项未验证工作；本次未配置 Actions API 密钥，也未发布 Sites。
