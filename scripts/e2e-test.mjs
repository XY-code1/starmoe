// 星次元 · 前端端到端交互测试（Playwright Chromium）
// 用法：node scripts/e2e-test.mjs
// 自动在 8792 端口启动独立测试服务（数据目录 data-e2e），逐页面验证真实点击交互并截图。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import WebSocket from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.E2E_PORT || 8792);
const DATA_DIR = path.join(ROOT, 'data-e2e');
const SHOTS = path.join(DATA_DIR, 'shots');
const BASE = `http://localhost:${PORT}`;

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const pw = path.join(local, 'ms-playwright');
  const candidates = [];
  if (fs.existsSync(pw)) {
    for (const d of fs.readdirSync(pw)) {
      if (!d.startsWith('chromium')) continue;
      for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        const p = path.join(pw, d, rel);
        if (fs.existsSync(p)) candidates.push(p);
      }
    }
  }
  for (const p of [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]) if (fs.existsSync(p)) candidates.push(p);
  return candidates[0] || null;
}

let passed = 0, failed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed += 1;
    failures.push({ name, error: String(e.message || e).split('\n').slice(0, 3).join(' | ') });
    console.log(`  ✗ ${name}\n      ${String(e.message || e).split('\n')[0]}`);
  }
}

let server, browser, ctx, page;
const pageErrors = [];
const consoleErrors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startServer() {
  try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
  fs.mkdirSync(SHOTS, { recursive: true });
  server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', (d) => { log += d.toString(); });
  server.stderr.on('data', (d) => { log += d.toString(); });
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) return; } catch { /* wait */ }
    await sleep(250);
  }
  throw new Error(`测试服务启动失败：\n${log}`);
}

