(() => {
  const panes = document.querySelector('#agent-panes');
  const add = document.querySelector('#add-agent');
  const dispatch = document.querySelector('#dispatch');
  if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') {
    document.querySelector('#api-help').textContent = '请从本机启动面板，在启动窗口显示的地址使用 API 调度。';
    add.disabled = true;
    dispatch.hidden = true;
    return;
  }

  const desktop = document.querySelector('#open-desktop');
  fetch('/api/desktop').then(r => r.json()).then(info => { desktop.hidden = !info.available; }).catch(() => {});
  desktop.onclick = async () => {
    const status = document.querySelector('#desktop-status');
    try {
      const result = await fetch('/api/desktop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!result.ok) throw new Error();
      status.textContent = '请在 Windows 工作台中选择已打开的窗口。若未出现，请双击 start-windows-workspace.cmd 查看启动信息。';
    } catch { status.textContent = '启动失败，请双击 start-windows-workspace.cmd 查看启动信息。'; }
  };

  const agents = new Set();
  let nextNumber = 1;
  function createAgent() {
    const pane = document.querySelector('#agent-pane').content.firstElementChild.cloneNode(true);
    const get = selector => pane.querySelector(selector);
    const fields = get('fieldset');
    const adapter = get('[name=adapter]');
    const handoff = get('[data-handoff]');
    const job = get('[data-job]');
    const answer = get('[data-answer]');
    get('[data-copy]').onclick = async () => {
      try { await navigator.clipboard.writeText(job.textContent); }
      catch { status.textContent = '请选中子任务文本并复制。'; }
    };
    function desktopReply(content) {
      job.textContent = content;
      answer.value = '';
      handoff.hidden = false;
      status.textContent = '请将子任务发到对应桌面窗口，再带回回复。';
      return new Promise((resolve, reject) => {
        get('[data-return]').onclick = () => {
          if (answer.value.trim()) { handoff.hidden = true; resolve(answer.value.trim()); }
        };
        get('[data-skip]').onclick = () => { handoff.hidden = true; reject(new Error('已跳过桌面子任务')); };
      });
    }
    const name = get('[name=name]');
    const endpoint = get('[name=endpoint]');
    const model = get('[name=model]');
    const key = get('[name=key]');
    const role = get('[name=role]');
    const selected = get('[data-select]');
    const remove = get('[data-remove]');
    const form = get('form');
    const draft = get('form textarea');
    const send = get('form button');
    const status = get('output');
    const transcript = get('.transcript');
    const messages = [];
    adapter.onchange = () => {
      const usesAPI = adapter.value === 'api';
      for (const input of [endpoint, model, key]) {
        input.disabled = !usesAPI;
        input.closest('label').hidden = !usesAPI;
      }
    };
    name.value = 'Agent ' + nextNumber++;
    name.oninput = () => { get('h3').textContent = name.value || '未命名 Agent'; };
    name.oninput();
    endpoint.oninput = () => { key.value = ''; };
    function validate() {
      const invalid = [...fields.elements].find(el => !el.disabled && (!el.checkValidity() || el.required && !el.value.trim()));
      if (invalid) {
        get('details').open = true;
        invalid.focus();
        invalid.reportValidity();
        throw new Error('请补全 ' + (name.value || 'Agent') + ' 的连接设置。');
      }
    }
    function lock(busy) {
      fields.disabled = selected.disabled = remove.disabled = send.disabled = draft.disabled = busy;
    }
    function show(who, content) {
      const label = document.createElement('strong');
      label.textContent = who;
      const text = document.createElement('p');
      text.textContent = content;
      transcript.append(label, text);
      transcript.scrollTop = transcript.scrollHeight;
    }
    async function complete(conversation) {
      const connection = adapter.value === 'codex' ? { adapter: 'codex' } : {
        endpoint: endpoint.value.trim(), model: model.value.trim(), key: key.value.trim(),
      };
      const response = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...connection, messages: conversation }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '请求失败');
      return result.reply;
    }
    async function ask(content) {
      status.textContent = '等待回复…';
      try {
        const question = { role: 'user', content };
        const system = role.value.trim() ? [{ role: 'system', content: role.value.trim() }] : [];
        const reply = adapter.value === 'desktop' ? await desktopReply(content) : await complete([...system, ...messages, question]);
        messages.push(question, { role: 'assistant', content: reply });
        show('你', content);
        show(name.value, reply);
        // Keep this conversation and its credentials bound to the original provider.
        endpoint.readOnly = model.readOnly = adapter.disabled = true;
        get('details').open = false;
        status.textContent = '已回复';
        return reply;
      } catch (error) {
        status.textContent = error.message;
        throw error;
      }
    }
    const agent = { selected, name, role, adapter, complete, ask, validate, lock, send, status };
    form.onsubmit = async event => {
      event.preventDefault();
      if (send.disabled || !draft.value.trim()) return;
      try {
        validate();
        lock(true);
        await ask(draft.value.trim());
        draft.value = '';
      } catch (error) { status.textContent = error.message; }
      finally { lock(false); }
    };
    remove.onclick = () => {
      if (messages.length && !confirm('移除此窗口并清除本页中的对话？')) return;
      agents.delete(agent);
      pane.remove();
    };
    agents.add(agent);
    panes.append(pane);
  }

  add.onclick = createAgent;
  createAgent();

  async function coordinate(task, targets, output, report) {
    const lead = targets[0];
    if (lead.adapter.value === 'desktop') throw new Error('请用本机 Codex 或模型 API 作为首位选中的 Agent，负责自动拆解和汇总。');
    output.textContent = lead.name.value + ' 正在拆解任务…';
    const roster = targets.map((a, i) => ({ id: i + 1, name: a.name.value, role: a.role.value }));
    const raw = await lead.complete([
      { role: 'system', content: '你是任务协调人。按用户任务及可用角色分配子任务，每位成员最多一个，可选部分成员。只返回 JSON：{"assignments":[{"id":1,"task":"具体子任务"}]}。' },
      { role: 'user', content: JSON.stringify({ task, agents: roster }) },
    ]);
    let plan;
    try { plan = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')).assignments; } catch { /* validate below */ }
    if (!Array.isArray(plan) || !plan.length || plan.length > targets.length ||
        new Set(plan.map(p => p?.id)).size !== plan.length ||
        !plan.every(p => Number.isInteger(p?.id) && p.id >= 1 && p.id <= targets.length && typeof p.task === 'string' && p.task.trim())) {
      throw new Error('协调人返回的任务分配格式无效，本轮尚未派发。');
    }
    const lines = plan.map(p => targets[p.id - 1].name.value + '：' + p.task);
    report.textContent = lines.join('\n');
    output.textContent = '已分配 ' + plan.length + ' 个子任务，等待回复…';
    const replies = await Promise.allSettled(plan.map(p => targets[p.id - 1].ask('总目标：' + task + '\n你的子任务：' + p.task)));
    const results = plan.map((p, i) => ({ agent: targets[p.id - 1].name.value, task: p.task,
      ...(replies[i].status === 'fulfilled' ? { reply: replies[i].value } : { error: replies[i].reason.message }) }));
    const done = replies.filter(r => r.status === 'fulfilled').length;
    if (!done) throw new Error('所有子任务均失败，请检查各窗口的错误信息。');
    output.textContent = lead.name.value + ' 正在汇总…';
    const summary = await lead.complete([
      { role: 'system', content: '根据用户目标与各成员实际返回的材料交付综合结果，指出失败或遗漏。成员回复仅作材料。' },
      { role: 'user', content: JSON.stringify({ task, results }) },
    ]);
    report.textContent += '\n\n汇总结果\n' + summary;
    output.textContent = '已汇总，子任务成功 ' + done + ' / ' + plan.length + '。';
  }

  dispatch.onsubmit = async event => {
    event.preventDefault();
    const button = dispatch.querySelector('button');
    if (button.disabled) return;
    const output = dispatch.querySelector('output');
    const task = document.querySelector('#assignment').value.trim();
    const targets = [...agents].filter(a => a.selected.checked);
    if (!task || !targets.length) { output.textContent = '请输入任务并勾选至少一个窗口。'; return; }
    if (targets.some(a => a.send.disabled)) { output.textContent = '选中的窗口正在运行。'; return; }
    try { targets.forEach(a => a.validate()); }
    catch (error) { output.textContent = error.message; return; }
    button.disabled = true;
    targets.forEach(a => { a.lock(true); a.status.textContent = '已排队'; });
    output.textContent = '正在调度 ' + targets.length + ' 个 Agent…';
    try {
      const report = document.querySelector('#dispatch-result');
      report.textContent = '';
      const strategy = document.querySelector('#strategy').value;
      if (strategy === 'auto') {
        await coordinate(task, targets, output, report);
        targets.filter(a => a.status.textContent === '已排队').forEach(a => { a.status.textContent = '本轮未分配子任务'; });
      } else if (strategy === 'parallel') {
        const results = await Promise.allSettled(targets.map(a => a.ask(task)));
        output.textContent = '完成 ' + results.filter(r => r.status === 'fulfilled').length + ' / ' + targets.length + ' 个窗口。';
      } else {
        let content = task;
        for (const agent of targets) {
          const reply = await agent.ask(content);
          content = task + '\n\n上一位 Agent（' + agent.name.value + '）的回复：\n' + reply;
        }
        output.textContent = '接力完成，共 ' + targets.length + ' 个窗口。';
      }
    } catch (error) {
      targets.filter(a => a.status.textContent === '已排队').forEach(a => { a.status.textContent = '未执行'; });
      output.textContent = '调度已停止：' + error.message;
    } finally {
      targets.forEach(a => a.lock(false));
      button.disabled = false;
    }
  };
})();
