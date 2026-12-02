import { execFileSync, spawnSync } from 'node:child_process';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';

const { GITHUB_ACTIONS, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_STEP_SUMMARY, AGENT_LAB_OUTPUT } = process.env;
if (GITHUB_ACTIONS !== 'true' || !/^\d+$/.test(GITHUB_RUN_ID ?? '') || !/^\d+$/.test(GITHUB_RUN_ATTEMPT ?? '')
    || !isAbsolute(AGENT_LAB_OUTPUT ?? '') || !isAbsolute(GITHUB_STEP_SUMMARY ?? '')) {
  throw new Error('请通过 GitHub Actions 的 Agent Lab Preview 启动。');
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

const headKind = spawnSync('git', ['symbolic-ref', '-q', 'HEAD'], { stdio: 'ignore' });
if (headKind.error || headKind.status !== 1 || git(['status', '--porcelain'])) {
  throw new Error('预览需要干净的、按提交检出的 Git 工作目录。');
}

const path = `.agent-lab/generated/weekly-review-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}.md`;
const base = git(['rev-parse', 'HEAD']).trim();
const firstDraft = `# 本周项目复盘

## 下周行动

- 补齐安装说明。
- 整理未解决的问题。
`;
const review = '两条行动目前无法验收。为每项加上负责人和验收条件，并说明本周的阻塞。未知信息保留占位符。';
const revision = `# 本周项目复盘

## 当前阻塞

- [待补充问题、影响和需要谁确认]

## 下周行动

- 补齐安装说明。[负责人] 从干净目录按照说明可以跑通示例。
- 整理未解决的问题。[负责人] 每个问题都注明优先级和下一步。
`;

function commit(message) {
  git(['add', '--', path]);
  git([
    '-c', 'user.name=Agent Lab Preview', '-c', 'user.email=agent-lab@users.noreply.github.com',
    '-c', 'commit.gpgSign=false', 'commit', '--only', '-m', message, '--', path,
  ]);
  return git(['rev-parse', 'HEAD']).trim();
}

await mkdir(dirname(path), { recursive: true });
await writeFile(path, firstDraft, { encoding: 'utf8', flag: 'wx' });
const opened = commit('agent-lab: add weekly review draft');
await writeFile(path, revision, 'utf8');
const revised = commit('agent-lab: revise weekly review after feedback');

const diff = git(['--no-pager', 'diff', '--no-color', '--no-ext-diff', opened, revised, '--', path]);
const history = git(['--no-pager', 'log', '--reverse', '--format=%H %s', `${base}..${revised}`]);
const patches = git(['--no-pager', 'format-patch', '--stdout', `${base}..${revised}`]);
const dialogue = `# 模拟对话

## 起草人

写出下周两项行动作为首稿。

## 审阅人

${review}

## 起草人修订

已给两项行动补上负责人占位符和验收条件，并加上阻塞章节。
`;
const summary = `# Agent Lab 云端预览

这次使用固定内容模拟角色交接，生成了一份项目复盘草稿。两次 Git 提交均位于本次运行的临时环境。

| 步骤 | 产出 | 提交 |
| --- | --- | --- |
| 起草 | 写出下周行动 | \`${opened.slice(0, 12)}\` |
| 审阅 | ${review} | — |
| 修订 | 补全责任人与可验证的验收条件 | \`${revised.slice(0, 12)}\` |

## 首稿到修订稿的变更

\`\`\`diff
${diff.trimEnd()}
\`\`\`

在本次运行的 Artifacts 下载两版草稿、模拟对话、Git 提交记录和完整补丁。
`;

await mkdir(AGENT_LAB_OUTPUT, { recursive: true });
const artifacts = {
  '01-draft.md': firstDraft,
  '02-revised.md': revision,
  'dialogue.md': dialogue,
  'revision.diff': diff,
  'commits.txt': history,
  'changes.patch': patches,
  'summary.md': summary,
};
await Promise.all(Object.entries(artifacts).map(([name, content]) => writeFile(join(AGENT_LAB_OUTPUT, name), content, 'utf8')));
await appendFile(GITHUB_STEP_SUMMARY, summary, 'utf8');
