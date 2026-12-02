import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = dirname(fileURLToPath(import.meta.url));
const origin = 'https://github.com/j300653-bit/codex-demo.git';
const managed = process.argv.includes('--managed');
const checkout = managed ? join(base, 'checkout') : dirname(base);
const upstream = 'refs/remotes/origin/main';

function gitEnvironment() {
  const env = { ...process.env };
  if (process.platform !== 'win32' || env.HTTPS_PROXY || env.HTTP_PROXY || env.ALL_PROXY) return env;
  const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
  try {
    const query = name => execFileSync('reg.exe', ['query', key, '/v', name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    if (!/REG_DWORD\s+0x1\b/i.test(query('ProxyEnable'))) return env;
    const configured = query('ProxyServer').match(/REG_SZ\s+([^\r\n]+)/i)?.[1].trim() || '';
    const entries = configured.split(';');
    const selected = entries.find(entry => entry.startsWith('https=')) || entries[0];
    const address = selected.replace(/^(https?|socks)=/i, '');
    if (/^(127\.0\.0\.1|localhost):\d{1,5}$/i.test(address)) {
      env.HTTPS_PROXY = `http://${address}`;
      env.HTTP_PROXY = env.HTTPS_PROXY;
    }
  } catch { /* Git can still use its normal network settings. */ }
  return env;
}

const gitEnv = gitEnvironment();

function git(args, cwd = checkout) {
  return execFileSync('git', args, { cwd, env: gitEnv, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

function gitInteractive(args, cwd = checkout) {
  const result = spawnSync('git', args, { cwd, env: gitEnv, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Git 同步失败。请检查网络或 GitHub 登录。');
}

try {
  if (managed && !existsSync(join(checkout, '.git'))) {
    console.log('首次启动，正在从私有 GitHub 仓库下载面板。Git 可能打开登录窗口。');
    gitInteractive(['clone', '--single-branch', '--branch', 'main', origin, checkout], base);
  }
  if (git(['config', '--get', 'remote.origin.url']) !== origin || git(['branch', '--show-current']) !== 'main') {
    throw new Error('请从 j300653-bit/codex-demo 的 main 分支启动。');
  }
  if (git(['status', '--porcelain', '--untracked-files=no'])) {
    throw new Error('本机有尚未提交的改动。请先提交或暂存它们，再启动同步。');
  }
  console.log('正在同步 GitHub main…');
  gitInteractive(['fetch', '--no-tags', 'origin', `+refs/heads/main:${upstream}`]);
  gitInteractive(['merge', '--ff-only', upstream]);
  const revision = git(['rev-parse', 'HEAD']);
  if (revision !== git(['rev-parse', upstream])) {
    throw new Error('本机还有 GitHub 上不存在的提交。请先处理这些提交，再启动面板。');
  }
  console.log(`已同步 GitHub main ${revision.slice(0, 12)}`);
  if (!process.argv.includes('--sync-only')) {
    const panel = join(checkout, 'panel');
    const env = { ...process.env };
    if (managed) env.AGENT_LAB_HISTORY_DIR = join(base, 'history');
    const result = spawnSync(process.execPath, [join(panel, 'server.mjs'), '--open'], { cwd: panel, stdio: 'inherit', env });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
} catch (error) {
  console.error(`面板未启动。${error.message}`);
  process.exitCode = 1;
}
