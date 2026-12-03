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

## 首次验证后的配置

- 已保存环境配置草稿：在原有受限网络授权上增加 `chatgpt.com`，并在 `start_skill` 补充只读目录诊断、可写运行目录及复验说明。未新增密钥要求。
- 本轮 GitHub 同步仅提交本文及进度记录；临时诊断、日常历史、可写 Codex 状态和认证符号链接均不提交。
- GitHub 托管运行器调用真实模型仍是另一项未验证工作；本次未配置 Actions API 密钥，也未发布 Sites。

## 网络授权生效后复验

2026-12-03（Asia/Singapore），基线 `c7b390bc2c69e15a9b2d592b1a52d1e27f982c9e`。

- `chatgpt.com` 的独立 HTTPS 探测返回代理 CONNECT 200。未附带认证的探测收到目标服务 HTTP 401，证明请求已到达服务。
- 使用独立的可写 CLI 目录和历史目录启动后端。`node panel/check-local.mjs` 提交的任务 `e3980915-7035-430d-8d4f-fece0bff5ae8` 在首稿阶段失败，历史保存了失败状态和 0 条发言。未执行成功记录的重启读取检查。
- 使用同一目录和 CLI 参数检查失败原因。模型接口拒绝了当前登录，返回 HTTP 401 和 `Could not parse your authentication token`。CLI 随后报告无法刷新令牌并要求重新登录。`codex login status` 仍显示 ChatGPT 登录，但该凭据已实测无法完成模型请求。

在云环境终端创建独立的临时目录，由账号持有人按 CLI 显示的步骤完成设备登录。临时目录中的个人登录随当前实例使用，发布环境时无需保留它。设备登录入口已确认可连通，完整登录流程需账号持有人完成。

```bash
lab_cli_dir=$(mktemp -d /tmp/agent-lab-codex-login.XXXXXX)
env "CODEX_HOME=$lab_cli_dir" codex login --device-auth
env "CODEX_HOME=$lab_cli_dir" codex login status
```

成功登录后，在同一终端使用该目录启动面板。

```bash
cd /workspace/codex-demo
env "CODEX_HOME=$lab_cli_dir" node panel/server.mjs
```

从另一终端在仓库根目录运行 `node panel/check-local.mjs`。验收条件为三个真实模型阶段均返回文本、API 与历史 JSON 一致、重启后能够读取同一记录。
