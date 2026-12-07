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

## 多 Agent 工作台

Windows 打开面板后，在「Agent 调度台」里为每位成员添加窗口，填写名称和角色。

- **桌面应用**：先打开目标应用，点「管理桌面窗口」（也可双击 `start-windows-workspace.cmd`），刷新列表，选择窗口后点「添加选中窗口」。默认从工作台切换到已登记的原窗口。勾选「尝试嵌入窗口」可试用嵌入布局。「移回桌面」或正常关闭工作台会释放窗口。浏览器 Agent 可以先把标签页拖成独立窗口再添加。受权限、DPI 或应用实现限制时，工作台会把应用保留为独立窗口，你可以从卡片切换到它。各应用仍按自身要求处理登录。尚无各品牌桌面客户端的逐项实机验收。
- **本机 Codex**：把「接入方式」选为「本机 Codex · 使用已有登录」。勾选后可直接参加并行、接力和自动调度，结果自动回到工作台。它使用本机已登录的 Codex CLI。
- **模型 API**：填写完整的 OpenAI Chat Completions 兼容端点、服务商模型 ID 和 API Key，即可独立多轮聊天。各窗口使用自己的配置和对话上下文，可连接不同服务商。加密连接使用 HTTPS，本机服务也可用 HTTP。密钥和对话仅在本页使用，刷新前请保存所需结果。
- **统一调度**：勾选成员、输入总任务并运行。「自动」使用首位选中的本机 Codex 或模型 API 成员规划子任务，向分配到的成员派发，再根据实际回复汇总。一次成功调度包含两次协调人调用及每个分配到的本机 Codex 或模型 API 成员各一次调用。「并行」让所有选中成员独立回答，「接力」按显示顺序传递上一份回复。
- **仅有桌面界面的成员**：选择「桌面 Agent · 手动传递消息」。收到子任务后点「复制子任务」，在桌面 Agent 窗口发送，再将回复填回工作台并点「提交回复」。工作台会继续接力或汇总。跳过和失败的子任务会在调度中标明。
