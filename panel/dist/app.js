const $ = id => document.getElementById(id);
const cloud = {
  id: 'github-46896232070', mode: 'github', status: 'success', title: '本周项目复盘',
  at: '2026-12-02T13:52:50Z', commits: ['f403944', 'ab5c8d8'],
  href: 'https://github.com/j300653-bit/codex-demo/actions/runs/46896232070',
  turns: [
    { role: '起草人', text: '# 本周项目复盘\n\n## 下周行动\n\n- 补齐安装说明。\n- 整理未解决的问题。' },
    { role: '审阅人', text: '两条行动目前无法验收。为每项加上负责人和验收条件，并说明本周的阻塞。未知信息保留占位符。' },
    { role: '起草人修订', text: '# 本周项目复盘\n\n## 当前阻塞\n\n- [待补充问题、影响和需要谁确认]\n\n## 下周行动\n\n- 补齐安装说明。[负责人] 从干净目录按照说明可以跑通示例。\n- 整理未解决的问题。[负责人] 每个问题都注明优先级和下一步。' },
  ],
};

const modeLabels = { github: 'GitHub 云端预览', demo: '浏览器模拟', codex: '本机 Codex' };
const statusLabels = { success: '已完成', running: '运行中', failed: '失败' };
const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', hour12: false });
const storageKey = 'agent-lab-demo-history-v1';
let demoRuns = [];
try { demoRuns = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { /* Storage can be unavailable. */ }
if (!Array.isArray(demoRuns)) demoRuns = [];
demoRuns = demoRuns.filter(run => run && run.mode === 'demo' && typeof run.id === 'string' && Array.isArray(run.turns));
let localRuns = [];
let selected = cloud.id;
let tab = 'diff';
let polling;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function lineDiff(before, after) {
  const oldLines = before.split('\n').slice(0, 140);
  const newLines = after.split('\n').slice(0, 140);
  const lcs = Array.from({ length: oldLines.length + 1 }, () => new Uint16Array(newLines.length + 1));
  for (let i = oldLines.length - 1; i >= 0; i--) {
    for (let j = newLines.length - 1; j >= 0; j--) {
      lcs[i][j] = oldLines[i] === newLines[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const view = node('div', undefined, 'diff');
  let i = 0;
  let j = 0;
  while (i < oldLines.length || j < newLines.length) {
    if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
      view.append(node('div', '  ' + oldLines[i++], 'neutral'));
      j++;
    } else if (j === newLines.length || (i < oldLines.length && lcs[i + 1][j] >= lcs[i][j + 1])) {
      view.append(node('div', '- ' + oldLines[i++], 'remove'));
    } else {
      view.append(node('div', '+ ' + newLines[j++], 'add'));
    }
  }
  return view;
}

function render() {
  const runs = [...localRuns, ...demoRuns, cloud].sort((a, b) => b.at.localeCompare(a.at));
  const entry = runs.find(run => run.id === selected) || cloud;
  $('total').textContent = runs.length;
  $('succeeded').textContent = runs.filter(run => run.status === 'success').length;
  $('history-count').textContent = `${runs.length} 条`;
  $('run-list').replaceChildren(...runs.map(run => {
    const button = node('button', undefined, `run-picker${entry.id === run.id ? ' selected' : ''}`);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(entry.id === run.id));
    button.append(node('strong', run.title), node('small', `${modeLabels[run.mode]} · ${statusLabels[run.status]}`));
    button.addEventListener('click', () => { selected = run.id; tab = 'diff'; render(); });
    return button;
  }));
  $('detail-kind').textContent = modeLabels[entry.mode];
  $('detail-title').textContent = entry.title;
  $('detail-status').textContent = statusLabels[entry.status];
  $('detail-status').className = `badge ${entry.status}`;
  const meta = $('detail-meta');
  meta.replaceChildren(node('span', dateFormat.format(new Date(entry.at))));
  if (entry.commits) meta.append(node('span', entry.commits.join(' · ')));
  if (entry.href) {
    const link = node('a', '查看 GitHub 原始运行');
    link.href = entry.href;
    link.target = '_blank';
    link.rel = 'noreferrer';
    meta.append(link);
  }
  document.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tab === tab)));
  const detail = $('detail-body');
  const final = entry.status === 'success' && entry.turns.at(-1)?.text;
  if (tab === 'dialogue') {
    const turns = entry.turns.map(turn => {
      const element = node('article', undefined, 'turn');
      element.append(node('strong', turn.role), node('pre', turn.text));
      return element;
    });
    if (entry.error) turns.push(node('p', entry.error));
    detail.replaceChildren(...(turns.length ? turns : [node('p', '等待 Agent 发言。')]));
  } else if (!final) {
    detail.replaceChildren(node('p', entry.error || 'Agent 正在处理，结果生成后会显示在这里。'));
  } else if (tab === 'result') {
    detail.replaceChildren(node('pre', final, 'result'));
  } else {
    detail.replaceChildren(lineDiff(entry.turns[0].text, final));
  }
}

