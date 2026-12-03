# Agent Lab 工作台

[查看开发进度与验证记录](../PROGRESS.md) · [查看代码修改记录](https://github.com/j300653-bit/codex-demo/commits/main/)

云端面板内置已验证的 GitHub 运行及其修改记录，并支持在浏览器生成模拟运行。浏览器模拟记录保存在当前浏览器。

## 多台电脑同步源码

在另一台电脑上，使用有仓库访问权限的 GitHub 账号克隆私有仓库。以后把改动合入 `main`。本机每次从同步入口启动时会先拉取 `main`，只接受快进更新，并核对本机和 GitHub 的提交一致。若登录、网络或未提交的改动阻碍同步，启动会中止并显示原因。

```powershell
git clone https://github.com/j300653-bit/codex-demo.git
```

Windows 克隆版使用 `panel\start-synced.cmd`。要同步并退出，可在终端运行 `node panel/sync-and-start.mjs --sync-only`。每台电脑使用自己的 GitHub 和 Codex 登录。本机历史保存在本地。GitHub 提交后，若要更新已发布的私有 Sites 面板，仍需另行发布。

## 本机接入 Codex

在 Windows 上把 ZIP 解压到 D 盘后，双击 `start-local.cmd`。也可以在目录内执行 `node server.mjs`，再打开 `http://127.0.0.1:4317`。需要 Node.js 22 或以上以及官方 Codex CLI。可以在外部终端用 `codex login status` 核对登录。

在面板选择「本机 Codex」，输入任务，勾选发送确认并运行。后端以只读模式启动官方 `codex exec`，分别产生首稿、审阅意见和修订稿。面板只监听本机地址，CLI 自行处理登录，结果保存于解压目录的 `.agent-lab-history`。在公开应用中托管此 Node 服务之前，需要另行设计身份和访问控制。

## 重复验证

先启动本机服务，再在仓库根目录运行：

```powershell
node panel/check-local.mjs
```

该命令会实际提交一个测试任务，调用三次已登录的 Codex，并消耗相应额度。检查包括：拒绝未确认的任务、依次完成三个角色、每阶段返回文本、API 结果与历史文件一致。成功时输出包含 `status: "success"`、`turns: 3`、`persisted: true` 的 JSON。运行前应确保没有其他任务正在执行。使用自定义端口或历史目录时，为检查命令设置与服务相同的 `AGENT_LAB_PORT` 和 `AGENT_LAB_HISTORY_DIR`。

GitHub 的 [Agent Lab Checks](https://github.com/j300653-bit/codex-demo/actions/workflows/agent-lab-check.yml) 在推送 `main` 或提交 PR 时自动运行。它使用模拟 CLI 检查实际后端、角色上下文传递、密钥环境变量隔离、历史保存和重启后读取，不调用真实模型，也不需要配置密钥。真实模型验证结果另记在 [开发进度](../PROGRESS.md)。

## GitHub 云端

面板提供现有 GitHub 预览工作流与运行页的入口。要让 GitHub 托管运行器调用真实 Codex，可以使用官方 `openai/codex-action`，通过仓库的 Actions Secrets 提供独立项目 API 密钥。由具备权限的仓库管理员配置密钥。保留人工触发、只读任务和明确的用量限额，确认效果后再考虑定时执行。[Codex 非交互模式](https://developers.openai.com/codex/noninteractive) · [官方 GitHub Action](https://github.com/openai/codex-action)