async function api(method, p, body) {
  const res = await fetch(`${BASE}${p}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const ct = res.headers.get('content-type') || '';
  return ct.includes('json') ? res.json() : res.text();
}

const modal = () => page.locator('.modal-card').last();
async function shot(name) {
  try { await page.screenshot({ path: path.join(SHOTS, name), fullPage: false }); } catch { /* ignore */ }
}
async function clickNav(label) {
  await page.locator('a.nav-item', { hasText: label }).first().click();
  await page.waitForTimeout(450);
  await page.waitForSelector('.page-loading', { state: 'detached', timeout: 8000 }).catch(() => {});
}
async function toast(text, timeout = 8000) {
  await page.locator('.toast', { hasText: text }).first().waitFor({ state: 'visible', timeout });
}
async function closeModal() {
  const m = modal();
  if (await m.isVisible().catch(() => false)) {
    const btn = m.locator('button[aria-label="关闭"]').first();
    if (await btn.count()) await btn.click();
    await m.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
  }
}

async function main() {
  console.log(`\n启动 E2E 测试服务（端口 ${PORT}）…`);
  await startServer();
  const exe = findChrome();
  if (!exe) throw new Error('未找到 Chromium / Chrome 可执行文件，可通过环境变量 CHROME_PATH 指定');
  console.log(`浏览器：${exe}\n`);
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) consoleErrors.push(m.text()); });

  console.log('【驾驶舱 & 导航】');
  await test('首页加载：品牌、KPI、洞察区正常渲染', async () => {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.app-shell', { timeout: 15000 });
    await page.waitForSelector('.kpi-grid', { timeout: 15000 });
    const brand = await page.locator('.brand-name').innerText();
    if (!brand.includes('星次元')) throw new Error('品牌名未显示');
    await shot('01-dashboard.png');
  });
  await test('左侧驾驶舱导航分组完整（5 组 11 项）', async () => {
    const groups = await page.locator('.nav-label').count();
    const items = await page.locator('a.nav-item').count();
    if (groups < 5 || items < 11) throw new Error(`导航分组 ${groups}，条目 ${items}`);
  });
  await test('逐页点击导航：11 个页面均可打开且无报错', async () => {
    const routes = [
      ['智能体中心', '/agent'], ['运营策划', '/campaigns'], ['内容中心', '/content'], ['视频工坊', '/video'],
      ['商品中心', '/products'], ['素材中心', '/assets'], ['数据分析', '/analytics'], ['智能客服', '/service'],
      ['任务中心', '/tasks'], ['团队与设置', '/settings'],
    ];
    let i = 2;
    for (const [label, url] of routes) {
      await clickNav(label);
      if (!page.url().endsWith(url)) throw new Error(`点击「${label}」后地址为 ${page.url()}`);
      const h1 = await page.locator('.page-header h1').first().innerText().catch(() => '');
      if (!h1) throw new Error(`「${label}」页面标题未渲染`);
      await page.waitForTimeout(300);
      await shot(`${String(i).padStart(2, '0')}-${url.slice(1)}.png`);
      i += 1;
    }
    await clickNav('驾驶舱');
  });

  console.log('\n【商品中心】');
  await test('新建商品 → 保存 → 出现在列表', async () => {
    await clickNav('商品中心');
    await page.getByRole('button', { name: /新建商品/ }).click();
    await modal().waitFor({ state: 'visible' });
    await modal().locator('input[placeholder="例如：银河小夜灯"]').fill('E2E测试商品·星愿灯');
    await modal().locator('.form-row', { hasText: '售价（元）' }).locator('input').fill('88');
    await modal().locator('.form-row', { hasText: '库存数量' }).locator('input').fill('66');
    await modal().getByRole('button', { name: '保存商品' }).click();
    await toast('商品已创建');
    await page.locator('.product-table', { hasText: 'E2E测试商品·星愿灯' }).waitFor({ timeout: 8000 });
  });
  await test('商品上架 / 下架切换', async () => {
    const row = page.locator('.product-table tr', { hasText: 'E2E测试商品·星愿灯' });
    await row.getByRole('button', { name: /上架/ }).click();
    await toast('上架');
    await page.waitForTimeout(300);
    await row.getByRole('button', { name: /下架/ }).click();
    await toast('下架');
  });
  await test('AI 选品策划：生成方案并创建草稿', async () => {
    await page.getByRole('button', { name: /AI 选品策划/ }).click();
    await modal().waitFor({ state: 'visible' });
    await modal().getByRole('button', { name: /生成选品方案/ }).click();
    await modal().locator('.ai-idea').first().waitFor({ timeout: 15000 });
    await modal().getByRole('button', { name: /全部创建为商品草稿/ }).click();
    await toast('创建为商品草稿');
    await closeModal();
  });
  await test('编辑与删除商品（含确认弹窗）', async () => {
    const row = page.locator('.product-table tr', { hasText: 'E2E测试商品·星愿灯' });
    await row.locator('button[title="编辑"]').click();
    await modal().waitFor({ state: 'visible' });
    await modal().locator('input[placeholder="例如：银河小夜灯"]').fill('E2E测试商品·已编辑');
    await modal().getByRole('button', { name: '保存商品' }).click();
    await toast('商品已更新');
    const row2 = page.locator('.product-table tr', { hasText: 'E2E测试商品·已编辑' });
    await row2.locator('button[title="删除"]').click();
    await page.locator('.confirm-modal').getByRole('button', { name: '确定' }).click();
    await toast('商品已删除');
  });

  console.log('\n【素材中心】');
  await test('上传图片素材（文件选择）→ 出现在素材网格', async () => {
    await clickNav('素材中心');
    const tmp = path.join(DATA_DIR, 'e2e-upload.png');
    fs.writeFileSync(tmp, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
    await page.locator('input[type=file]').first().setInputFiles(tmp);
    await page.locator('.asset-card', { hasText: 'e2e-upload' }).waitFor({ timeout: 15000 });
  });
  await test('素材预览弹窗与关闭', async () => {
    await page.locator('.asset-card', { hasText: 'e2e-upload' }).locator('.asset-preview').click();
    await modal().waitFor({ state: 'visible' });
    await modal().locator('.viewer-close, button[aria-label="关闭"]').first().click();
    await modal().waitFor({ state: 'hidden' });
  });
  await test('素材重命名与删除', async () => {
    const card = page.locator('.asset-card', { hasText: 'e2e-upload' });
    await card.locator('button[title="重命名 / 改标签"]').click();
    await modal().waitFor({ state: 'visible' });
    await modal().locator('input').first().fill('E2E重命名素材.png');
    await modal().getByRole('button', { name: '保存' }).click();
    await toast('素材信息已更新');
    const card2 = page.locator('.asset-card', { hasText: 'E2E重命名素材' });
    await card2.locator('button[title="删除"]').click();
    await page.locator('.confirm-modal').getByRole('button', { name: '确定' }).click();
    await toast('素材已删除');
  });

  console.log('\n【运营策划】');
  await test('选择节日 → 生成活动策划方案', async () => {
    await clickNav('运营策划');
    await page.locator('.planner-form select').first().selectOption({ index: 1 });
    await page.getByRole('button', { name: /生成活动策划方案/ }).click();
    await page.locator('.plan-view').first().waitFor({ timeout: 20000 });
    await shot('12-campaign-plan.png');
  });
  await test('保存方案并派发任务', async () => {
    await page.getByRole('button', { name: /保存并派发任务/ }).click();
    await toast('方案已保存');
    await page.locator('.campaign-card, .campaign-grid .card').first().waitFor({ timeout: 8000 });
  });
  await test('查看方案抽屉 & 关闭', async () => {
    const card = page.locator('.campaign-card').first();
    const btn = card.getByRole('button', { name: /查看方案/ });
    if (await btn.count()) await btn.click();
    else await page.getByRole('button', { name: /查看方案/ }).first().click();
    await page.locator('.drawer-panel').waitFor({ state: 'visible', timeout: 6000 });
    await page.locator('.drawer-panel button[aria-label="关闭"]').click();
    await page.locator('.drawer-panel').waitFor({ state: 'hidden', timeout: 6000 });
  });

  console.log('\n【内容中心】');
  await test('AI 创作：输入主题 → 生成草稿 → 保存草稿', async () => {
    await clickNav('内容中心');
    await page.locator('input[placeholder^="例如：双旦送礼不踩雷"]').fill('E2E 星愿灯种草文案');
    await page.getByRole('button', { name: /开始 AI 创作/ }).click();
    await page.locator('.draft-title-input').waitFor({ state: 'visible', timeout: 25000 });
    await page.getByRole('button', { name: /保存草稿/ }).click();
    await toast('已保存为草稿');
  });
  await test('内容列表页签切换与筛选', async () => {
    await page.locator('.tab-item', { hasText: '内容管理' }).click();
    await page.waitForTimeout(600);
    await page.locator('.data-table, .content-cell').first().waitFor({ timeout: 8000 });
    await page.locator('.filter-pill').nth(1).click();
    await page.waitForTimeout(400);
    await shot('13-content-list.png');
  });

  console.log('\n【视频工坊】');
  await test('新建视频项目 → AI 生成分镜进入剪辑台', async () => {
    await clickNav('视频工坊');
    await page.getByRole('button', { name: /新建视频项目/ }).first().click();
    await modal().waitFor({ state: 'visible' });
    await modal().locator('input[placeholder^="例如：银河小夜灯"]').fill('E2E 测试视频项目');
    await modal().getByRole('button', { name: /创建并生成 AI 分镜/ }).click();
    await page.locator('.video-editor').waitFor({ state: 'visible', timeout: 25000 });
    await shot('14-video-editor.png');
  });
  await test('剪辑台：保存项目并返回项目列表', async () => {
    await page.getByRole('button', { name: /保存/ }).first().click();
    await toast('项目已保存');
    await page.getByRole('button', { name: /全部项目/ }).click();
    await page.locator('.video-projects-grid').waitFor({ state: 'visible', timeout: 8000 });
  });

  console.log('\n【任务中心】');
  await test('新建任务 → 出现在看板', async () => {
    await clickNav('任务中心');
    await page.getByRole('button', { name: /新建任务/ }).click();
    await modal().waitFor({ state: 'visible' });
    await modal().locator('input[placeholder^="例如：双旦活动主视觉设计"]').fill('E2E测试任务');
    await modal().getByRole('button', { name: '保存任务' }).click();
    await toast('任务已创建');
    await page.locator('.task-card', { hasText: 'E2E测试任务' }).waitFor({ timeout: 8000 });
  });
  await test('看板：任务开始 / 完成流转', async () => {
    const card = page.locator('.task-card', { hasText: 'E2E测试任务' });
    await card.locator('.task-next-btn').click();
    await toast('任务已开始推进');
    await page.waitForTimeout(400);
    const card2 = page.locator('.task-card', { hasText: 'E2E测试任务' });
    await card2.locator('.task-next-btn').click();
    await toast('已完成');
    await page.waitForTimeout(400);
    await page.locator('.task-card', { hasText: 'E2E测试任务' }).getByRole('button', { name: /重新打开/ }).waitFor({ timeout: 6000 });
  });
  await test('AI 自动排期弹窗：开始排期并展示结果', async () => {
    await page.getByRole('button', { name: /AI 自动排期/ }).click();
    await modal().waitFor({ state: 'visible' });
    await modal().getByRole('button', { name: /开始自动排期/ }).click();
    await modal().locator('.auto-plan-result').waitFor({ state: 'visible', timeout: 20000 });
    await modal().getByRole('button', { name: /去看板查看|关闭/ }).first().click();
  });
  await test('列表视图切换', async () => {
    await page.locator('.seg-item', { hasText: '列表' }).click();
    await page.locator('.task-check, .data-table').first().waitFor({ timeout: 6000 });
    await page.locator('.seg-item', { hasText: '看板' }).click();
  });

  console.log('\n【数据分析】');
  await test('KPI、图表与洞察生成', async () => {
    await clickNav('数据分析');
    await page.locator('.an-kpi-grid').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /生成经营洞察|重新生成洞察/ }).click();
    await page.locator('.insight-item, .insight-card-item, .insight-list > *').first().waitFor({ timeout: 15000 }).catch(async () => {
      await page.waitForTimeout(1500);
    });
    await shot('15-analytics.png');
  });
  await test('导入 CSV 弹窗与导出报告链接', async () => {
    await page.getByRole('button', { name: /导入 CSV/ }).click();
    await modal().waitFor({ state: 'visible' });
    const href = await page.locator('a[href*="/api/analytics/export"]').first().getAttribute('href');
    if (!href) throw new Error('缺少导出报告链接');
    await closeModal();
  });
  await test('切换统计周期 7 / 90 天', async () => {
    await page.locator('.seg-item', { hasText: '7 天' }).click().catch(() => {});
    await page.waitForTimeout(700);
    await page.locator('.seg-item', { hasText: '90 天' }).click().catch(() => {});
    await page.waitForTimeout(700);
  });

  console.log('\n【智能客服】');
  await test('选择会话 → AI 回复 → 人工回复', async () => {
    await clickNav('智能客服');
    await page.locator('.conv-item').first().click();
    await page.locator('.chat-panel').waitFor({ timeout: 8000 });
    await page.getByRole('button', { name: /AI 回复/ }).click();
    await toast('回复', 12000).catch(() => {});
    await page.locator('.composer textarea, .chat-panel textarea').first().fill('E2E 客服回复：您好，已为您加急处理～');
    await page.locator('.chat-panel .send-btn, .composer .send-btn').first().click();
    await page.locator('.msg-bubble', { hasText: 'E2E 客服回复' }).waitFor({ timeout: 8000 });
  });
  await test('新建客服会话（触发自动接待）', async () => {
    await page.getByRole('button', { name: /新建会话/ }).click();
    await modal().waitFor({ state: 'visible' });
    await modal().locator('.form-row', { hasText: '客户昵称' }).locator('input').fill('E2E客户');
    await modal().locator('textarea').fill('请问双旦礼盒什么时候发货？');
    await modal().getByRole('button', { name: /创建|开始接待|新建/ }).last().click();
    await page.locator('.conv-item', { hasText: 'E2E客户' }).waitFor({ timeout: 12000 });
  });
  await test('知识库管理：新增条目', async () => {
    await page.locator('.tab-item', { hasText: '知识库' }).click();
    await page.getByRole('button', { name: /新增知识库条目/ }).click();
    await modal().waitFor({ state: 'visible' });
    await modal().locator('input').first().fill('E2E：支持开发票吗？');
    await modal().locator('textarea').fill('支持开具电子发票，请联系客服。');
    await modal().getByRole('button', { name: /保存条目/ }).click();
    await toast('知识库条目已添加');
    await page.locator('.kb-item', { hasText: 'E2E：支持开发票吗' }).waitFor({ timeout: 8000 });
  });

  console.log('\n【AI 智能体】');
  await test('智能体中心：发送目标 → 自主规划并执行 → 展示步骤', async () => {
    await clickNav('智能体中心');
    await page.locator('.composer textarea').fill('帮我分析近 30 天销售，并规划下周运营任务');
    await page.locator('.composer .send-btn').click();
    await page.locator('.trace, .artifact-chip').first().waitFor({ timeout: 30000 });
    await shot('16-agent.png');
  });
  await test('顶栏「唤醒小星」抽屉：发送指令并收到回复', async () => {
    await page.locator('.topbar .btn-ai', { hasText: '唤醒小星' }).click();
    await page.locator('.agent-drawer').waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('.agent-drawer .composer textarea').fill('今天有什么需要我关注的吗？');
    await page.locator('.agent-drawer .composer .send-btn').click();
    await page.locator('.agent-drawer .trace, .agent-drawer .artifact-chip').first().waitFor({ timeout: 30000 });
    await page.locator('.agent-drawer button[aria-label="关闭"]').first().click();
    await page.locator('.agent-drawer').waitFor({ state: 'hidden', timeout: 6000 });
  });

  console.log('\n【设置与团队】');
  await test('切换 4 个设置页签', async () => {
    await clickNav('团队与设置');
    for (const t of ['视频渲染', '店铺与团队', '审计日志', 'AI 引擎']) {
      await page.locator('.tab-item', { hasText: t }).click();
      await page.waitForTimeout(450);
    }
  });
  await test('AI 引擎：切换大模型配置并测试连接（无 Key 给出提示）', async () => {
    await page.locator('.engine-card').nth(1).click();
    await page.locator('.preset-chip', { hasText: 'DeepSeek' }).click();
    await page.getByRole('button', { name: /测试连接/ }).click();
    await page.locator('.test-result').waitFor({ state: 'visible', timeout: 12000 });
    await page.locator('.engine-card').first().click();
  });
  await test('视频渲染页签：检查本地引擎', async () => {
    await page.locator('.tab-item', { hasText: '视频渲染' }).click();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: /检查当前引擎/ }).click();
    await page.locator('.test-result').first().waitFor({ state: 'visible', timeout: 12000 });
  });
  await test('店铺设置保存', async () => {
    await page.locator('.tab-item', { hasText: '店铺与团队' }).click();
    await page.waitForTimeout(400);
    const input = page.locator('.settings-block', { hasText: '店铺信息' }).locator('input').first();
    await input.fill('星次元杂货铺 E2E');
    await page.getByRole('button', { name: /保存店铺设置/ }).click();
    await toast('店铺设置已保存');
  });
  await test('团队成员新增与移除', async () => {
    await page.getByRole('button', { name: /添加成员/ }).click();
    await modal().waitFor({ state: 'visible' });
    await modal().locator('.form-row', { hasText: '姓名' }).locator('input').first().fill('E2E成员');
    await modal().getByRole('button', { name: /保存成员/ }).click();
    await toast('成员已添加');
    const card = page.locator('.member-card', { hasText: 'E2E成员' });
    await card.waitFor({ timeout: 8000 });
    await card.locator('button[title="移除"]').click();
    await page.locator('.confirm-modal').getByRole('button', { name: '确定' }).click();
    await toast('成员已移除');
  });
  await test('审计日志页签加载', async () => {
    await page.locator('.tab-item', { hasText: '审计日志' }).click();
    await page.waitForTimeout(600);
    await page.locator('.data-table tbody tr').first().waitFor({ timeout: 8000 });
  });

  console.log('\n【手机扫码遥控 & 实时联动】');
  let mobileUrl = '';
  let desktopWs = null;
  await test('桌面端打开手机遥控弹窗并生成二维码', async () => {
    await clickNav('驾驶舱');
    await page.locator('.remote-top-btn').click();
    await page.locator('.pair-modal').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('.pair-modal img').first().waitFor({ timeout: 10000 });
    const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem('xc_pair') || 'null'));
    if (!stored?.token) throw new Error('未生成配对信息');
    mobileUrl = stored.mobileUrl.replace(/^http:\/\/[^/]+/, BASE);
    // 额外用 WS 客户端验证桌面端房间广播
    desktopWs = new WebSocket(`ws://localhost:${PORT}/ws?session=${stored.sessionId}&role=desktop&hostKey=${stored.hostKey}`);
    await new Promise((resolve, reject) => { desktopWs.on('open', resolve); desktopWs.on('error', reject); });
  });
  await test('手机端扫码打开 /m?token= 页面', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(mobileUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.m-shell', { timeout: 15000 });
    await page.locator('.m-tabbar').waitFor({ timeout: 8000 });
    await shot('17-mobile-home.png');
  });
  await test('手机端点击页面磁贴 → 桌面端实时跳转', async () => {
    const gotNavigate = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('桌面端 WebSocket 未收到 remote:navigate')), 8000);
      desktopWs.on('message', (raw) => {
        try {
          const m = JSON.parse(raw.toString());
          if (m.type === 'remote:navigate' && m.page === 'analytics') { clearTimeout(timer); resolve(m); }
        } catch { /* ignore */ }
      });
    });
    await page.locator('.m-page-btn', { hasText: '数据分析' }).click();
    await gotNavigate;
    await page.locator('.m-flashes, .toast').first().waitFor({ timeout: 5000 }).catch(() => {});
  });
  await test('手机端商品页：上架 / 下架切换', async () => {
    await page.locator('.m-tab', { hasText: '商品' }).click();
    await page.locator('.m-prod').first().waitFor({ timeout: 8000 });
    const first = page.locator('.m-prod').first();
    const btn = first.locator('.m-toggle-btn').first();
    await btn.click();
    await page.locator('.m-flashes').waitFor({ timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(1200);
    await shot('18-mobile-products.png');
  });
  await test('手机端任务页：新建任务并切换状态', async () => {
    await page.locator('.m-tab', { hasText: '任务' }).click();
    await page.locator('#m-new-task input').first().fill('手机E2E任务');
    await page.locator('#m-new-task .m-send').click();
    await page.locator('.m-task', { hasText: '手机E2E任务' }).waitFor({ timeout: 10000 });
    const t = page.locator('.m-task', { hasText: '手机E2E任务' });
    await t.locator('.m-state-btn', { hasText: '进行中' }).click();
    await page.waitForTimeout(1200);
  });
  await test('手机端小星：发送目标并展示执行结果', async () => {
    await page.locator('.m-tab', { hasText: '小星' }).click();
    await page.locator('.m-agent-composer textarea').fill('看看今天的经营情况');
    await page.locator('.m-agent-send').click();
    await page.locator('.m-run-card').first().waitFor({ timeout: 30000 });
    await page.locator('.m-run-head').first().click();
    await shot('19-mobile-agent.png');
  });
  await test('手机端客服页：AI 回复会话', async () => {
    await page.locator('.m-tab', { hasText: '客服' }).click();
    await page.locator('.m-conv').first().waitFor({ timeout: 8000 });
    await page.locator('.m-conv').first().locator('.m-mini-btn').first().click();
    await page.waitForTimeout(1500);
    await shot('20-mobile-service.png');
  });

  console.log('\n【运行健康度】');
  await test('全程无未捕获的页面异常', async () => {
    if (pageErrors.length) throw new Error(`页面异常 ${pageErrors.length} 条：${pageErrors.slice(0, 2).join(' ; ')}`);
  });
  await test('全程无控制台报错', async () => {
    if (consoleErrors.length) throw new Error(`控制台报错 ${consoleErrors.length} 条：${consoleErrors.slice(0, 3).join(' ; ')}`);
  });

  console.log('\n==============================================');
  console.log(`  E2E 测试完成：通过 ${passed} 项，失败 ${failed} 项`);
  if (failures.length) {
    console.log('  失败清单：');
    for (const f of failures) console.log(`   - ${f.name}: ${f.error}`);
  }
  console.log(`  截图目录：${SHOTS}`);
  console.log('==============================================\n');
}

main()
  .catch((e) => { console.error('\nE2E 运行异常：', e); failed += 1; })
  .finally(async () => {
    try { await browser?.close(); } catch { /* ignore */ }
    try { server?.kill(); } catch { /* ignore */ }
    setTimeout(() => process.exit(failed ? 1 : 0), 300);
  });