function simulate(task) {
  const first = `# 行动草稿\n\n- ${task}\n- 检查需要补充的背景。`;
  const final = `# 行动草稿\n\n- ${task}\n- 核对所需背景，将缺失项列为待确认。\n- 完成标准：[补充可以核验的结果]\n- 负责人：[待确认]`;
  return {
    id: String(Date.now()) + Math.random().toString(36).slice(2), mode: 'demo', status: 'success',
    title: task.slice(0, 80), at: new Date().toISOString(),
    turns: [{ role: '起草人', text: first }, { role: '审阅人', text: '补齐完成标准和责任人，区分已知信息和待确认项。' }, { role: '起草人修订', text: final }],
  };
}

async function request(path, options) {
  const response = await fetch(path, { ...options, headers: { Accept: 'application/json', ...options?.headers } });
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('本机服务不可用。');
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || '请求失败。');
  return payload;
}

function chooseMode() {
  const enabled = $('mode').value === 'codex';
  $('consent-wrap').hidden = !enabled;
  $('consent').required = enabled;
  $('mode-help').textContent = enabled ? '任务将发送给 Codex。它只在独立工作目录生成文本，最多三次调用。' : '模拟运行在浏览器生成示例结果。';
}

async function readLocalRuns() {
  localRuns = await request('/api/runs');
  render();
  const running = localRuns.some(run => run.status === 'running');
  $('submit').disabled = running && $('mode').value === 'codex';
  if (!running && polling) {
    clearInterval(polling);
    polling = undefined;
    const entry = localRuns.find(run => run.id === selected);
    if (entry) $('launch-message').textContent = entry.status === 'success' ? '运行完成。' : (entry.error || '运行失败。');
  }
  if (running && !polling) polling = setInterval(() => readLocalRuns().catch(() => {
    clearInterval(polling);
    polling = undefined;
    $('submit').disabled = false;
    $('launch-message').textContent = '本机连接中断，刷新可重新查看状态。';
  }), 2200);
}

document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => { tab = button.dataset.tab; render(); }));
document.querySelectorAll('.nav').forEach(link => link.addEventListener('click', () => {
  document.querySelector('.nav.active')?.classList.remove('active');
  link.classList.add('active');
}));
$('mode').addEventListener('change', () => {
  chooseMode();
  $('submit').disabled = $('mode').value === 'codex' && localRuns.some(run => run.status === 'running');
});
$('launch').addEventListener('submit', async event => {
  event.preventDefault();
  const task = $('task').value.trim();
  if (!task) { $('launch-message').textContent = '请先输入一个任务。'; return; }
  try {
    if ($('mode').value === 'codex') {
      $('submit').disabled = true;
      const run = await request('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, confirmed: $('consent').checked }) });
      selected = run.id;
      tab = 'dialogue';
      $('consent').checked = false;
      $('launch-message').textContent = 'Codex 正在运行。';
      await readLocalRuns();
    } else {
      const run = simulate(task);
      demoRuns = [run, ...demoRuns].slice(0, 30);
      try { localStorage.setItem(storageKey, JSON.stringify(demoRuns)); } catch { /* This session still shows the run. */ }
      selected = run.id;
      tab = 'diff';
      $('launch-message').textContent = '模拟运行已完成。';
      render();
    }
  } catch (error) {
    $('submit').disabled = false;
    $('launch-message').textContent = error.message;
  }
});

render();
const hosted = !['127.0.0.1', 'localhost'].includes(location.hostname);
if (hosted) {
  $('connection-status').classList.add('off');
  $('connection-status').lastChild.textContent = '云端预览';
  $('connection-copy').textContent = '本页可查看已归档的 GitHub 云端结果。下载本机版即可通过官方 CLI 使用现有登录。GitHub 云端 Codex 需要独立的 Actions Secret。';
} else {
  request('/api/status').then(async status => {
    $('connection-status').classList.toggle('off', !status.codex);
    $('connection-status').lastChild.textContent = status.codex ? '本机 Codex 已登录' : '本机 Codex 未登录';
    $('mode').querySelector('[value="codex"]').disabled = !status.codex;
    $('runtime').textContent = status.codex ? '本机 Codex 可用' : '模拟模式';
    await readLocalRuns();
  }).catch(() => {
    $('connection-status').classList.add('off');
    $('connection-status').lastChild.textContent = '模拟模式';
  });
}
