// 星次元 · 后端 API 全量冒烟测试
// 用法：node scripts/smoke-test.mjs   （会自动在 8791 端口启动一个使用独立数据目录的测试服务）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.TEST_PORT || 8791);
const DATA_DIR = path.join(ROOT, 'data-test');
const BASE = `http://localhost:${PORT}`;

let passed = 0, failed = 0;
const failures = [];
function ok(cond, msg) {
  if (!cond) throw new Error(msg || '断言失败');
}
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed += 1;
    failures.push({ name, error: e.message });
    console.log(`  ✗ ${name}\n      ${e.message}`);
  }
}

let server;
async function startServer() {
  try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
  server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', (d) => { log += d.toString(); });
  server.stderr.on('data', (d) => { log += d.toString(); });
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch { /* not ready */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`测试服务启动失败：\n${log}`);
}

async function api(method, p, body, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(`${BASE}${p}`, { method, headers, body: payload });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : await res.text();
  if (!res.ok && !opts.allowError) {
    const err = new Error(`${method} ${p} -> ${res.status}: ${typeof data === 'string' ? data.slice(0, 120) : JSON.stringify(data)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  if (opts.allowError) return { status: res.status, data };
  return data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log(`\n启动测试服务（端口 ${PORT}，独立数据目录）…`);
  await startServer();
  console.log('服务已就绪，开始测试\n');

  const S = {}; // 测试间共享的 ID

  console.log('【基础】');
  await test('GET /api/health', async () => {
    const d = await api('GET', '/api/health');
    ok(d.ok && d.ffmpeg, 'ffmpeg 不可用或健康检查失败');
  });
  await test('GET /api/meta', async () => {
    const d = await api('GET', '/api/meta');
    ok(d.store?.name && d.counts && Array.isArray(d.holidays), 'meta 返回异常');
  });
  await test('GET /api/dashboard', async () => {
    const d = await api('GET', '/api/dashboard');
    ok(d.kpi && Array.isArray(d.salesTrend), 'dashboard 缺少 kpi');
  });
  await test('GET / 返回前端页面', async () => {
    const html = await api('GET', '/');
    ok(typeof html === 'string' && html.includes('<div id="root">'), '首页 HTML 异常');
  });
  await test('GET /m 返回手机端页面', async () => {
    const html = await api('GET', '/m');
    ok(typeof html === 'string' && html.includes('<div id="root">'), '/m HTML 异常');
  });
  await test('GET /api/not-exist 返回 404 JSON', async () => {
    const r = await api('GET', '/api/not-exist', undefined, { allowError: true });
    ok(r.status === 404 && r.data?.error, '404 处理异常');
  });

  console.log('\n【商品中心】');
  await test('GET /api/products 列表与汇总', async () => {
    const d = await api('GET', '/api/products');
    ok(Array.isArray(d.products) && d.products.length > 0 && d.summary.total > 0, '商品列表为空');
    S.product = d.products[0];
  });
  await test('GET /api/products 搜索/筛选', async () => {
    const d = await api('GET', '/api/products?status=on&search=' + encodeURIComponent('星'));
    ok(Array.isArray(d.products), '搜索失败');
    const d2 = await api('GET', '/api/products?category=' + encodeURIComponent(d.products[0]?.category || ''));
    ok(Array.isArray(d2.products), '品类筛选失败');
  });
  await test('POST /api/products 新建商品', async () => {
    const p = await api('POST', '/api/products', { name: '测试商品·星愿挂件', category: '测试品类', price: 59.9, cost: 20, stock: 100, status: 'draft', tags: ['测试', '挂件'], description: '冒烟测试商品' });
    ok(p.id && p.name === '测试商品·星愿挂件' && p.status === 'draft', '新建商品返回异常');
    S.newProduct = p;
  });
  await test('POST /api/products 缺少名称返回 400', async () => {
    const r = await api('POST', '/api/products', { price: 10 }, { allowError: true });
    ok(r.status === 400, `期望 400，实际 ${r.status}`);
  });
  await test('PUT /api/products/:id 编辑商品', async () => {
    const p = await api('PUT', `/api/products/${S.newProduct.id}`, { name: '测试商品·星愿挂件 Pro', price: 69.9, stock: 88, status: 'draft' });
    ok(p.name === '测试商品·星愿挂件 Pro' && p.price === 69.9 && p.stock === 88, '编辑未生效');
  });
  await test('PATCH /api/products/:id/status 上架/下架', async () => {
    const on = await api('PATCH', `/api/products/${S.newProduct.id}/status`, { status: 'on' });
    ok(on.status === 'on', '上架失败');
    const off = await api('PATCH', `/api/products/${S.newProduct.id}/status`, { status: 'off' });
    ok(off.status === 'off', '下架失败');
  });
  await test('POST /api/products/bulk-status 批量上架', async () => {
    const r = await api('POST', '/api/products/bulk-status', { ids: [S.newProduct.id], status: 'on' });
    ok(r.updated === 1 && r.status === 'on', '批量上架失败');
  });
  await test('POST /api/products/ai-plan AI 选品并创建草稿', async () => {
    const r = await api('POST', '/api/products/ai-plan', { category: '全部', budget: 60, count: 2, create_drafts: true });
    ok(Array.isArray(r.ideas) && r.ideas.length === 2 && r.created.length === 2, 'AI 选品返回异常');
    S.aiProducts = r.created;
  });
  await test('POST /api/products/bulk-delete 批量删除', async () => {
    const ids = [S.newProduct.id, ...S.aiProducts.map((p) => p.id)];
    const r = await api('POST', '/api/products/bulk-delete', { ids });
    ok(r.deleted === ids.length, '批量删除数量不符');
  });
  await test('DELETE /api/products/:id', async () => {
    const p = await api('POST', '/api/products', { name: '待删除商品', price: 9.9, status: 'draft' });
    const r = await api('DELETE', `/api/products/${p.id}`);
    ok(r.ok, '删除失败');
    const r404 = await api('DELETE', `/api/products/${p.id}`, undefined, { allowError: true });
    ok(r404.status === 404, '重复删除应返回 404');
  });

  console.log('\n【素材中心】');
  await test('GET /api/assets 列表与统计', async () => {
    const d = await api('GET', '/api/assets');
    ok(Array.isArray(d.assets) && d.assets.length > 0 && d.stats.count > 0, '素材列表为空');
    S.assetCount = d.assets.length;
  });
  await test('POST /api/assets 上传图片+PDF+音频', async () => {
    const fd = new FormData();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    fd.append('files', new Blob([png], { type: 'image/png' }), '测试图片.png');
    fd.append('files', new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')], { type: 'application/pdf' }), '测试文档.pdf');
    fd.append('files', new Blob([Buffer.alloc(2000, 1)], { type: 'audio/mpeg' }), '测试音频.mp3');
    fd.append('tags', '测试,冒烟');
    const r = await api('POST', '/api/assets', fd);
    ok(r.assets.length === 3, '上传数量不符');
    const types = r.assets.map((a) => a.type).sort().join(',');
    ok(types === 'audio,image,pdf', `类型识别异常：${types}`);
    ok(r.assets[0].tags.includes('测试'), '标签未写入');
    S.uploadedAssets = r.assets;
  });
  await test('GET /api/assets?type=image 筛选', async () => {
    const d = await api('GET', '/api/assets?type=image&search=' + encodeURIComponent('测试图片'));
    ok(d.assets.length >= 1 && d.assets.every((a) => a.type === 'image'), '筛选异常');
  });
  await test('PUT /api/assets/:id 重命名与改标签', async () => {
    const a = await api('PUT', `/api/assets/${S.uploadedAssets[0].id}`, { name: '重命名图片.png', tags: ['已重命名'] });
    ok(a.name === '重命名图片.png' && a.tags[0] === '已重命名', '更新未生效');
  });
  await test('DELETE /api/assets/:id 删除素材', async () => {
    for (const a of S.uploadedAssets) {
      const r = await api('DELETE', `/api/assets/${a.id}`);
      ok(r.ok, '删除失败');
    }
  });

  console.log('\n【内容中心】');
  await test('POST /api/contents/generate AI 生成内容', async () => {
    const r = await api('POST', '/api/contents/generate', { type: 'post', topic: '星愿挂件', channel: '小红书', tone: '元气种草' });
    ok(r.title && r.body && Array.isArray(r.tags), '生成结果缺少字段');
    S.generated = r;
  });
  await test('POST /api/contents 保存内容', async () => {
    const c = await api('POST', '/api/contents', { ...S.generated, status: 'draft' });
    ok(c.id && c.status === 'draft', '保存失败');
    S.content = c;
  });
  await test('PUT /api/contents/:id 编辑内容', async () => {
    const c = await api('PUT', `/api/contents/${S.content.id}`, { title: '改过的标题' });
    ok(c.title === '改过的标题', '编辑失败');
  });
  await test('PATCH /api/contents/:id/status 排期/发布', async () => {
    const c = await api('PATCH', `/api/contents/${S.content.id}/status`, { status: 'scheduled' });
    ok(c.status === 'scheduled', '状态更新失败');
  });
  await test('GET /api/contents 筛选', async () => {
    const d = await api('GET', '/api/contents?status=scheduled');
    ok(d.contents.some((x) => x.id === S.content.id), '筛选结果不含新建内容');
  });
  await test('DELETE /api/contents/:id', async () => {
    const r = await api('DELETE', `/api/contents/${S.content.id}`);
    ok(r.ok, '删除失败');
  });

  console.log('\n【运营策划】');
  await test('GET /api/holidays 节日列表', async () => {
    const d = await api('GET', '/api/holidays');
    ok(Array.isArray(d.holidays) && d.holidays.length > 0, '节日为空');
    S.holiday = d.holidays[0];
  });
  await test('POST /api/campaigns/generate 生成活动方案', async () => {
    const plan = await api('POST', '/api/campaigns/generate', { holiday: S.holiday.name, goal: '提升销量', budget: 30000, channels: ['小红书', '抖音'] });
    ok(plan.theme && Array.isArray(plan.phases) && plan.phases.length >= 2 && Array.isArray(plan.tasks) && plan.tasks.length > 0, '方案字段不完整');
    S.plan = plan;
  });
  await test('POST /api/campaigns 保存方案并派发任务', async () => {
    const r = await api('POST', '/api/campaigns', { holiday: S.holiday.name, plan: S.plan, spawn_tasks: true });
    ok(r.campaign?.id && Array.isArray(r.tasks), '保存活动失败');
    S.campaign = r.campaign;
    S.campaignTasks = r.tasks;
  });
  await test('POST /api/campaigns/:id/spawn-tasks 重复派发不重复创建', async () => {
    const r = await api('POST', `/api/campaigns/${S.campaign.id}/spawn-tasks`);
    ok(r.count === 0, `期望 0 条新增，实际 ${r.count}`);
  });
  await test('PATCH /api/campaigns/:id/status 状态流转', async () => {
    const c = await api('PATCH', `/api/campaigns/${S.campaign.id}/status`, { status: 'active' });
    ok(c.status === 'active', '状态更新失败');
  });
  await test('PUT /api/campaigns/:id 编辑活动', async () => {
    const c = await api('PUT', `/api/campaigns/${S.campaign.id}`, { title: '冒烟测试活动', budget: 45000 });
    ok(c.title === '冒烟测试活动' && c.budget === 45000, '编辑失败');
  });
  await test('DELETE /api/campaigns/:id 删除活动（任务保留）', async () => {
    const r = await api('DELETE', `/api/campaigns/${S.campaign.id}`);
    ok(r.ok, '删除失败');
  });

  console.log('\n【任务中心】');
  await test('GET /api/tasks 列表与汇总', async () => {
    const d = await api('GET', '/api/tasks');
    ok(Array.isArray(d.tasks) && d.summary.total > 0, '任务为空');
  });
  await test('POST /api/tasks 新建任务', async () => {
    const t = await api('POST', '/api/tasks', { title: '冒烟测试任务', module: '内容', priority: 'high', assignee: '文案喵' });
    ok(t.id && t.status === 'todo', '新建失败');
    S.task = t;
  });
  await test('PATCH /api/tasks/:id/status 状态流转', async () => {
    const t = await api('PATCH', `/api/tasks/${S.task.id}/status`, { status: 'doing' });
    ok(t.status === 'doing', '状态更新失败');
  });
  await test('PUT /api/tasks/:id 编辑任务', async () => {
    const t = await api('PUT', `/api/tasks/${S.task.id}`, { title: '冒烟测试任务·改', priority: 'low' });
    ok(t.title === '冒烟测试任务·改' && t.priority === 'low', '编辑失败');
  });
  await test('POST /api/tasks/auto-plan AI 自动排期', async () => {
    const r = await api('POST', '/api/tasks/auto-plan', { focus: '本周运营' });
    ok(typeof r.count === 'number' && Array.isArray(r.created), '自动排期返回异常');
    S.autoTasks = r.created;
  });
  await test('DELETE /api/tasks/:id', async () => {
    const ids = [S.task.id, ...(S.autoTasks || []).map((t) => t.id), ...(S.campaignTasks || []).map((t) => t.id)].filter(Boolean);
    for (const id of ids) {
      const r = await api('DELETE', `/api/tasks/${id}`, undefined, { allowError: true });
      ok(r.status === 200 || r.status === 404, `删除任务 ${id} 异常`);
    }
  });

  console.log('\n【数据分析】');
  await test('GET /api/analytics?days=7', async () => {
    const d = await api('GET', '/api/analytics?days=7');
    ok(d.kpi && d.series.length === 7 && d.channels.length > 0 && d.funnel.length > 0, '分析数据不完整');
  });
  await test('POST /api/analytics/insights AI 经营洞察', async () => {
    const r = await api('POST', '/api/analytics/insights', { days: 30 });
    ok(Array.isArray(r.insights) && r.insights.length > 0, '洞察为空');
  });
  await test('GET /api/analytics/export 导出 CSV', async () => {
    const csv = await api('GET', '/api/analytics/export?days=30');
    ok(typeof csv === 'string' && csv.includes('GMV') && csv.includes('日期'), 'CSV 内容异常');
  });
  await test('POST /api/analytics/import 导入 CSV', async () => {
    const fd = new FormData();
    const csv = '日期,商品,金额,数量,渠道,客户\n2026-12-16,星愿挂件,99.5,2,小红书,测试客户\nbad-row,x,y,z,a,b\n';
    fd.append('file', new Blob([csv], { type: 'text/csv' }), 'test.csv');
    const r = await api('POST', '/api/analytics/import', fd);
    ok(r.imported === 1 && r.skipped === 1, `导入结果异常：${JSON.stringify(r)}`);
  });

  console.log('\n【智能客服】');
  await test('GET /api/conversations 列表', async () => {
    const d = await api('GET', '/api/conversations');
    ok(Array.isArray(d.conversations) && d.conversations.length > 0, '会话为空');
    S.conv = d.conversations[0];
  });
  await test('POST /api/conversations 新建会话并自动回复', async () => {
    const r = await api('POST', '/api/conversations', { customer_name: '冒烟客户', channel: '小红书', message: '什么时候发货呀？' });
    ok(r.conversation?.id && r.autoReply, '新建会话或自动回复失败');
    S.newConv = r.conversation;
  });
  await test('GET /api/conversations/:id/messages 消息与知识库建议', async () => {
    const d = await api('GET', `/api/conversations/${S.newConv.id}/messages`);
    ok(Array.isArray(d.messages) && d.messages.length >= 2 && Array.isArray(d.suggestions), '消息数据异常');
  });
  await test('POST /api/conversations/:id/messages 客服回复', async () => {
    const r = await api('POST', `/api/conversations/${S.newConv.id}/messages`, { content: '您好，48 小时内发货～', role: 'agent' });
    ok(r.messages[r.messages.length - 1].content.includes('48 小时'), '回复未写入');
  });
  await test('POST /api/conversations/:id/messages 客户消息 + AI 自动回复', async () => {
    const r = await api('POST', `/api/conversations/${S.newConv.id}/messages`, { content: '可以退换货吗', role: 'customer' });
    ok(r.autoReply, '未触发自动回复');
  });
  await test('POST /api/conversations/:id/ai-reply 手动触发 AI 回复', async () => {
    const r = await api('POST', `/api/conversations/${S.newConv.id}/ai-reply`);
    ok(Array.isArray(r.replies) && r.replies.length > 0, 'AI 回复失败');
  });
  await test('PATCH /api/conversations/:id 转人工/交回 AI/关闭', async () => {
    const a = await api('PATCH', `/api/conversations/${S.newConv.id}`, { status: 'human' });
    ok(a.status === 'human', '转人工失败');
    const b = await api('PATCH', `/api/conversations/${S.newConv.id}`, { status: 'ai' });
    ok(b.status === 'ai', '交回 AI 失败');
  });
  await test('DELETE /api/conversations/:id', async () => {
    const r = await api('DELETE', `/api/conversations/${S.newConv.id}`);
    ok(r.ok, '删除失败');
  });
  await test('GET/POST/PUT/DELETE /api/kb 知识库 CRUD', async () => {
    const k = await api('POST', '/api/kb', { question: '冒烟测试问题：支持花呗吗？', answer: '支持花呗分期。', category: '支付' });
    ok(k.id, '新增失败');
    const u = await api('PUT', `/api/kb/${k.id}`, { answer: '支持花呗与信用卡分期。', enabled: true });
    ok(u.answer.includes('信用卡'), '编辑失败');
    const list = await api('GET', '/api/kb?search=' + encodeURIComponent('花呗'));
    ok(list.kb.some((x) => x.id === k.id), '搜索不到新增知识库');
    const d = await api('DELETE', `/api/kb/${k.id}`);
    ok(d.ok, '删除失败');
  });

  console.log('\n【视频工坊】');
  await test('GET /api/videos 项目与渲染列表', async () => {
    const d = await api('GET', '/api/videos');
    ok(Array.isArray(d.projects) && d.projects.length > 0 && Array.isArray(d.renders), '视频列表异常');
    ok(Array.isArray(d.providers) && d.providers.length >= 3, '渲染引擎列表异常');
  });
  await test('POST /api/videos 新建项目（AI 分镜）', async () => {
    const r = await api('POST', '/api/videos', { title: '冒烟测试视频', ratio: '9:16', style: 'galaxy', topic: '星愿挂件' });
    ok(r.project?.id && r.project.storyboard.length >= 3, '新建项目或分镜失败');
    S.video = r.project;
  });
  await test('GET /api/videos/:id 详情', async () => {
    const d = await api('GET', `/api/videos/${S.video.id}`);
    ok(d.project.id === S.video.id && d.dims?.w > 0, '详情异常');
  });
  await test('PUT /api/videos/:id 保存项目（自定义 2 镜头便于快速渲染）', async () => {
    const sb = S.video.storyboard.slice(0, 2).map((s) => ({ ...s, duration: 1.5 }));
    const p = await api('PUT', `/api/videos/${S.video.id}`, { title: '冒烟测试视频·改', ratio: '16:9', storyboard: sb });
    ok(p.title === '冒烟测试视频·改' && p.storyboard.length === 2, '保存失败');
  });
  await test('POST /api/videos/:id/ai-storyboard AI 重新分镜', async () => {
    const r = await api('POST', `/api/videos/${S.video.id}/ai-storyboard`, { topic: '星愿挂件', style: 'sakura' });
    ok(Array.isArray(r.storyboard) && r.storyboard.length >= 3 && r.engine, 'AI 分镜失败');
    // 再改回 2 镜头 1.5s
    await api('PUT', `/api/videos/${S.video.id}`, { storyboard: r.storyboard.slice(0, 2).map((s) => ({ ...s, duration: 1.5 })) });
  });
  await test('POST /api/videos/:id/render 本地渲染并等待完成', async () => {
    const r = await api('POST', `/api/videos/${S.video.id}/render`, { provider: 'local' });
    ok(r.id && ['queued', 'rendering'].includes(r.status), '渲染未启动');
    let cur = r;
    for (let i = 0; i < 120; i++) {
      await sleep(1000);
      cur = await api('GET', `/api/renders/${r.id}`);
      if (cur.status === 'completed' || cur.status === 'failed') break;
    }
    ok(cur.status === 'completed', `渲染未完成：${cur.status} ${cur.error || ''}`);
    ok(cur.output_url?.endsWith('.mp4') && cur.duration > 0, '渲染产物异常');
    const file = await fetch(`${BASE}${cur.output_url}`);
    ok(file.ok && Number(file.headers.get('content-length') || 0) > 1000, '成片文件不可访问');
    S.render = cur;
  });
  await test('GET /api/renders 列表 & GET /api/renders/:id', async () => {
    const d = await api('GET', '/api/renders');
    ok(d.renders.some((x) => x.id === S.render.id), '渲染列表不含新任务');
    const one = await api('GET', `/api/renders/${S.render.id}`);
    ok(one.id === S.render.id, '渲染详情异常');
  });
  await test('DELETE /api/videos/:id', async () => {
    const r = await api('DELETE', `/api/videos/${S.video.id}`);
    ok(r.ok, '删除失败');
  });
  await test('GET /api/video-providers & 测试本地引擎', async () => {
    const d = await api('GET', '/api/video-providers');
    ok(d.providers.length === 3 && d.ffmpeg === true, '引擎信息异常');
    const t = await api('POST', '/api/video-providers/test', { provider: 'local' });
    ok(t.ok === true, '本地引擎测试失败');
  });
  await test('POST /api/video-providers/test 未配置的即梦返回 ok:false', async () => {
    const t = await api('POST', '/api/video-providers/test', { provider: 'jimeng' });
    ok(t.ok === false && t.message, '未配置时测试结果异常');
  });

  console.log('\n【AI 智能体】');
  await test('GET /api/agent/capabilities', async () => {
    const d = await api('GET', '/api/agent/capabilities');
    ok(Array.isArray(d.tools || d.capabilities || Object.keys(d).length > 0), '能力列表异常');
  });
  await test('POST /api/agent/chat 本地引擎自主执行', async () => {
    const r = await api('POST', '/api/agent/chat', { prompt: '帮我分析一下最近的经营数据，并规划一下接下来的任务' });
    ok(r.id && Array.isArray(r.steps) && r.steps.length > 0 && r.summary, '智能体未返回执行步骤');
    S.run = r;
  });
  await test('GET /api/agent/runs & /api/agent/runs/:id', async () => {
    const d = await api('GET', '/api/agent/runs?limit=5');
    ok(d.runs.some((x) => x.id === S.run.id), '运行记录未保存');
    const one = await api('GET', `/api/agent/runs/${S.run.id}`);
    ok(one.id === S.run.id && Array.isArray(one.steps), '运行详情异常');
  });
  await test('POST /api/agent/chat 空指令返回 400', async () => {
    const r = await api('POST', '/api/agent/chat', { prompt: '' }, { allowError: true });
    ok(r.status === 400, '空指令未返回 400');
  });

  console.log('\n【系统设置 / 团队 / 通知】');
  await test('GET /api/settings', async () => {
    const d = await api('GET', '/api/settings');
    ok(d.ai && d.video && d.store && d.videoProviders, '设置结构异常');
    ok(d.ai.apiKey === '••••••••••••' || d.ai.apiKey === '', 'API Key 应脱敏');
  });
  await test('PUT /api/settings 保存 AI/视频/店铺配置', async () => {
    const r = await api('PUT', '/api/settings', { ai: { provider: 'local', temperature: 0.7 }, video: { provider: 'local' }, store: { name: '星次元杂货铺·测试', slogan: '冒烟测试' } });
    ok(r.ok && r.store.name === '星次元杂货铺·测试', '设置保存失败');
  });
  await test('POST /api/settings/test-ai 本地模式', async () => {
    const r = await api('POST', '/api/settings/test-ai', {});
    ok(typeof r.ok === 'boolean' && r.message, '测试连接返回异常');
  });
  await test('GET/POST/PUT/DELETE /api/team 团队 CRUD', async () => {
    const m = await api('POST', '/api/team', { name: '测试成员', role: '运营专员', department: '运营部', email: 'test@starmoe.cn' });
    ok(m.id, '新增成员失败');
    const u = await api('PUT', `/api/team/${m.id}`, { role: '运营主管', status: 'away' });
    ok(u.role === '运营主管' && u.status === 'away', '编辑成员失败');
    const list = await api('GET', '/api/team');
    ok(list.members.some((x) => x.id === m.id), '列表不含新成员');
    const d = await api('DELETE', `/api/team/${m.id}`);
    ok(d.ok, '删除成员失败');
  });
  await test('GET /api/notifications & 已读操作', async () => {
    const d = await api('GET', '/api/notifications');
    ok(Array.isArray(d.notifications), '通知列表异常');
    if (d.notifications[0]) {
      const r = await api('PATCH', `/api/notifications/${d.notifications[0].id}/read`);
      ok(r.ok, '单条已读失败');
    }
    const r2 = await api('POST', '/api/notifications/read-all');
    ok(r2.ok, '全部已读失败');
  });
  await test('GET /api/audit-logs', async () => {
    const d = await api('GET', '/api/audit-logs?limit=100');
    ok(Array.isArray(d.logs) && d.logs.length > 10, '审计日志为空');
  });

  console.log('\n【手机扫码遥控】');
  await test('POST /api/pair/create 生成配对与二维码', async () => {
    const d = await api('POST', '/api/pair/create', { deviceName: '冒烟测试手机' });
    ok(d.token && d.sessionId && d.hostKey && d.qrDataUrl?.startsWith('data:image/png;base64,') && d.mobileUrl.includes('/m?token='), '配对返回异常');
    S.pair = d;
  });
  await test('GET /api/pair/:token 校验', async () => {
    const d = await api('GET', `/api/pair/${S.pair.token}`);
    ok(d.valid && d.sessionId === S.pair.sessionId, '配对校验失败');
  });
  await test('GET /api/remote/:token/state 遥控状态', async () => {
    const d = await api('GET', `/api/remote/${S.pair.token}/state`);
    ok(d.kpi && Array.isArray(d.products) && Array.isArray(d.tasks) && Array.isArray(d.conversations), '遥控状态不完整');
    S.mobileProduct = d.products[0];
    S.mobileTask = d.tasks.find((t) => t.status !== 'done') || d.tasks[0];
    S.mobileConv = d.conversations[0];
    S.mobileVideo = d.videos[0];
  });
  await test('遥控指令：navigate / refresh', async () => {
    const a = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'navigate', payload: { page: 'analytics' } });
    ok(a.ok && a.page === 'analytics', 'navigate 失败');
    const b = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'refresh' });
    ok(b.ok, 'refresh 失败');
  });
  await test('遥控指令：product_toggle 上架/下架', async () => {
    const r = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'product_toggle', payload: { productId: S.mobileProduct.id, status: 'on' } });
    ok(r.product.status === 'on', '上架失败');
    const r2 = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'product_toggle', payload: { productId: S.mobileProduct.id, status: 'off' } });
    ok(r2.product.status === 'off', '下架失败');
  });
  await test('遥控指令：task_create / task_status', async () => {
    const c = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'task_create', payload: { title: '手机遥控创建的任务', module: '内容' } });
    ok(c.task?.id && c.task.status === 'todo', '创建任务失败');
    const s = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'task_status', payload: { taskId: c.task.id, status: 'done' } });
    ok(s.task.status === 'done', '更新任务失败');
    await api('DELETE', `/api/tasks/${c.task.id}`);
  });
  await test('遥控指令：content_generate_save 生成并排期内容', async () => {
    const r = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'content_generate_save', payload: { type: 'post', topic: '手机遥控生成', schedule: true } });
    ok(r.result?.id, '生成内容失败');
    await api('DELETE', `/api/contents/${r.result.id}`);
  });
  await test('遥控指令：customer_ai_reply / customer_send', async () => {
    const a = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'customer_ai_reply', payload: { conversationId: S.mobileConv.id } });
    ok(Array.isArray(a.result?.replies) && a.result.replies.length > 0, 'AI 回复失败');
    const b = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'customer_send', payload: { conversationId: S.mobileConv.id, content: '手机端测试回复' } });
    ok(b.ok, '手动回复失败');
  });
  await test('遥控指令：agent_chat 手机端调用小星', async () => {
    const r = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'agent_chat', payload: { prompt: '看看今天的经营情况' } });
    ok(r.run?.id && Array.isArray(r.run.steps), '手机端智能体调用失败');
  });
  await test('遥控指令：video_render 启动渲染', async () => {
    const r = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'video_render', payload: { projectId: S.mobileVideo.id, provider: 'local' } });
    ok(r.render?.id, '启动渲染失败');
    // 等渲染结束，避免影响后续
    for (let i = 0; i < 120; i++) {
      await sleep(1000);
      const cur = await api('GET', `/api/renders/${r.render.id}`);
      if (cur.status === 'completed' || cur.status === 'failed') break;
    }
  });
  await test('遥控指令：非法页面/未知指令/无效 token', async () => {
    const a = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'navigate', payload: { page: 'hack' } }, { allowError: true });
    ok(a.status === 400, '非法页面应返回 400');
    const b = await api('POST', `/api/remote/${S.pair.token}/command`, { type: 'drop_database' }, { allowError: true });
    ok(b.status === 400, '未知指令应返回 400');
    const c = await api('GET', '/api/pair/not-a-real-token', undefined, { allowError: true });
    ok(c.status === 410, `无效 token 应返回 410，实际 ${c.status}`);
    const d = await api('GET', '/api/remote/not-a-real-token/state', undefined, { allowError: true });
    ok(d.status === 410, '无效 token 状态应返回 410');
  });

  console.log('\n==============================================');
  console.log(`  测试完成：通过 ${passed} 项，失败 ${failed} 项`);
  if (failures.length) {
    console.log('  失败清单：');
    for (const f of failures) console.log(`   - ${f.name}: ${f.error}`);
  }
  console.log('==============================================\n');
}

main()
  .catch((e) => { console.error('\n测试运行异常：', e); failed += 1; })
  .finally(() => {
    try { server?.kill(); } catch { /* ignore */ }
    setTimeout(() => process.exit(failed ? 1 : 0), 300);
  });
