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
  const { task, prior, messages } = JSON.parse(prompt.slice(prompt.indexOf('\n{') + 1));
  if (messages) {
    assert.ok(process.argv.includes('--ephemeral'));
    const last = messages.at(-1);
    assert.equal(last.role, 'user');
    assert.ok(messages.every(message => Object.keys(message).sort().join() === 'content,role'));
    if (messages[0].content.includes('你是任务协调人')) {
      const { agents } = JSON.parse(last.content);
      console.log(JSON.stringify({ assignments: agents.map(agent => ({ id: agent.id, task: '调研 ' + agent.name })) }));
    } else if (messages[0].content.includes('交付综合结果')) {
      const { results } = JSON.parse(last.content);
      console.log('汇总：' + results.map(result => result.reply).join('；'));
    } else {
      console.log('已收到：' + last.content + '（消息数 ' + messages.length + '）');
    }
    process.exit(0);
  }
  assert.ok(task);
  assert.ok(prior.every(turn => turn.text.trim()));
  assert.ok(prior.length < 3);
  console.log(['# 首稿\n\n- 核对面板。', '请为检查补充验收条件。', '# 修订稿\n\n- 核对面板，验收：显示任务入口。'][prior.length]);
}
