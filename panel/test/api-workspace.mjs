import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chat } from '../chat.mjs';

const messages = [{ role: 'system', content: '审阅' }, { role: 'user', content: '第一问' },
  { role: 'assistant', content: '首答' }, { role: 'user', content: '追问' }];
let received;
const provider = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  received = { token: req.headers.authorization, data: JSON.parse(body) };
  if (req.url === '/reject') res.writeHead(401).end();
  else res.end(JSON.stringify({ choices: [{ message: { content: '审阅结果' } }] }));
});
provider.listen(0, '127.0.0.1');
await once(provider, 'listening');
try {
  const endpoint = 'http://127.0.0.1:' + provider.address().port;
  const request = { endpoint, model: 'fixture', key: 'test-key', messages };
  assert.deepEqual(await chat(request), [200, { reply: '审阅结果' }]);
  assert.deepEqual(received, { token: 'Bearer test-key', data: { model: 'fixture', messages, stream: false } });
  assert.equal((await chat({ ...request, endpoint: endpoint + '/reject' }))[0], 502);
  assert.equal((await chat({ ...request, endpoint: 'http://example.com' }))[0], 400);
} finally { provider.close(); }
