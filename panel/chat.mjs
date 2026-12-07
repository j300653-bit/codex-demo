// Invoked only after the local server has verified Host, Origin and JSON content type.
export async function chat(input) {
  const invalid = message => [400, { error: message }];
  const { endpoint, model, key = '', messages } = input ?? {};
  let url;
  try { url = new URL(endpoint); } catch { return invalid('请填写完整 API 地址。'); }
  const local = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname);
  if (url.username || url.password || url.hash || !(url.protocol === 'https:' || local && url.protocol === 'http:')) {
    return invalid('API 地址须使用 HTTPS，本机地址也可使用 HTTP。');
  }
  if (typeof model !== 'string' || !model.trim() || typeof key !== 'string' || /[\r\n]/.test(key) ||
      !Array.isArray(messages) || !messages.length || !messages.every(m => m &&
        ['user', 'assistant', 'system'].includes(m.role) && typeof m.content === 'string')) {
    return invalid('请检查模型和消息格式。');
  }
  try {
    const result = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120000),
      headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
      body: JSON.stringify({ model, messages, stream: false }),
    });
    if (!result.ok) {
      await result.body?.cancel();
      return [502, { error: 'API 返回 HTTP ' + result.status + '，请检查地址、密钥、模型和额度。' }];
    }
    const reply = (await result.json()).choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) return [502, { error: 'API 没有返回 Chat Completions 文本。' }];
    return [200, { reply }];
  } catch {
    return [502, { error: '连接 API 失败，请检查服务地址、网络或超时。' }];
  }
}
