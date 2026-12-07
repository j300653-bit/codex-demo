# Agent Lab 开发进度

更新时间：2026-12-03（Asia/Singapore）。

代码、开发进度和验证记录保存在本仓库。换一台电脑可直接浏览此页、[提交历史](https://github.com/j300653-bit/codex-demo/commits/main/) 和 [Actions](https://github.com/j300653-bit/codex-demo/actions)。本机登录凭据及日常运行历史仍保存在各自电脑；已发布 Sites 页面需另行发布才会更新。

## 当前状态

| 项目 | 状态 | 证据或边界 |
| --- | --- | --- |
| Windows 启动前同步 main | 已有实现 | `panel/sync-and-start.mjs`；本轮基线 `ac38b7f99f8734bf3f586712cab140299430ad9c` |
| GitHub 模拟起草、审阅、修订 | 已有成功记录 | [此前运行](https://github.com/j300653-bit/codex-demo/actions/runs/46896232070)；本轮未重新运行旧预览工作流 |
| 本机真实模型最小请求 | 已通过 | Windows，Codex CLI `0.171.0-alpha.13.2`，ChatGPT 登录；请求“只回复 OK”返回 `OK` |
| 本机真实三阶段联调 | 已通过 | 2026-12-03 09:22 提交；首稿、审阅、修订均返回文本，最终为 `success`，历史 JSON 与 API 结果一致；[测试样本](panel/verification/2026-12-03-real-run.json) |
| 可重复执行的联调检查 | 已通过 | `node panel/check-local.mjs`；运行 `fffddd42-461e-4307-bff9-d7bf2f118b75` 返回 `success`、3 阶段、历史已保存 |
| GitHub 自动接口检查 | 已通过 | [首次运行 #1](https://github.com/j300653-bit/codex-demo/actions/runs/47011726528)，提交 `c27bd2e`；语法、实际 API、角色交接、密钥隔离、历史保存及重启读取均通过；CLI 为模拟实现 |
| 页面交互与视觉检查 | 已通过 | Windows/Chrome 实际提交真实任务；三阶段、修改对比、运行中与完成后刷新、最终产物及历史一致性通过；[验收记录与截图](panel/verification/2026-12-03-ui-acceptance.md) |
| Codex Cloud 模拟后端联调 | 已通过 | 在 Linux 云环境执行现有 Actions 的语法、模拟 CLI/API 检查，三阶段、密钥隔离、落盘及服务重启读取通过；[云环境记录](panel/verification/2026-12-03-cloud-validation.md) |
| Codex Cloud 真实模型联调 | 认证阻塞，未通过 | 网络授权已生效，代理返回 CONNECT 200。使用可写运行目录后，模型服务返回 HTTP 401，CLI 提示当前登录无法刷新。新任务为 0 阶段，待在云环境重新登录后复验。[诊断与复验](panel/verification/2026-12-03-cloud-validation.md#网络授权生效后复验) |
| GitHub 托管运行器调用真实模型 | 未验证 | 本机登录不会自动同步到 Actions；真实云端调用仍需独立项目 API 密钥与用量设置 |

## 2026-12-03 修改记录

- 读取当前 `main` 和 `panel/README.md`，从现有服务继续联调。
- 最小请求及完整三阶段真实调用均成功；本次没有复现此前连接超时，因此未修改超时设置或宣称已修复其根因。
- 增加 `panel/check-local.mjs`，将本次联调的成功条件转为可重复检查。
- 增加 GitHub Actions 自动接口检查；保留原有手动模拟预览工作流。
- 根 README 和面板说明增加进度、提交历史与检查入口，并提交一份专用测试任务的结果样本。
- 已推送 [实现提交 c27bd2e](https://github.com/j300653-bit/codex-demo/commit/c27bd2ed5289445fd7e2535db80004ae60070c7f)，GitHub 自动检查首次运行成功。
- 随后完成 Windows/Chrome 实际页面验收，并核对 API 与历史文件一致；保存三阶段任务结果、修改对比及刷新后的截图。没有发现需要修改业务代码的问题。
- 在 Codex Cloud 完成无模型调用的后端检查；尝试真实任务后定位到只读 CLI 运行目录及 `chatgpt.com` 网络代理拒绝。可写运行目录已验证能进入请求阶段，真实模型尚无成功结果；网络与启动诊断说明已保存到环境草稿，业务代码未修改。
- 网络授权生效后重新运行后端检查。确认代理可以连接 `chatgpt.com`，但模型服务拒绝现有登录，真实任务未返回文本。已记录在云环境重新登录的步骤。

## 下一步

1. 在云环境的独立可写目录中重新完成 Codex 登录，再复验真实三阶段调用、历史一致性和重启读取。
2. 本机流程已通过；另一台实体电脑仍可按 README 配置并复测，目前没有该电脑的实测证据。
3. 若继续接入 Actions 真实模型，先确认项目密钥及用量范围，再实现和验证；目前不能把本机成功等同于云端成功。

## 2026-12-07 多 Agent 工作台

本机面板新增独立 API 对话、统一并行与接力，以及由协调模型拆任务、分配和汇总的自动调度。Windows 原生窗口管理器可选择已打开的顶层窗口，嵌入并排操作，关闭时移回桌面。桌面成员可以手动回传回复参与同一任务。使用方法见 [面板说明](panel/README.md#多-agent-工作台)。

验证范围包括本机兼容协议服务、浏览器多窗口隔离与调度，以及 Windows 自动化中的独立测试窗口。商业模型密钥请求、具体品牌桌面 Agent 的兼容性仍待在用户机器上验证。

Windows 复验中，测试机对跨进程窗口返回 SetParent 错误 87。工作台会将 Windows 拒绝嵌入的应用登记为独立窗口，并提供切换和移除操作。默认登记独立窗口，嵌入改为可选。Windows 自动检查验证独立窗口的登记和保留，原生嵌入仍需实机验收。
