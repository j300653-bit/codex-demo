import assert from 'node:assert/strict';

const origin = 'http://127.0.0.1:' + (process.env.AGENT_LAB_PORT || 4317);
const messages = [
  { role: 'system', content: '保持简洁' },
  { role: 'user', content: '上一问' },
  { role: 'assistant', content: '上一答' },
  { role: 'user', content: '这次子任务' },
];
function request(body, source = origin) {
  return fetch(origin + '/api/chat', {
    method: 'POST',
    headers: { Origin: source, 'Content-Type': 'application/json' },
    body: JSON.stringify({ adapter: 'codex', ...body }),
    signal: AbortSignal.timeout(15000),
  });
}

assert.equal((await request({ messages }, 'http://example.invalid')).status, 403);
assert.equal((await request({ messages: messages.slice(0, 3) })).status, 400);
const response = await request({ messages });
assert.equal(response.status, 200);
assert.deepEqual(await response.json(), { reply: '已收到：这次子任务（消息数 4）' });
