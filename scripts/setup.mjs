// 星次元 · 一键环境准备脚本
// 用法：node scripts/setup.mjs  或  npm run setup
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';

function run(cmd, args, cwd) {
  console.log(`\n> ${cmd} ${args.join(' ')}  (${path.relative(ROOT, cwd) || '.'})`);
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: isWin });
  if (r.status !== 0) {
    console.error(`命令执行失败：${cmd} ${args.join(' ')}`);
    process.exit(r.status || 1);
  }
}

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) {
  console.error(`需要 Node.js 22.5 及以上版本（当前 ${process.versions.node}），请升级后重试。`);
  process.exit(1);
}

console.log('==============================================');
console.log('  星次元 · AI 电商智能体驾驶舱 — 环境准备');
console.log('==============================================');
console.log(`Node.js ${process.versions.node}  ✓`);

if (!fs.existsSync(path.join(ROOT, 'node_modules'))) {
  run(npm, ['install'], ROOT);
} else {
  console.log('后端依赖已安装 ✓');
}

const webDir = path.join(ROOT, 'web');
if (!fs.existsSync(path.join(webDir, 'node_modules'))) {
  run(npm, ['install'], webDir);
} else {
  console.log('前端依赖已安装 ✓');
}

console.log('\n开始构建前端页面…');
run(npm, ['run', 'build'], webDir);

console.log('\n==============================================');
console.log('  环境准备完成！运行 npm start 或双击 start.bat 启动');
console.log('==============================================');
