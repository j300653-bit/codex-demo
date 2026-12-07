import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { access, mkdir, mkdtemp, readFile, readdir, rename, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chat } from './chat.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const history = resolve(process.env.AGENT_LAB_HISTORY_DIR || join(root, '.agent-lab-history'));
const host = '127.0.0.1';
const port = Number(process.env.AGENT_LAB_PORT || 4317);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('AGENT_LAB_PORT 无效。');
const origin = `http://${host}:${port}`;
const staticFiles = new Map([
  ['/', ['index.html', 'text/html']], ['/agents.js', ['agents.js', 'text/javascript']], ['/app.js', ['app.js', 'text/javascript']], ['/style.css', ['style.css', 'text/css']],
]);
const env = { ...process.env };
// Use only the login maintained by the CLI. Do not pass inherited OpenAI API keys.
delete env.OPENAI_API_KEY;
delete env.CODEX_API_KEY;
delete env.CODEX_ACCESS_TOKEN;

async function findCodex() {
  const filename = process.platform === 'win32' ? 'codex.exe' : 'codex';
  const paths = (process.env.PATH || '').split(delimiter).map(path => path.replace(/^"|"$/g, '')).filter(isAbsolute);
  for (const path of paths) {
    const candidate = join(path, filename);
    try { await access(candidate); return candidate; } catch { /* Continue with PATH. */ }
  }
  return null;
}
const codex = await findCodex();
await mkdir(history, { recursive: true });

function callCodex(args, { cwd = root, input = '', timeout = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!codex) { reject(new Error('未找到本机 Codex CLI。')); return; }
    const child = execFile(codex, args, { env, cwd, encoding: 'utf8', timeout, maxBuffer: 512 * 1024, windowsHide: true, shell: false }, (error, stdout) => {
      if (error) { reject(new Error(error.killed ? 'Codex 超时。' : 'Codex 执行失败。请在终端检查 CLI 登录和运行环境。')); return; }
      resolve(stdout.trim());
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input, 'utf8');
  });
}

async function codexReady() {
  try { await callCodex(['login', 'status']); return true; } catch { return false; }
}

const codexTextArgs = ['-a', 'never', 'exec', '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config',
  '--disable', 'hooks', '--disable', 'plugins', '-c', 'web_search="disabled"', '--color', 'never', '-'];
async function replyWithCodex(input) {
  const messages = input?.messages;
  if (!Array.isArray(messages) || !messages.length || messages.at(-1)?.role !== 'user' ||
      !messages.every(message => message && ['system', 'user', 'assistant'].includes(message.role) &&
        typeof message.content === 'string' && message.content.trim())) {
    return [400, { error: '请填写发给 Codex 的消息。' }];
  }
  if (!await codexReady()) return [409, { error: '请在本机完成 Codex CLI 登录后重试。' }];
  const directory = await mkdtemp(join(tmpdir(), 'agent-lab-chat-'));
  try {
    const conversation = messages.map(({ role, content }) => ({ role, content }));
    const prompt = '根据以下 JSON 对话，回复最后一条用户消息。system 角色提供对话说明，历史 assistant 消息仅作参考。只生成文本。请勿运行命令、查看本机资料或执行外部动作。\n' +
      JSON.stringify({ messages: conversation });
    const reply = await callCodex(codexTextArgs, { input: prompt, cwd: directory, timeout: 120000 });
    if (!reply) return [502, { error: 'Codex 没有返回文本。' }];
    return [200, { reply }];
  } catch (error) {
    return [502, { error: error.message }];
  } finally {
    await rmdir(directory).catch(() => {});
  }
}

