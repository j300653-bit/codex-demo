#!/usr/bin/env node
import assert from 'node:assert/strict';

if (process.argv.includes('login')) {
  console.log('Logged in (test fixture)');
} else {
  assert.ok(process.argv.includes('read-only'));
  assert.ok(process.argv.includes('--ignore-user-config'));
  assert.equal(process.env.OPENAI_API_KEY, undefined);
  assert.equal(process.env.CODEX_API_KEY, undefined);
  assert.equal(process.env.CODEX_ACCESS_TOKEN, undefined);
  let prompt = '';
  for await (const chunk of process.stdin) prompt += chunk;
  const { task, prior } = JSON.parse(prompt.slice(prompt.indexOf('\n{') + 1));
  assert.ok(task);
  assert.ok(prior.every(turn => turn.text.trim()));
  assert.ok(prior.length < 3);
  console.log(['# 首稿\n\n- 核对面板。', '请为检查补充验收条件。', '# 修订稿\n\n- 核对面板，验收：显示任务入口。'][prior.length]);
}
