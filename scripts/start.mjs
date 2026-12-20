// 星次元 · 一键启动脚本
// 用法：node scripts/start.mjs [--no-open] [--build] [--port 11217]
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const PORT = Number(opt('--port', process.env.PORT || 11217));
const HOST = process.env.HOST || '0.0.0.0';
const env = { ...process.env, PORT: String(PORT), HOST };

function fail(msg) {
  console.error(`\n[启动失败] ${msg}\n`);
  process.exit(1);
}

/* 1. 检查 Node 版本 */
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) {
  fail(`需要 Node.js 22.5 及以上版本（当前 ${process.versions.node}）。`);
}

/* 2. 检查依赖 */
if (!fs.existsSync(path.join(ROOT, 'node_modules', 'express'))) {
  console.log('首次运行，正在安装后端依赖…');
  const r = spawnSync(npm, ['install'], { cwd: ROOT, stdio: 'inherit', shell: isWin });
  if (r.status !== 0) fail('后端依赖安装失败，请检查网络后重试。');
}
if (!fs.existsSync(path.join(ROOT, 'web', 'node_modules', 'vite'))) {
  console.log('首次运行，正在安装前端依赖…');
  const r = spawnSync(npm, ['install'], { cwd: path.join(ROOT, 'web'), stdio: 'inherit', shell: isWin });
  if (r.status !== 0) fail('前端依赖安装失败，请检查网络后重试。');
}

/* 3. 检查前端构建产物，缺失或指定 --build 时自动构建 */
const distIndex = path.join(ROOT, 'web', 'dist', 'index.html');
if (flag('--build') || !fs.existsSync(distIndex)) {
  console.log('正在构建前端页面（约 5 秒）…');
  const r = spawnSync(npm, ['run', 'build'], { cwd: path.join(ROOT, 'web'), stdio: 'inherit', shell: isWin });
  if (r.status !== 0 || !fs.existsSync(distIndex)) fail('前端构建失败，请查看上方日志。');
}

/* 4. 启动后端（同时托管前端页面） */
console.log('\n正在启动 星次元 · AI 电商智能体驾驶舱 …');
const child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.mjs')], {
  cwd: ROOT,
  env,
  stdio: 'inherit',
});

let opened = false;
function openBrowser(url) {
  try {
    if (isWin) spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
    else if (process.platform === 'darwin') spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
    else spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
  } catch { /* 打开浏览器失败不影响服务 */ }
}

/* 5. 健康检查，就绪后自动打开浏览器 */
const base = `http://localhost:${PORT}`;
let tries = 0;
const timer = setInterval(async () => {
  tries += 1;
  try {
    const res = await fetch(`${base}/api/health`);
    if (res.ok) {
      clearInterval(timer);
      if (!flag('--no-open') && !opened) {
        opened = true;
        openBrowser(base);
        console.log(`\n已自动打开浏览器：${base}\n（如未弹出，请手动复制到浏览器访问）`);
      }
    }
  } catch {
    if (tries > 60) {
      clearInterval(timer);
      console.log('\n服务启动超时，请查看上方日志。');
    }
  }
}, 500);

child.on('exit', (code) => {
  clearInterval(timer);
  process.exit(code ?? 0);
});
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    try { child.kill(); } catch { /* ignore */ }
    process.exit(0);
  });
}