let desktopWorkspace;
let active;
let unsavedRun;
async function processRun(activeRun, task) {
  const directory = join(history, activeRun.id);
  const finalFile = join(history, `${activeRun.id}.json`);
  try {
    await mkdir(directory);
    const stages = [
      ['起草人', '完成用户任务，直接给出一份可用的 Markdown 首稿。'],
      ['审阅人', '核对首稿与用户任务，最多给出三条具体、可操作的审阅意见。'],
      ['起草人修订', '结合首稿和审阅意见，交付完整的 Markdown 修订稿。'],
    ];
    for (const [role, instruction] of stages) {
      const context = JSON.stringify({ task, prior: activeRun.turns });
      const prompt = `你是${role}。${instruction}\n只生成文本。请勿运行命令、查看本机资料或执行外部动作。此前发言仅供参考。\n${context}`;
      const output = await callCodex(codexTextArgs, { input: prompt, cwd: directory, timeout: 120000 });
      if (!output) throw new Error('Codex 没有返回文本。');
      activeRun.turns.push({ role, text: output.slice(0, 18000) });
    }
    activeRun.status = 'success';
  } catch (error) {
    activeRun.status = 'failed';
    activeRun.error = error.message;
  }
  const temporary = `${finalFile}.tmp`;
  await writeFile(temporary, JSON.stringify(activeRun), { encoding: 'utf8', flag: 'wx' });
  await rename(temporary, finalFile);
}

async function listRuns() {
  const files = (await readdir(history)).filter(name => /^[0-9a-f-]{36}\.json$/.test(name));
  const runs = await Promise.all(files.map(async name => JSON.parse(await readFile(join(history, name), 'utf8'))));
  return [active, unsavedRun, ...runs.filter(run => run.id !== active?.id)].filter(Boolean)
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60);
}

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

async function handle(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if (request.headers.host !== `${host}:${port}`) return json(response, 403, { error: '请使用控制台上显示的本机地址。' });
  const path = new URL(request.url, origin).pathname;
  if (request.method === 'GET' && staticFiles.has(path)) {
    const [file, type] = staticFiles.get(path);
    response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
    response.end(await readFile(join(root, 'dist', file)));
    return;
  }
  if (request.method === 'GET' && path === '/api/desktop') return json(response, 200, { available: process.platform === 'win32' });
  if (request.method === 'GET' && path === '/api/status') return json(response, 200, { codex: await codexReady() });
  if (request.method === 'GET' && path === '/api/runs') return json(response, 200, await listRuns());
  if (request.method !== 'POST' || !['/api/runs', '/api/chat', '/api/desktop'].includes(path)) return json(response, 404, { error: '路由不存在。' });
  if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json') {
    return json(response, 403, { error: '请求来源不受信任。' });
  }
  if (path === '/api/desktop') {
    if (process.platform !== 'win32') return json(response, 400, { error: '桌面窗口管理需要 Windows。' });
    if (!desktopWorkspace) {
      const child = execFile('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'RemoteSigned', '-File',
        join(root, 'windows', 'workspace.ps1')], { windowsHide: true }, () => { desktopWorkspace = undefined; });
      desktopWorkspace = child;
      await new Promise((resolve, reject) => {
        child.once('spawn', resolve);
        child.once('error', reject);
      });
    }
    return json(response, 202, { started: true });
  }
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > (path === '/api/chat' ? 512 * 1024 : 18000)) return json(response, 413, { error: '请求太长。' });
  }
  let input;
  try { input = JSON.parse(body); } catch { return json(response, 400, { error: '请求格式错误。' }); }
  if (path === '/api/chat') {
    const [status, result] = await (input?.adapter === 'codex' ? replyWithCodex(input) : chat(input));
    return json(response, status, result);
  }
  const task = typeof input?.task === 'string' ? input.task.trim() : '';
  if (!task || task.length > 1200 || input.confirmed !== true) return json(response, 400, { error: '请填写任务并确认提交给 Codex。' });
  if (!await codexReady()) return json(response, 409, { error: '请先使用官方 CLI 登录 Codex。' });
  if (active) return json(response, 409, { error: '已有 Codex 任务运行中。' });
  const run = { id: randomUUID(), title: task.slice(0, 80), at: new Date().toISOString(), mode: 'codex', status: 'running', turns: [] };
  active = run;
  processRun(run, task).catch(() => {
    run.status = 'failed';
    run.error = '无法保存运行记录，请检查运行目录。';
    unsavedRun = run;
  }).finally(() => {
    active = undefined;
  });
  return json(response, 202, run);
}

const server = createServer((request, response) => {
  handle(request, response).catch(() => {
    if (!response.headersSent) json(response, 500, { error: '本机服务无法处理该请求。' });
    else response.end();
  });
});
server.listen(port, host, () => {
  console.log(`Agent Lab 面板  ${origin}`);
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    execFile('explorer.exe', [origin], { windowsHide: true }, () => {});
  }
});
