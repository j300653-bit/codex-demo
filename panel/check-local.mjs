import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const origin = `http://127.0.0.1:${process.env.AGENT_LAB_PORT || 4317}`;
const history = resolve(process.env.AGENT_LAB_HISTORY_DIR || fileURLToPath(new URL('.agent-lab-history', import.meta.url)));
const headers = { Origin: origin, 'Content-Type': 'application/json' };
const task = '为 Agent Lab 写三条联调检查，每条包含验收条件，不超过100字。';

async function request(path, options) {
  return fetch(origin + path, { ...options, signal: AbortSignal.timeout(10000) });
}

assert.equal((await (await request('/api/status')).json()).codex, true, 'Codex CLI 必须已登录');
const unconfirmed = await request('/api/runs', { method: 'POST', headers, body: JSON.stringify({ task }) });
assert.equal(unconfirmed.status, 400, '未确认的任务必须被拒绝');
const response = await request('/api/runs', { method: 'POST', headers, body: JSON.stringify({ task, confirmed: true }) });
const run = await response.json();
assert.equal(response.status, 202, JSON.stringify(run));
const runs = await (await request('/api/runs')).json();
assert.ok(runs.some(entry => entry.id === run.id), '提交后应能查询运行记录');

const deadline = Date.now() + 370000;
let saved;
while (Date.now() < deadline) {
  const current = (await (await request('/api/runs')).json()).find(entry => entry.id === run.id);
  assert.ok(current, '运行记录不可丢失');
  assert.notEqual(current.status, 'failed', current.error);
  if (current.status === 'success') {
    try { saved = JSON.parse(await readFile(resolve(history, `${run.id}.json`), 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (saved) { assert.deepEqual(saved, current); break; }
  }
  await delay(500);
}
assert.equal(saved?.status, 'success', '三阶段运行必须在期限内完成并保存');
assert.deepEqual(saved.turns.map(turn => turn.role), ['起草人', '审阅人', '起草人修订']);
assert.ok(saved.turns.every(turn => turn.text.trim()), '每阶段必须有文本');
console.log(JSON.stringify({ id: saved.id, status: saved.status, turns: saved.turns.length, persisted: true }));
