// 星次元 · AI 电商智能体驾驶舱 — 后端服务入口
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';

import {
  initDb, getDb, getDataDir, all, get, run, localNow, todayStr, dateStr, addDaysStr, parseJson,
  rowToProduct, rowToContent, rowToAsset, rowToCampaign, rowToProject, rowToRun,
  getSetting, setSetting, getAiConfig, getVideoConfig, getStoreConfig, publicAiConfig, publicVideoConfig,
  audit, notify, getHolidays, DEFAULT_SETTINGS,
} from './db.mjs';
import { seedIfEmpty } from './seed.mjs';
import { getAnalytics, getDashboard } from './analytics.mjs';
import {
  generateContent, generateCampaignPlan, generateInsights, generateProductIdeas, generateStoryboard,
  testAiConnection, aiEngineLabel, isLlmReady, searchKb, detectIntent, detectSentiment, CONTENT_TYPES,
} from './ai.mjs';
import { runAgent, listAgentRuns, getAgentRun, agentCapabilities, executeTool, TOOL_LABELS, planLocal } from './agent.mjs';
import { startRender, getVideoProviders, ratioDims, ensureSampleRender } from './render.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 11217;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const WEB_DIST = path.join(ROOT, 'web', 'dist');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

initDb(DATA_DIR);

const app = express();
const server = http.createServer(app);
app.use(cors());
app.use(express.json({ limit: '30mb' }));
app.use(express.urlencoded({ extended: true, limit: '30mb' }));

const actorOf = (req) => req.headers['x-actor'] || '林小星';
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (status, message) => Object.assign(new Error(message), { status });
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function getLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name] || []) {
      if (ni.family === 'IPv4' && !ni.internal) candidates.push(ni.address);
    }
  }
  return candidates.find((ip) => ip.startsWith('192.168.')) || candidates.find((ip) => ip.startsWith('10.')) || candidates.find((ip) => ip.startsWith('172.') && !ip.startsWith('172.26.') && !ip.startsWith('172.30.')) || candidates[0] || '127.0.0.1';
}

/* ============================ 文件上传 ============================ */
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 12).replace(/[^a-zA-Z0-9.]/g, '') || '';
    cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext.toLowerCase()}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 300 * 1024 * 1024, files: 10 } });
function assetType(mime = '', name = '') {
  const m = String(mime);
  const n = String(name).toLowerCase();
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (n.endsWith('.png') || n.endsWith('.jpg') || n.endsWith('.jpeg') || n.endsWith('.webp') || n.endsWith('.gif') || n.endsWith('.svg')) return 'image';
  if (n.endsWith('.mp4') || n.endsWith('.mov') || n.endsWith('.webm')) return 'video';
  if (n.endsWith('.mp3') || n.endsWith('.wav') || n.endsWith('.m4a') || n.endsWith('.ogg')) return 'audio';
  return 'doc';
}

/* ============================ 基础接口 ============================ */
app.get('/api/health', (req, res) => {
  res.json({
    ok: true, name: '星次元 · AI 电商智能体驾驶舱', version: '1.0.0', time: localNow(), port: PORT,
    engine: aiEngineLabel(), llmReady: isLlmReady(), ffmpeg: ffmpegAvailable(), dataDir: DATA_DIR,
  });
});

let _ffmpegOk = null;
function ffmpegAvailable() {
  if (_ffmpegOk != null) return _ffmpegOk;
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); _ffmpegOk = true; } catch { _ffmpegOk = false; }
  return _ffmpegOk;
}

app.get('/api/meta', (req, res) => {
  const unread = Number(get('SELECT COUNT(*) AS c FROM notifications WHERE read = 0').c);
  res.json({
    store: getStoreConfig(),
    engine: aiEngineLabel(), llmReady: isLlmReady(),
    unreadNotifications: unread,
    counts: {
      products: Number(get('SELECT COUNT(*) AS c FROM products').c),
      assets: Number(get('SELECT COUNT(*) AS c FROM assets').c),
      contents: Number(get('SELECT COUNT(*) AS c FROM contents').c),
      tasks: Number(get("SELECT COUNT(*) AS c FROM tasks WHERE status != 'done'").c),
      conversations: Number(get("SELECT COUNT(*) AS c FROM conversations WHERE unread > 0 OR status = 'human'").c),
    },
    holidays: getHolidays().slice(0, 4),
  });
});

app.get('/api/dashboard', (req, res) => {
  const d = getDashboard();
  res.json({ ...d, holidays: getHolidays().slice(0, 4), store: getStoreConfig() });
});

/* ============================ 商品中心 ============================ */
app.get('/api/products', (req, res) => {
  const { search = '', status = '', category = '' } = req.query;
  let rows = all('SELECT * FROM products ORDER BY id DESC').map(rowToProduct);
  const allRows = rows;
  if (status) rows = rows.filter((p) => p.status === status);
  if (category) rows = rows.filter((p) => p.category === category);
  if (search) {
    const s = String(search).toLowerCase();
    rows = rows.filter((p) => p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || (p.tags || []).some((t) => t.toLowerCase().includes(s)));
  }
  const categories = [...new Set(allRows.map((p) => p.category))];
  res.json({
    products: rows,
    categories,
    summary: {
      total: allRows.length,
      on: allRows.filter((p) => p.status === 'on').length,
      off: allRows.filter((p) => p.status === 'off').length,
      draft: allRows.filter((p) => p.status === 'draft').length,
      lowStock: allRows.filter((p) => p.status === 'on' && p.stock < 30).length,
      stockValue: r2(allRows.reduce((s, p) => s + p.price * p.stock, 0)),
      totalSales: allRows.reduce((s, p) => s + (p.sales || 0), 0),
      totalGmv: r2(allRows.reduce((s, p) => s + (p.gmv || 0), 0)),
    },
  });
});

function productPayload(b) {
  const name = String(b.name || '').trim();
  if (!name) throw bad(400, '请填写商品名称');
  const price = Number(b.price);
  if (!(price >= 0)) throw bad(400, '请填写正确的售价');
  return {
    name, category: String(b.category || '未分类').trim(), price: r2(price), cost: r2(Number(b.cost) || 0),
    stock: Math.max(0, Math.round(Number(b.stock) || 0)), status: ['on', 'off', 'draft'].includes(b.status) ? b.status : 'draft',
    image: b.image || '/uploads/seed/plush.png', tags: Array.isArray(b.tags) ? b.tags : String(b.tags || '').split(/[,，]/).map((s) => s.trim()).filter(Boolean),
    description: String(b.description || '').trim(), rating: Number(b.rating) || 4.8,
  };
}

app.post('/api/products', (req, res) => {
  const p = productPayload(req.body || {});
  const sku = String(req.body.sku || '').trim() || `XCY-${Date.now().toString().slice(-6)}`;
  if (get('SELECT id FROM products WHERE sku = ?', [sku])) throw bad(400, 'SKU 已存在，请更换');
  const r = run('INSERT INTO products (name, sku, category, price, cost, stock, status, sales, gmv, rating, image, tags, description, created_at, updated_at) VALUES (?,?,?,?,?,?,?,0,0,?,?,?,?,?,?)', [p.name, sku, p.category, p.price, p.cost, p.stock, p.status, p.rating, p.image, JSON.stringify(p.tags), p.description, localNow(), localNow()]);
  audit(actorOf(req), '新建商品', p.name, `SKU ${sku}，售价 ¥${p.price}`);
  res.json(rowToProduct(get('SELECT * FROM products WHERE id = ?', [r.lastId])));
});

app.put('/api/products/:id', (req, res) => {
  const old = get('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!old) throw bad(404, '商品不存在');
  const p = productPayload({ ...old, ...req.body, tags: req.body.tags !== undefined ? req.body.tags : parseJson(old.tags, []) });
  const sku = String(req.body.sku || old.sku).trim();
  if (get('SELECT id FROM products WHERE sku = ? AND id != ?', [sku, old.id])) throw bad(400, 'SKU 已存在，请更换');
  run('UPDATE products SET name=?, sku=?, category=?, price=?, cost=?, stock=?, status=?, image=?, tags=?, description=?, rating=?, updated_at=? WHERE id=?', [p.name, sku, p.category, p.price, p.cost, p.stock, p.status, p.image, JSON.stringify(p.tags), p.description, p.rating, localNow(), old.id]);
  audit(actorOf(req), '编辑商品', p.name, `商品 #${old.id}`);
  res.json(rowToProduct(get('SELECT * FROM products WHERE id = ?', [old.id])));
});

app.patch('/api/products/:id/status', (req, res) => {
  const p = get('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!p) throw bad(404, '商品不存在');
  const status = req.body.status === 'on' ? 'on' : 'off';
  run('UPDATE products SET status = ?, updated_at = ? WHERE id = ?', [status, localNow(), p.id]);
  audit(actorOf(req), status === 'on' ? '上架商品' : '下架商品', p.name, `商品 #${p.id}`);
  res.json(rowToProduct(get('SELECT * FROM products WHERE id = ?', [p.id])));
});

app.post('/api/products/bulk-status', (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number) : [];
  const status = req.body.status === 'on' ? 'on' : 'off';
  if (!ids.length) throw bad(400, '请选择商品');
  let n = 0;
  for (const id of ids) n += run('UPDATE products SET status = ?, updated_at = ? WHERE id = ?', [status, localNow(), id]).changes;
  audit(actorOf(req), status === 'on' ? '批量上架商品' : '批量下架商品', `${n} 个商品`, `ID: ${ids.join(',')}`);
  res.json({ updated: n, status });
});

app.post('/api/products/bulk-delete', (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(Number) : [];
  if (!ids.length) throw bad(400, '请选择商品');
  let n = 0;
  for (const id of ids) n += run('DELETE FROM products WHERE id = ?', [id]).changes;
  audit(actorOf(req), '批量删除商品', `${n} 个商品`, `ID: ${ids.join(',')}`);
  res.json({ deleted: n });
});

app.delete('/api/products/:id', (req, res) => {
  const p = get('SELECT * FROM products WHERE id = ?', [req.params.id]);
  if (!p) throw bad(404, '商品不存在');
  run('DELETE FROM products WHERE id = ?', [p.id]);
  audit(actorOf(req), '删除商品', p.name, `商品 #${p.id}`);
  res.json({ ok: true });
});

app.post('/api/products/ai-plan', (req, res) => {
  const { category = '全部', budget = 50, count = 3, create_drafts = false } = req.body || {};
  const out = generateProductIdeas({ category, budget, count: Math.min(5, Math.max(1, Number(count) || 3)) });
  const created = [];
  if (create_drafts) {
    for (const idea of out.ideas) {
      const sku = `XCY-AI-${String(Date.now()).slice(-6)}${created.length}`;
      const r = run('INSERT INTO products (name, sku, category, price, cost, stock, status, sales, gmv, rating, image, tags, description, created_at, updated_at) VALUES (?,?,?,?,?,?,?,0,0,4.8,?,?,?,?,?)', [idea.name, sku, idea.category, idea.price, idea.cost, idea.stock, 'draft', idea.image, JSON.stringify(idea.tags || []), `${idea.reason} 核心亮点：${idea.highlight}。目标人群：${idea.audience}。`, localNow(), localNow()]);
      created.push({ id: r.lastId, name: idea.name, price: idea.price });
    }
    audit(actorOf(req), 'AI 选品并创建草稿', `${created.length} 个商品`, created.map((c) => c.name).join('、'));
  }
  res.json({ ...out, created });
});

/* ============================ 素材中心 ============================ */
app.get('/api/assets', (req, res) => {
  const { type = '', search = '' } = req.query;
  let rows = all('SELECT * FROM assets ORDER BY id DESC').map(rowToAsset);
  const allRows = rows;
  if (type) rows = rows.filter((a) => a.type === type);
  if (search) {
    const s = String(search).toLowerCase();
    rows = rows.filter((a) => a.name.toLowerCase().includes(s) || (a.tags || []).some((t) => t.toLowerCase().includes(s)));
  }
  const byType = {};
  for (const a of allRows) byType[a.type] = (byType[a.type] || 0) + 1;
  res.json({ assets: rows, stats: { count: allRows.length, totalSize: allRows.reduce((s, a) => s + (a.size || 0), 0), byType } });
});

app.post('/api/assets', upload.array('files', 10), (req, res) => {
  const files = req.files || [];
  if (!files.length) throw bad(400, '请选择要上传的文件');
  const tags = String(req.body.tags || '').split(/[,，]/).map((s) => s.trim()).filter(Boolean);
  const created = [];
  for (const f of files) {
    const original = Buffer.from(f.originalname, 'latin1').toString('utf8');
    const name = req.body.name && files.length === 1 ? String(req.body.name) : original;
    const type = assetType(f.mimetype, original);
    const url = `/uploads/${f.filename}`;
    const r = run('INSERT INTO assets (name, type, mime, size, url, thumb_url, tags, source, created_at) VALUES (?,?,?,?,?,?,?,?,?)', [name, type, f.mimetype, f.size, url, type === 'image' ? url : null, JSON.stringify(tags.length ? tags : ['上传素材']), 'upload', localNow()]);
    created.push(rowToAsset(get('SELECT * FROM assets WHERE id = ?', [r.lastId])));
  }
  audit(actorOf(req), '上传素材', `${created.length} 个文件`, created.map((c) => c.name).join('、'));
  res.json({ assets: created });
});

app.put('/api/assets/:id', (req, res) => {
  const a = get('SELECT * FROM assets WHERE id = ?', [req.params.id]);
  if (!a) throw bad(404, '素材不存在');
  const name = req.body.name !== undefined ? String(req.body.name).trim() : a.name;
  const tags = req.body.tags !== undefined ? (Array.isArray(req.body.tags) ? req.body.tags : String(req.body.tags).split(/[,，]/).map((s) => s.trim()).filter(Boolean)) : parseJson(a.tags, []);
  run('UPDATE assets SET name = ?, tags = ? WHERE id = ?', [name, JSON.stringify(tags), a.id]);
  audit(actorOf(req), '编辑素材信息', name, `素材 #${a.id}`);
  res.json(rowToAsset(get('SELECT * FROM assets WHERE id = ?', [a.id])));
});

app.delete('/api/assets/:id', (req, res) => {
  const a = get('SELECT * FROM assets WHERE id = ?', [req.params.id]);
  if (!a) throw bad(404, '素材不存在');
  run('DELETE FROM assets WHERE id = ?', [a.id]);
  if (a.source === 'upload' && a.url?.startsWith('/uploads/')) {
    const fp = path.join(DATA_DIR, 'uploads', path.basename(a.url));
    if (fs.existsSync(fp)) { try { fs.unlinkSync(fp); } catch { /* ignore */ } }
  }
  audit(actorOf(req), '删除素材', a.name, `素材 #${a.id}`);
  res.json({ ok: true });
});

/* ============================ 内容中心 ============================ */
app.get('/api/contents', (req, res) => {
  const { status = '', channel = '', type = '', search = '' } = req.query;
  let rows = all('SELECT c.*, p.name AS product_name FROM contents c LEFT JOIN products p ON p.id = c.product_id ORDER BY c.id DESC').map(rowToContent);
  const allRows = rows;
  if (status) rows = rows.filter((c) => c.status === status);
  if (channel) rows = rows.filter((c) => c.channel === channel);
  if (type) rows = rows.filter((c) => c.type === type);
  if (search) {
    const s = String(search).toLowerCase();
    rows = rows.filter((c) => c.title.toLowerCase().includes(s) || (c.body || '').toLowerCase().includes(s));
  }
  res.json({
    contents: rows,
    channels: [...new Set(allRows.map((c) => c.channel).filter(Boolean))],
    summary: { total: allRows.length, draft: allRows.filter((c) => c.status === 'draft').length, scheduled: allRows.filter((c) => c.status === 'scheduled').length, published: allRows.filter((c) => c.status === 'published').length },
  });
});

app.post('/api/contents/generate', wrap(async (req, res) => {
  const b = req.body || {};
  const type = CONTENT_TYPES[b.type] ? b.type : 'post';
  const out = await generateContent({ type, topic: b.topic || '', channel: b.channel || '', tone: b.tone || '元气种草', productId: b.product_id || null, extra: b.extra || '' });
  res.json(out);
}));

app.post('/api/contents', (req, res) => {
  const b = req.body || {};
  if (!String(b.title || '').trim()) throw bad(400, '请填写内容标题');
  const status = ['draft', 'scheduled', 'published'].includes(b.status) ? b.status : 'draft';
  const r = run('INSERT INTO contents (title, type, channel, status, body, excerpt, cover, scheduled_at, product_id, campaign_id, tags, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', [String(b.title).trim(), b.type || 'post', b.channel || '小红书', status, b.body || '', b.excerpt || String(b.body || '').replace(/\s+/g, ' ').slice(0, 60), b.cover || '', b.scheduled_at || '', b.product_id || null, b.campaign_id || null, JSON.stringify(Array.isArray(b.tags) ? b.tags : []), localNow(), localNow()]);
  audit(actorOf(req), '保存内容', b.title, `${CONTENT_TYPES[b.type]?.label || b.type} · ${status}`);
  res.json(rowToContent(get('SELECT * FROM contents WHERE id = ?', [r.lastId])));
});

app.put('/api/contents/:id', (req, res) => {
  const old = get('SELECT * FROM contents WHERE id = ?', [req.params.id]);
  if (!old) throw bad(404, '内容不存在');
  const b = { ...old, ...req.body, tags: req.body.tags !== undefined ? req.body.tags : parseJson(old.tags, []) };
  if (!String(b.title || '').trim()) throw bad(400, '请填写内容标题');
  run('UPDATE contents SET title=?, type=?, channel=?, status=?, body=?, excerpt=?, cover=?, scheduled_at=?, product_id=?, campaign_id=?, tags=?, updated_at=? WHERE id=?', [b.title, b.type, b.channel, b.status, b.body || '', b.excerpt || '', b.cover || '', b.scheduled_at || '', b.product_id || null, b.campaign_id || null, JSON.stringify(b.tags || []), localNow(), old.id]);
  audit(actorOf(req), '编辑内容', b.title, `内容 #${old.id}`);
  res.json(rowToContent(get('SELECT * FROM contents WHERE id = ?', [old.id])));
});

app.patch('/api/contents/:id/status', (req, res) => {
  const c = get('SELECT * FROM contents WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '内容不存在');
  const status = ['draft', 'scheduled', 'published'].includes(req.body.status) ? req.body.status : 'draft';
  run('UPDATE contents SET status = ?, updated_at = ? WHERE id = ?', [status, localNow(), c.id]);
  audit(actorOf(req), '更新内容状态', c.title, `${c.status} → ${status}`);
  res.json(rowToContent(get('SELECT * FROM contents WHERE id = ?', [c.id])));
});

app.delete('/api/contents/:id', (req, res) => {
  const c = get('SELECT * FROM contents WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '内容不存在');
  run('DELETE FROM contents WHERE id = ?', [c.id]);
  audit(actorOf(req), '删除内容', c.title, `内容 #${c.id}`);
  res.json({ ok: true });
});

/* ============================ 运营策划 ============================ */
app.get('/api/holidays', (req, res) => res.json({ holidays: getHolidays() }));

function campaignWithProgress(c) {
  const tasks = all('SELECT * FROM tasks WHERE campaign_id = ?', [c.id]);
  const done = tasks.filter((t) => t.status === 'done').length;
  return { ...rowToCampaign(c), tasks, taskTotal: tasks.length, taskDone: done, progress: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}

app.get('/api/campaigns', (req, res) => {
  const rows = all("SELECT * FROM campaigns ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'planning' THEN 1 ELSE 2 END, start_date ASC").map(campaignWithProgress);
  res.json({ campaigns: rows, summary: { total: rows.length, active: rows.filter((c) => c.status === 'active').length, planning: rows.filter((c) => c.status === 'planning').length, done: rows.filter((c) => c.status === 'done').length, totalBudget: rows.reduce((s, c) => s + (c.budget || 0), 0) } });
});

app.post('/api/campaigns/generate', wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.holiday) throw bad(400, '请选择节日');
  const plan = await generateCampaignPlan({ holiday: b.holiday, goal: b.goal || '', budget: Number(b.budget) || 30000, startDate: b.start_date || undefined, endDate: b.end_date || undefined, channels: Array.isArray(b.channels) && b.channels.length ? b.channels : ['小红书', '抖音', '天猫', '私域'], notes: b.notes || '' });
  res.json(plan);
}));

function spawnCampaignTasks(campaign, plan) {
  const created = [];
  const start = campaign.start_date || todayStr();
  for (const t of plan.tasks || []) {
    const title = `${campaign.holiday} · ${t.title}`;
    const exists = get('SELECT id FROM tasks WHERE campaign_id = ? AND title = ?', [campaign.id, title]);
    if (exists) continue;
    const due = addDaysStr(start, Math.max(0, Math.min(60, Number(t.dueOffset) || 0)));
    const r = run('INSERT INTO tasks (title, description, module, priority, status, assignee, due_date, campaign_id, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [title, t.description || '', ['内容', '视频', '商品', '运营', '客服', '数据'].includes(t.module) ? t.module : '运营', ['high', 'medium', 'low'].includes(t.priority) ? t.priority : 'medium', 'todo', t.assignee || '小星', due, campaign.id, '小星', localNow(), localNow()]);
    created.push({ id: r.lastId, title, module: t.module, priority: t.priority, assignee: t.assignee, due_date: due });
  }
  return created;
}

app.post('/api/campaigns', wrap(async (req, res) => {
  const b = req.body || {};
  const holiday = b.holiday || '圣诞节';
  let plan = b.plan;
  if (!plan || !plan.theme) {
    plan = await generateCampaignPlan({ holiday, goal: b.goal || '', budget: Number(b.budget) || 30000, startDate: b.start_date || undefined, endDate: b.end_date || undefined, channels: b.channels || ['小红书', '抖音', '天猫', '私域'], notes: b.notes || '' });
  }
  const start = b.start_date || plan.startDate || addDaysStr(todayStr(), 3);
  const end = b.end_date || plan.endDate || addDaysStr(start, 8);
  const title = b.title || plan.theme || `${holiday}活动方案`;
  const r = run('INSERT INTO campaigns (title, holiday, theme, start_date, end_date, status, plan, budget, goal, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [title, holiday, plan.theme || title, start, end, ['planning', 'active', 'done'].includes(b.status) ? b.status : 'planning', JSON.stringify({ ...plan, startDate: start, endDate: end }), Number(b.budget) || plan.totalBudget || 30000, b.goal || plan.goal || '', localNow()]);
  let tasks = [];
  if (b.spawn_tasks !== false) tasks = spawnCampaignTasks({ id: r.lastId, holiday, start_date: start }, plan);
  audit(actorOf(req), '保存活动方案', title, `活动 #${r.lastId}，派发 ${tasks.length} 项任务`);
  notify('新活动方案已保存', `《${title}》${tasks.length ? `，已派发 ${tasks.length} 项任务` : ''}。`, 'campaign');
  res.json({ campaign: campaignWithProgress(get('SELECT * FROM campaigns WHERE id = ?', [r.lastId])), tasks });
}));

app.put('/api/campaigns/:id', (req, res) => {
  const c = get('SELECT * FROM campaigns WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '活动不存在');
  const b = { ...c, ...req.body };
  run('UPDATE campaigns SET title=?, holiday=?, theme=?, start_date=?, end_date=?, status=?, budget=?, goal=? WHERE id=?', [b.title, b.holiday, b.theme, b.start_date, b.end_date, ['planning', 'active', 'done'].includes(b.status) ? b.status : c.status, Number(b.budget) || 0, b.goal || '', c.id]);
  audit(actorOf(req), '编辑活动', b.title, `活动 #${c.id}`);
  res.json(campaignWithProgress(get('SELECT * FROM campaigns WHERE id = ?', [c.id])));
});

app.patch('/api/campaigns/:id/status', (req, res) => {
  const c = get('SELECT * FROM campaigns WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '活动不存在');
  const status = ['planning', 'active', 'done'].includes(req.body.status) ? req.body.status : c.status;
  run('UPDATE campaigns SET status = ? WHERE id = ?', [status, c.id]);
  audit(actorOf(req), '更新活动状态', c.title, `${c.status} → ${status}`);
  res.json(campaignWithProgress(get('SELECT * FROM campaigns WHERE id = ?', [c.id])));
});

app.post('/api/campaigns/:id/spawn-tasks', (req, res) => {
  const c = get('SELECT * FROM campaigns WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '活动不存在');
  const plan = parseJson(c.plan, {});
  const tasks = spawnCampaignTasks(c, plan);
  audit(actorOf(req), '活动一键派发任务', c.title, `新增 ${tasks.length} 项任务`);
  res.json({ tasks, count: tasks.length });
});

app.delete('/api/campaigns/:id', (req, res) => {
  const c = get('SELECT * FROM campaigns WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '活动不存在');
  run('UPDATE tasks SET campaign_id = NULL WHERE campaign_id = ?', [c.id]);
  run('DELETE FROM campaigns WHERE id = ?', [c.id]);
  audit(actorOf(req), '删除活动', c.title, `活动 #${c.id}`);
  res.json({ ok: true });
});

/* ============================ 任务中心 ============================ */
app.get('/api/tasks', (req, res) => {
  const { status = '', module = '', assignee = '', search = '' } = req.query;
  let rows = all('SELECT t.*, c.title AS campaign_title FROM tasks t LEFT JOIN campaigns c ON c.id = t.campaign_id ORDER BY CASE t.status WHEN \'doing\' THEN 0 WHEN \'todo\' THEN 1 ELSE 2 END, CASE t.priority WHEN \'high\' THEN 0 WHEN \'medium\' THEN 1 ELSE 2 END, t.due_date ASC').map((t) => ({ ...t }));
  const allRows = rows;
  if (status) rows = rows.filter((t) => t.status === status);
  if (module) rows = rows.filter((t) => t.module === module);
  if (assignee) rows = rows.filter((t) => t.assignee === assignee);
  if (search) {
    const s = String(search).toLowerCase();
    rows = rows.filter((t) => t.title.toLowerCase().includes(s) || (t.description || '').toLowerCase().includes(s));
  }
  const members = [...new Set(allRows.map((t) => t.assignee).filter(Boolean))];
  res.json({
    tasks: rows, members,
    summary: {
      total: allRows.length, todo: allRows.filter((t) => t.status === 'todo').length, doing: allRows.filter((t) => t.status === 'doing').length,
      done: allRows.filter((t) => t.status === 'done').length, high: allRows.filter((t) => t.priority === 'high' && t.status !== 'done').length,
      todayDue: allRows.filter((t) => t.status !== 'done' && t.due_date <= todayStr()).length,
      completion: allRows.length ? Math.round((allRows.filter((t) => t.status === 'done').length / allRows.length) * 100) : 0,
    },
  });
});

function taskPayload(b) {
  const title = String(b.title || '').trim();
  if (!title) throw bad(400, '请填写任务标题');
  return {
    title, description: String(b.description || ''), module: ['内容', '视频', '商品', '运营', '客服', '数据'].includes(b.module) ? b.module : '运营',
    priority: ['high', 'medium', 'low'].includes(b.priority) ? b.priority : 'medium', status: ['todo', 'doing', 'done'].includes(b.status) ? b.status : 'todo',
    assignee: String(b.assignee || '小星').trim(), due_date: /^\d{4}-\d{2}-\d{2}$/.test(b.due_date || '') ? b.due_date : addDaysStr(todayStr(), 2), campaign_id: b.campaign_id || null,
  };
}

app.post('/api/tasks', (req, res) => {
  const t = taskPayload(req.body || {});
  const r = run('INSERT INTO tasks (title, description, module, priority, status, assignee, due_date, campaign_id, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [t.title, t.description, t.module, t.priority, t.status, t.assignee, t.due_date, t.campaign_id, actorOf(req), localNow(), localNow()]);
  audit(actorOf(req), '创建任务', t.title, `负责人 ${t.assignee}，截止 ${t.due_date}`);
  res.json(get('SELECT * FROM tasks WHERE id = ?', [r.lastId]));
});

app.put('/api/tasks/:id', (req, res) => {
  const old = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
  if (!old) throw bad(404, '任务不存在');
  const t = taskPayload({ ...old, ...req.body });
  run('UPDATE tasks SET title=?, description=?, module=?, priority=?, status=?, assignee=?, due_date=?, campaign_id=?, updated_at=? WHERE id=?', [t.title, t.description, t.module, t.priority, t.status, t.assignee, t.due_date, t.campaign_id || null, localNow(), old.id]);
  audit(actorOf(req), '编辑任务', t.title, `任务 #${old.id}`);
  res.json(get('SELECT * FROM tasks WHERE id = ?', [old.id]));
});

app.patch('/api/tasks/:id/status', (req, res) => {
  const t = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
  if (!t) throw bad(404, '任务不存在');
  const status = ['todo', 'doing', 'done'].includes(req.body.status) ? req.body.status : t.status;
  run('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', [status, localNow(), t.id]);
  audit(actorOf(req), '更新任务状态', t.title, `${t.status} → ${status}`);
  res.json(get('SELECT * FROM tasks WHERE id = ?', [t.id]));
});

app.delete('/api/tasks/:id', (req, res) => {
  const t = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
  if (!t) throw bad(404, '任务不存在');
  run('DELETE FROM tasks WHERE id = ?', [t.id]);
  audit(actorOf(req), '删除任务', t.title, `任务 #${t.id}`);
  res.json({ ok: true });
});

app.post('/api/tasks/auto-plan', wrap(async (req, res) => {
  const out = await executeTool('auto_plan_tasks', { focus: req.body?.focus || '' }, { artifacts: [], artifactKeys: new Set() });
  if (out.error) throw bad(400, out.error);
  audit(actorOf(req), 'AI 自动排期', `${out.result.count} 项任务`, out.result.created.map((t) => t.title).join('、'));
  res.json(out.result);
}));

/* ============================ 数据分析 ============================ */
app.get('/api/analytics', (req, res) => {
  res.json(getAnalytics(req.query.days));
});

app.post('/api/analytics/insights', wrap(async (req, res) => {
  const days = [7, 30, 90].includes(Number(req.body?.days)) ? Number(req.body.days) : 30;
  const a = getAnalytics(days);
  const out = await generateInsights(a);
  res.json({ ...out, days, generatedAt: localNow() });
}));

app.get('/api/analytics/export', (req, res) => {
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const a = getAnalytics(days);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [];
  lines.push('星次元经营数据报告');
  lines.push(`统计周期,${a.range.start} ~ ${a.range.end}（近 ${days} 天）`);
  lines.push('');
  lines.push('核心指标,数值');
  lines.push(`GMV,${a.kpi.gmv}`);
  lines.push(`GMV环比(%),${a.kpi.gmvGrowth}`);
  lines.push(`订单数,${a.kpi.orders}`);
  lines.push(`客单价,${a.kpi.aov}`);
  lines.push(`退款率(%),${a.kpi.refundRate}`);
  lines.push(`AI自动接待率(%),${a.kpi.autoRate}`);
  lines.push('');
  lines.push('日期,GMV,订单数');
  for (const s of a.series) lines.push(`${s.date},${s.gmv},${s.orders}`);
  lines.push('');
  lines.push('渠道,GMV,订单数,占比(%)');
  for (const c of a.channels) lines.push(`${esc(c.name)},${c.gmv},${c.orders},${c.pct}`);
  lines.push('');
  lines.push('品类,GMV,销量');
  for (const c of a.categories) lines.push(`${esc(c.name)},${c.gmv},${c.qty}`);
  lines.push('');
  lines.push('热销商品,品类,销量,GMV');
  for (const p of a.topProducts) lines.push(`${esc(p.name)},${esc(p.category)},${p.qty},${p.gmv}`);
  lines.push('');
  lines.push('客户咨询意图,会话数,占比(%)');
  for (const i of a.intents) lines.push(`${esc(i.name)},${i.count},${i.pct}`);
  const csv = `\uFEFF${lines.join('\r\n')}`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="xingciyuan-report-${todayStr()}.csv"`);
  res.send(csv);
});

app.post('/api/analytics/import', upload.single('file'), (req, res) => {
  if (!req.file) throw bad(400, '请选择 CSV 文件');
  let text = fs.readFileSync(req.file.path, 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw bad(400, 'CSV 至少需要表头和一行数据');
  const parseLine = (line) => {
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
  const findIdx = (keys) => headers.findIndex((h) => keys.some((k) => h === k || h.includes(k)));
  const idx = {
    date: findIdx(['日期', 'date', '时间', 'time']), product: findIdx(['商品', 'product', '商品名称', 'name']), category: findIdx(['品类', 'category']),
    channel: findIdx(['渠道', 'channel']), amount: findIdx(['金额', 'amount', 'gmv', '销售额']), quantity: findIdx(['数量', 'quantity', 'qty']),
    customer: findIdx(['客户', 'customer', '买家']), status: findIdx(['状态', 'status']),
  };
  if (idx.date < 0 || idx.product < 0 || idx.amount < 0) throw bad(400, 'CSV 表头至少需要包含：日期、商品、金额（支持中英文表头）');
  const products = all('SELECT * FROM products');
  let imported = 0, skipped = 0;
  const validStatus = { paid: 'paid', shipped: 'shipped', done: 'done', refunded: 'refunded', 已支付: 'paid', 已发货: 'shipped', 已完成: 'done', 已退款: 'refunded' };
  getDb().exec('BEGIN');
  try {
    for (let li = 1; li < lines.length; li++) {
      const cols = parseLine(lines[li]);
      const ds = (cols[idx.date] || '').slice(0, 10);
      const pname = cols[idx.product] || '';
      const amount = Number(cols[idx.amount]);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ds) || !pname || !Number.isFinite(amount) || amount < 0) { skipped++; continue; }
      const prod = products.find((p) => p.name === pname) || products.find((p) => pname.includes(p.name.slice(0, 4))) || null;
      const category = (idx.category >= 0 && cols[idx.category]) || prod?.category || '其他';
      const channel = (idx.channel >= 0 && cols[idx.channel]) || '其他';
      const qty = Math.max(1, Math.round(Number(idx.quantity >= 0 ? cols[idx.quantity] : 1) || 1));
      const customer = (idx.customer >= 0 && cols[idx.customer]) || '导入客户';
      const status = validStatus[(idx.status >= 0 ? cols[idx.status] : '') || ''] || (validStatus[(idx.status >= 0 ? cols[idx.status] : '') || ''] || 'done');
      const seq = imported + 1;
      run('INSERT INTO orders (order_no, product_id, product_name, category, channel, amount, quantity, customer_name, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [`IMP${ds.replace(/-/g, '')}${String(Date.now()).slice(-5)}${seq}`, prod?.id || null, pname, category, channel, r2(amount), qty, customer, status, `${ds} 12:00:00`]);
      imported++;
    }
    getDb().exec('COMMIT');
  } catch (e) {
    getDb().exec('ROLLBACK');
    throw e;
  } finally {
    try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
  }
  // 回填近 30 天商品销量
  const from30 = `${addDaysStr(todayStr(), -29)} 00:00:00`;
  for (const p of all('SELECT * FROM products')) {
    const s = get("SELECT COUNT(*) AS c, COALESCE(SUM(quantity),0) AS q, COALESCE(SUM(amount),0) AS g FROM orders WHERE product_id = ? AND created_at >= ? AND status != 'refunded'", [p.id, from30]);
    run('UPDATE products SET sales = ?, gmv = ? WHERE id = ?', [Number(s.q), r2(Number(s.g)), p.id]);
  }
  audit(actorOf(req), '导入销售数据', req.file.originalname, `成功 ${imported} 条，跳过 ${skipped} 条`);
  res.json({ imported, skipped, total: lines.length - 1 });
});

/* ============================ 智能客服 ============================ */
app.get('/api/conversations', (req, res) => {
  const { status = '', search = '' } = req.query;
  let rows = all('SELECT * FROM conversations ORDER BY last_message_at DESC').map((c) => {
    const last = get('SELECT content, role, created_at FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', [c.id]);
    return { ...c, last_message: last?.content || '', last_role: last?.role || '', message_count: Number(get('SELECT COUNT(*) AS c FROM messages WHERE conversation_id = ?', [c.id]).c) };
  });
  const allRows = rows;
  if (status) rows = rows.filter((c) => c.status === status);
  if (search) {
    const s = String(search).toLowerCase();
    rows = rows.filter((c) => c.customer_name.toLowerCase().includes(s) || (c.last_message || '').toLowerCase().includes(s));
  }
  res.json({ conversations: rows, summary: { total: allRows.length, ai: allRows.filter((c) => c.status === 'ai').length, human: allRows.filter((c) => c.status === 'human').length, closed: allRows.filter((c) => c.status === 'closed').length, unread: allRows.reduce((s, c) => s + (c.unread || 0), 0) } });
});

app.post('/api/conversations', wrap(async (req, res) => {
  const b = req.body || {};
  const name = String(b.customer_name || '').trim() || '新客户';
  const colors = ['#b85c38', '#a8680a', '#0e8fa8', '#18a87c', '#f2a81d', '#d97706'];
  const first = String(b.message || '').trim();
  const r = run('INSERT INTO conversations (customer_name, avatar_color, channel, intent, sentiment, status, unread, last_message_at, created_at) VALUES (?,?,?,?,?,?,?,?,?)', [name, colors[Math.floor(Math.random() * colors.length)], b.channel || '小红书', first ? detectIntent(first) : '其他咨询', first ? detectSentiment(first) : 'neutral', 'ai', first ? 1 : 0, localNow(), localNow()]);
  let auto = null;
  if (first) {
    run('INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?,?,?,?)', [r.lastId, 'customer', first, localNow()]);
    const store = getStoreConfig();
    if (store.serviceAutoReply !== false) {
      const conv = get('SELECT * FROM conversations WHERE id = ?', [r.lastId]);
      const out = await executeTool('reply_customer', { conversation_id: conv.id }, { artifacts: [], artifactKeys: new Set() });
      auto = out.result?.replies?.[0] || null;
    }
  }
  audit(actorOf(req), '新建客服会话', name, b.channel || '小红书');
  res.json({ conversation: get('SELECT * FROM conversations WHERE id = ?', [r.lastId]), autoReply: auto });
}));

app.get('/api/conversations/:id/messages', (req, res) => {
  const c = get('SELECT * FROM conversations WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '会话不存在');
  const messages = all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC', [c.id]);
  const lastCustomer = [...messages].reverse().find((m) => m.role === 'customer');
  const kb = lastCustomer ? searchKb(lastCustomer.content) : null;
  const suggestions = kb ? [kb, ...all('SELECT * FROM kb WHERE enabled = 1 AND id != ? ORDER BY hits DESC LIMIT 2', [kb.id])] : all('SELECT * FROM kb WHERE enabled = 1 ORDER BY hits DESC LIMIT 3');
  res.json({ conversation: c, messages, matchedKb: kb, suggestions });
});

app.post('/api/conversations/:id/messages', wrap(async (req, res) => {
  const c = get('SELECT * FROM conversations WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '会话不存在');
  const content = String(req.body?.content || '').trim();
  if (!content) throw bad(400, '请输入消息内容');
  const role = req.body.role === 'customer' ? 'customer' : 'agent';
  run('INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?,?,?,?)', [c.id, role, content, localNow()]);
  let autoReply = null;
  if (role === 'customer') {
    const sentiment = detectSentiment(content);
    const intent = detectIntent(content);
    run('UPDATE conversations SET last_message_at = ?, unread = unread + 1, intent = ?, sentiment = ? WHERE id = ?', [localNow(), intent, sentiment, c.id]);
    const store = getStoreConfig();
    if (store.serviceAutoReply !== false && req.body.autoReply !== false) {
      const out = await executeTool('reply_customer', { conversation_id: c.id }, { artifacts: [], artifactKeys: new Set() });
      autoReply = out.result?.replies?.[0] || null;
    }
  } else {
    run('UPDATE conversations SET last_message_at = ?, unread = 0 WHERE id = ?', [localNow(), c.id]);
    audit(actorOf(req), '回复客户', c.customer_name, content.slice(0, 40));
  }
  res.json({ messages: all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC', [c.id]), conversation: get('SELECT * FROM conversations WHERE id = ?', [c.id]), autoReply });
}));

app.post('/api/conversations/:id/ai-reply', wrap(async (req, res) => {
  const c = get('SELECT * FROM conversations WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '会话不存在');
  const out = await executeTool('reply_customer', { conversation_id: c.id }, { artifacts: [], artifactKeys: new Set() });
  if (out.error) throw bad(400, out.error);
  res.json({ ...out.result, messages: all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC', [c.id]), conversation: get('SELECT * FROM conversations WHERE id = ?', [c.id]) });
}));

app.patch('/api/conversations/:id', (req, res) => {
  const c = get('SELECT * FROM conversations WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '会话不存在');
  const b = { ...c, ...req.body };
  run('UPDATE conversations SET status = ?, intent = ?, sentiment = ?, unread = ? WHERE id = ?', [['ai', 'human', 'closed'].includes(b.status) ? b.status : c.status, b.intent || c.intent, ['positive', 'neutral', 'negative'].includes(b.sentiment) ? b.sentiment : c.sentiment, Number.isFinite(Number(b.unread)) ? Number(b.unread) : c.unread, c.id]);
  if (req.body.status === 'human' && c.status !== 'human') run('INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?,?,?,?)', [c.id, 'system', `已转接人工客服 · ${actorOf(req)}`, localNow()]);
  audit(actorOf(req), '更新会话', c.customer_name, `状态 ${b.status || c.status}`);
  res.json(get('SELECT * FROM conversations WHERE id = ?', [c.id]));
});

app.delete('/api/conversations/:id', (req, res) => {
  const c = get('SELECT * FROM conversations WHERE id = ?', [req.params.id]);
  if (!c) throw bad(404, '会话不存在');
  run('DELETE FROM messages WHERE conversation_id = ?', [c.id]);
  run('DELETE FROM conversations WHERE id = ?', [c.id]);
  audit(actorOf(req), '删除会话', c.customer_name, `会话 #${c.id}`);
  res.json({ ok: true });
});

app.get('/api/kb', (req, res) => {
  const { search = '', category = '' } = req.query;
  let rows = all('SELECT * FROM kb ORDER BY hits DESC, id DESC');
  const allRows = rows;
  if (category) rows = rows.filter((k) => k.category === category);
  if (search) {
    const s = String(search).toLowerCase();
    rows = rows.filter((k) => k.question.toLowerCase().includes(s) || k.answer.toLowerCase().includes(s));
  }
  res.json({ kb: rows, categories: [...new Set(allRows.map((k) => k.category))], totalHits: allRows.reduce((s, k) => s + k.hits, 0) });
});
app.post('/api/kb', (req, res) => {
  const { question, answer, category = '其他' } = req.body || {};
  if (!String(question || '').trim() || !String(answer || '').trim()) throw bad(400, '请填写问题和答案');
  const r = run('INSERT INTO kb (question, answer, category, hits, enabled, created_at) VALUES (?,?,?,0,1,?)', [String(question).trim(), String(answer).trim(), category, localNow()]);
  audit(actorOf(req), '新增知识库', question, category);
  res.json(get('SELECT * FROM kb WHERE id = ?', [r.lastId]));
});
app.put('/api/kb/:id', (req, res) => {
  const k = get('SELECT * FROM kb WHERE id = ?', [req.params.id]);
  if (!k) throw bad(404, '知识库条目不存在');
  const b = { ...k, ...req.body };
  run('UPDATE kb SET question=?, answer=?, category=?, enabled=? WHERE id=?', [String(b.question).trim(), String(b.answer).trim(), b.category || '其他', b.enabled ? 1 : 0, k.id]);
  audit(actorOf(req), '编辑知识库', b.question, `条目 #${k.id}`);
  res.json(get('SELECT * FROM kb WHERE id = ?', [k.id]));
});
app.delete('/api/kb/:id', (req, res) => {
  const k = get('SELECT * FROM kb WHERE id = ?', [req.params.id]);
  if (!k) throw bad(404, '知识库条目不存在');
  run('DELETE FROM kb WHERE id = ?', [k.id]);
  audit(actorOf(req), '删除知识库', k.question, `条目 #${k.id}`);
  res.json({ ok: true });
});

/* ============================ 视频工坊 ============================ */
function latestRender(projectId) {
  return get('SELECT * FROM renders WHERE project_id = ? ORDER BY id DESC LIMIT 1', [projectId]) || null;
}
app.get('/api/videos', (req, res) => {
  const projects = all('SELECT * FROM video_projects ORDER BY id DESC').map((p) => {
    const proj = rowToProject(p);
    return { ...proj, latest_render: latestRender(p.id), dims: ratioDims(proj.ratio) };
  });
  const renders = all('SELECT r.*, p.title AS project_title FROM renders r LEFT JOIN video_projects p ON p.id = r.project_id ORDER BY r.id DESC LIMIT 12');
  res.json({ projects, renders, providers: getVideoProviders(), styles: ['sakura', 'galaxy', 'mint', 'sunset', 'lemon'] });
});

app.post('/api/videos', wrap(async (req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim() || '未命名视频项目';
  const ratio = ['9:16', '16:9', '1:1', '4:3'].includes(b.ratio) ? b.ratio : '9:16';
  const style = ['sakura', 'galaxy', 'mint', 'sunset', 'lemon'].includes(b.style) ? b.style : 'sakura';
  const provider = ['local', 'jimeng', 'vidu'].includes(b.provider) ? b.provider : 'local';
  const topic = String(b.topic || title).trim();
  const product = b.product_id ? get('SELECT * FROM products WHERE id = ?', [b.product_id]) : null;
  let storyboard = Array.isArray(b.storyboard) && b.storyboard.length ? b.storyboard : null;
  let engine = 'manual';
  if (!storyboard) {
    const out = await generateStoryboard({ topic, product, style, assets: all('SELECT * FROM assets') });
    storyboard = out.storyboard;
    engine = out.engine;
  }
  const bgmId = b.bgm_asset_id || get("SELECT id FROM assets WHERE name LIKE ? LIMIT 1", [style === 'galaxy' ? '%星夜轻音乐%' : '%元气节拍%'])?.id || null;
  const r = run('INSERT INTO video_projects (title, ratio, provider, style, bgm_asset_id, storyboard, cover, topic, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [title, ratio, provider, style, bgmId, JSON.stringify(storyboard), storyboard[0]?.materialUrl || '', topic, 'draft', localNow(), localNow()]);
  audit(actorOf(req), '新建视频项目', title, `${ratio} · ${storyboard.length} 个分镜`);
  res.json({ project: { ...rowToProject(get('SELECT * FROM video_projects WHERE id = ?', [r.lastId])), latest_render: null }, storyboardEngine: engine });
}));

app.get('/api/videos/:id', (req, res) => {
  const p = get('SELECT * FROM video_projects WHERE id = ?', [req.params.id]);
  if (!p) throw bad(404, '视频项目不存在');
  res.json({ project: rowToProject(p), renders: all('SELECT * FROM renders WHERE project_id = ? ORDER BY id DESC', [p.id]), dims: ratioDims(p.ratio) });
});

app.put('/api/videos/:id', (req, res) => {
  const p = get('SELECT * FROM video_projects WHERE id = ?', [req.params.id]);
  if (!p) throw bad(404, '视频项目不存在');
  const b = { ...rowToProject(p), ...req.body };
  if (b.storyboard && !Array.isArray(b.storyboard)) throw bad(400, '分镜数据格式错误');
  run('UPDATE video_projects SET title=?, ratio=?, provider=?, style=?, bgm_asset_id=?, storyboard=?, cover=?, topic=?, updated_at=? WHERE id=?', [String(b.title || p.title).trim(), ['9:16', '16:9', '1:1', '4:3'].includes(b.ratio) ? b.ratio : p.ratio, ['local', 'jimeng', 'vidu'].includes(b.provider) ? b.provider : p.provider, ['sakura', 'galaxy', 'mint', 'sunset', 'lemon'].includes(b.style) ? b.style : p.style, b.bgm_asset_id || null, JSON.stringify(b.storyboard || []), b.cover || p.cover || '', b.topic || p.topic || '', localNow(), p.id]);
  audit(actorOf(req), '保存视频项目', b.title || p.title, `${(b.storyboard || []).length} 个分镜`);
  res.json(rowToProject(get('SELECT * FROM video_projects WHERE id = ?', [p.id])));
});

app.post('/api/videos/:id/ai-storyboard', wrap(async (req, res) => {
  const p = get('SELECT * FROM video_projects WHERE id = ?', [req.params.id]);
  if (!p) throw bad(404, '视频项目不存在');
  const proj = rowToProject(p);
  const b = req.body || {};
  const topic = String(b.topic || proj.topic || proj.title).trim();
  const product = b.product_id ? get('SELECT * FROM products WHERE id = ?', [b.product_id]) : get('SELECT * FROM products WHERE ? LIKE \'%\' || name || \'%\' LIMIT 1', [topic]);
  const style = ['sakura', 'galaxy', 'mint', 'sunset', 'lemon'].includes(b.style) ? b.style : proj.style;
  const out = await generateStoryboard({ topic, product, style, assets: all('SELECT * FROM assets') });
  run('UPDATE video_projects SET storyboard=?, style=?, topic=?, cover=?, updated_at=? WHERE id=?', [JSON.stringify(out.storyboard), style, topic, out.storyboard[0]?.materialUrl || proj.cover, localNow(), p.id]);
  audit(actorOf(req), 'AI 生成分镜', proj.title, `${out.storyboard.length} 个镜头`);
  res.json({ storyboard: out.storyboard, engine: out.engine, project: rowToProject(get('SELECT * FROM video_projects WHERE id = ?', [p.id])) });
}));

app.delete('/api/videos/:id', (req, res) => {
  const p = get('SELECT * FROM video_projects WHERE id = ?', [req.params.id]);
  if (!p) throw bad(404, '视频项目不存在');
  run('DELETE FROM renders WHERE project_id = ?', [p.id]);
  run('DELETE FROM video_projects WHERE id = ?', [p.id]);
  audit(actorOf(req), '删除视频项目', p.title, `项目 #${p.id}`);
  res.json({ ok: true });
});

app.post('/api/videos/:id/render', (req, res) => {
  const render = startRender(Number(req.params.id), req.body?.provider || undefined);
  audit(actorOf(req), '启动视频渲染', `项目 #${req.params.id}`, `渲染 #${render.id} · ${render.provider}`);
  res.json(render);
});

app.get('/api/renders', (req, res) => {
  const rows = all('SELECT r.*, p.title AS project_title FROM renders r LEFT JOIN video_projects p ON p.id = r.project_id ORDER BY r.id DESC LIMIT 20');
  res.json({ renders: rows });
});
app.get('/api/renders/:id', (req, res) => {
  const r = get('SELECT r.*, p.title AS project_title FROM renders r LEFT JOIN video_projects p ON p.id = r.project_id WHERE r.id = ?', [req.params.id]);
  if (!r) throw bad(404, '渲染任务不存在');
  res.json(r);
});

app.get('/api/video-providers', (req, res) => res.json({ providers: getVideoProviders(), ffmpeg: ffmpegAvailable() }));
app.post('/api/video-providers/test', wrap(async (req, res) => {
  const provider = req.body?.provider || 'local';
  if (provider === 'local') {
    const ok = ffmpegAvailable();
    return res.json({ ok, message: ok ? '本地渲染引擎就绪：FFmpeg 可用，素材与 BGM 合成正常。' : '未检测到 ffmpeg，请安装 FFmpeg 并加入 PATH 后重试。' });
  }
  const cfg = getVideoConfig();
  const c = provider === 'jimeng' ? cfg.jimeng : provider === 'vidu' ? cfg.vidu : null;
  if (!c) throw bad(400, '未知的视频服务');
  if (!c.apiKey) return res.json({ ok: false, message: `尚未配置 ${provider === 'jimeng' ? '即梦 AI' : 'Vidu'} 的 API Key，请先保存配置。` });
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(c.baseUrl, { method: 'GET', signal: ctrl.signal });
    clearTimeout(timer);
    return res.json({ ok: true, message: `配置已保存，服务端点可访问（HTTP ${r.status}）。实际生成时将使用模型 ${c.model}。` });
  } catch (e) {
    return res.json({ ok: false, message: `配置已保存，但端点暂时无法访问：${e.name === 'AbortError' ? '请求超时' : e.message}` });
  }
}));

/* ============================ AI 智能体 ============================ */
app.get('/api/agent/capabilities', (req, res) => {
  res.json({ ...agentCapabilities(), runs: listAgentRuns(20), toolLabels: TOOL_LABELS });
});
app.get('/api/agent/runs', (req, res) => res.json({ runs: listAgentRuns(Number(req.query.limit) || 30) }));
app.get('/api/agent/runs/:id', (req, res) => {
  const r = getAgentRun(Number(req.params.id));
  if (!r) throw bad(404, '运行记录不存在');
  res.json(r);
});
app.post('/api/agent/chat', wrap(async (req, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  if (!prompt) throw bad(400, '请输入你想让小星完成的任务。');
  const runResult = await runAgent(prompt, { source: req.body?.source || 'web' });
  res.json(runResult);
}));

/* ============================ 设置 / 团队 / 通知 ============================ */
app.get('/api/settings', (req, res) => {
  res.json({ ai: publicAiConfig(), video: publicVideoConfig(), store: getStoreConfig(), engine: aiEngineLabel(), llmReady: isLlmReady(), videoProviders: getVideoProviders(), ffmpeg: ffmpegAvailable() });
});

app.put('/api/settings', (req, res) => {
  const b = req.body || {};
  if (b.ai) {
    const cur = getAiConfig();
    const next = { ...cur };
    for (const k of ['provider', 'baseUrl', 'model', 'temperature', 'systemPrompt']) if (b.ai[k] !== undefined) next[k] = b.ai[k];
    if (b.ai.clearKey) next.apiKey = '';
    else if (b.ai.apiKey && b.ai.apiKey !== '••••••••••••') next.apiKey = String(b.ai.apiKey).trim();
    if (!['local', 'openai'].includes(next.provider)) next.provider = 'local';
    next.temperature = Math.max(0, Math.min(1.5, Number(next.temperature) || 0.6));
    setSetting('ai', next);
  }
  if (b.video) {
    const cur = getVideoConfig();
    const next = { ...cur, provider: ['local', 'jimeng', 'vidu'].includes(b.video.provider) ? b.video.provider : cur.provider };
    for (const p of ['jimeng', 'vidu']) {
      if (b.video[p]) {
        next[p] = { ...cur[p] };
        for (const k of ['baseUrl', 'model']) if (b.video[p][k] !== undefined) next[p][k] = String(b.video[p][k]).trim();
        if (b.video[p].clearKey) next[p].apiKey = '';
        else if (b.video[p].apiKey && b.video[p].apiKey !== '••••••••••••') next[p].apiKey = String(b.video[p].apiKey).trim();
      }
    }
    setSetting('video', next);
  }
  if (b.store) {
    const cur = getStoreConfig();
    setSetting('store', { ...cur, ...b.store });
  }
  audit(actorOf(req), '更新系统设置', Object.keys(b).join(' / ') || '设置', '配置已保存');
  res.json({ ok: true, ai: publicAiConfig(), video: publicVideoConfig(), store: getStoreConfig(), engine: aiEngineLabel(), llmReady: isLlmReady(), videoProviders: getVideoProviders() });
});

app.post('/api/settings/test-ai', wrap(async (req, res) => {
  const b = req.body || {};
  const override = {};
  if (b.provider) override.provider = b.provider;
  if (b.baseUrl) override.baseUrl = b.baseUrl;
  if (b.model) override.model = b.model;
  if (b.apiKey && b.apiKey !== '••••••••••••') override.apiKey = b.apiKey;
  const out = await testAiConnection(override);
  res.json(out);
}));

app.get('/api/team', (req, res) => res.json({ members: all('SELECT * FROM team_members ORDER BY id') }));
app.post('/api/team', (req, res) => {
  const { name, role = '运营专员', department = '运营部', email = '' } = req.body || {};
  if (!String(name || '').trim()) throw bad(400, '请填写成员姓名');
  const colors = ['#a8680a', '#b85c38', '#0e8fa8', '#f2a81d', '#18a87c', '#d97706'];
  const r = run('INSERT INTO team_members (name, role, department, email, avatar_color, status, created_at) VALUES (?,?,?,?,?,?,?)', [String(name).trim(), role, department, email, colors[Math.floor(Math.random() * colors.length)], 'active', localNow()]);
  audit(actorOf(req), '添加团队成员', name, `${role} · ${department}`);
  res.json(get('SELECT * FROM team_members WHERE id = ?', [r.lastId]));
});
app.put('/api/team/:id', (req, res) => {
  const m = get('SELECT * FROM team_members WHERE id = ?', [req.params.id]);
  if (!m) throw bad(404, '成员不存在');
  const b = { ...m, ...req.body };
  run('UPDATE team_members SET name=?, role=?, department=?, email=?, status=? WHERE id=?', [b.name, b.role, b.department, b.email || '', ['active', 'away'].includes(b.status) ? b.status : 'active', m.id]);
  audit(actorOf(req), '编辑团队成员', b.name, b.role);
  res.json(get('SELECT * FROM team_members WHERE id = ?', [m.id]));
});
app.delete('/api/team/:id', (req, res) => {
  const m = get('SELECT * FROM team_members WHERE id = ?', [req.params.id]);
  if (!m) throw bad(404, '成员不存在');
  run('DELETE FROM team_members WHERE id = ?', [m.id]);
  audit(actorOf(req), '移除团队成员', m.name, m.role);
  res.json({ ok: true });
});

app.get('/api/notifications', (req, res) => {
  const notifications = all('SELECT * FROM notifications ORDER BY id DESC LIMIT 30');
  res.json({ notifications, unread: notifications.filter((n) => !n.read).length });
});
app.patch('/api/notifications/:id/read', (req, res) => {
  run('UPDATE notifications SET read = 1 WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});
app.post('/api/notifications/read-all', (req, res) => {
  run('UPDATE notifications SET read = 1 WHERE read = 0');
  res.json({ ok: true });
});

app.get('/api/audit-logs', (req, res) => {
  res.json({ logs: all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?', [Math.min(200, Number(req.query.limit) || 60)]) });
});

/* ============================ 手机扫码遥控 & WebSocket ============================ */
const rooms = new Map(); // sessionId -> Set<{ws, role, deviceName}>
const PAIR_TTL = 30 * 60 * 1000;

function validPair(token) {
  const r = get('SELECT * FROM pair_tokens WHERE token = ?', [token]);
  if (!r) return null;
  if (Date.parse(r.expires_at) < Date.now()) {
    run('DELETE FROM pair_tokens WHERE token = ?', [token]);
    return null;
  }
  return r;
}
function touchPair(token) {
  run('UPDATE pair_tokens SET expires_at = ? WHERE token = ?', [new Date(Date.now() + PAIR_TTL).toISOString(), token]);
}
function broadcast(sessionId, msg) {
  const set = rooms.get(sessionId);
  if (!set) return;
  const data = JSON.stringify(msg);
  for (const client of set) {
    if (client.ws.readyState === 1) client.ws.send(data);
  }
}
function presence(sessionId) {
  const set = rooms.get(sessionId) || new Set();
  let desktop = 0, mobile = 0;
  for (const c of set) { if (c.role === 'desktop') desktop++; if (c.role === 'mobile') mobile++; }
  broadcast(sessionId, { type: 'presence', desktop, mobile });
}

app.post('/api/pair/create', wrap(async (req, res) => {
  run('DELETE FROM pair_tokens WHERE expires_at < ?', [new Date().toISOString()]);
  const sessionId = crypto.randomUUID();
  const token = crypto.randomBytes(18).toString('hex');
  const hostKey = crypto.randomBytes(12).toString('hex');
  const deviceName = String(req.body?.deviceName || '手机遥控器').slice(0, 20);
  const expiresAt = new Date(Date.now() + PAIR_TTL).toISOString();
  run('INSERT INTO pair_tokens (token, session_id, host_key, expires_at, device_name, created_at) VALUES (?,?,?,?,?,?)', [token, sessionId, hostKey, expiresAt, deviceName, localNow()]);
  const lanIp = getLanIp();
  const mobileUrl = `http://${lanIp}:${PORT}/m?token=${token}`;
  const qrDataUrl = await QRCode.toDataURL(mobileUrl, { width: 600, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#14161b', light: '#FFFFFF' } });
  audit(actorOf(req), '生成手机遥控二维码', deviceName, `会话 ${sessionId.slice(0, 8)}`);
  res.json({ sessionId, token, hostKey, deviceName, mobileUrl, qrDataUrl, expiresAt, lanIp, port: PORT });
}));

app.get('/api/pair/:token', (req, res) => {
  const r = validPair(req.params.token);
  if (!r) throw bad(410, '二维码已过期，请在电脑端重新生成');
  touchPair(r.token);
  res.json({ valid: true, sessionId: r.session_id, deviceName: r.device_name, expiresAt: new Date(Date.now() + PAIR_TTL).toISOString(), store: getStoreConfig() });
});

function remoteState() {
  const d = getDashboard();
  const a = getAnalytics(30);
  return {
    kpi: d.kpi, salesTrend: d.salesTrend.slice(-7), channels: d.channels, activeCampaign: d.activeCampaign ? { id: d.activeCampaign.id, title: d.activeCampaign.title, holiday: d.activeCampaign.holiday, progress: d.activeCampaign.progress, taskTotal: d.activeCampaign.taskTotal, taskDone: d.activeCampaign.taskDone, start_date: d.activeCampaign.start_date, end_date: d.activeCampaign.end_date } : null,
    products: all('SELECT id, name, sku, category, price, stock, status, image, sales FROM products ORDER BY id DESC'),
    tasks: all('SELECT id, title, module, priority, status, assignee, due_date FROM tasks ORDER BY CASE status WHEN \'doing\' THEN 0 WHEN \'todo\' THEN 1 ELSE 2 END, due_date ASC').slice(0, 30),
    conversations: all('SELECT * FROM conversations ORDER BY last_message_at DESC').map((c) => ({ ...c, last_message: get('SELECT content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1', [c.id])?.content || '' })).slice(0, 12),
    videos: all('SELECT id, title, ratio, status, cover, provider FROM video_projects ORDER BY id DESC').slice(0, 8),
    holidays: getHolidays().slice(0, 4),
    lowStock: d.lowStock,
    store: getStoreConfig(),
    updatedAt: localNow(),
  };
}

app.get('/api/remote/:token/state', (req, res) => {
  const r = validPair(req.params.token);
  if (!r) throw bad(410, '二维码已过期，请在电脑端重新生成');
  touchPair(r.token);
  res.json({ ...remoteState(), sessionId: r.session_id, expiresAt: new Date(Date.now() + PAIR_TTL).toISOString() });
});

app.post('/api/remote/:token/command', wrap(async (req, res) => {
  const pair = validPair(req.params.token);
  if (!pair) throw bad(410, '二维码已过期，请在电脑端重新生成');
  touchPair(pair.token);
  const { type, payload = {} } = req.body || {};
  const sessionId = pair.session_id;
  const actor = '手机遥控';
  const done = (data, extra = {}) => res.json({ ok: true, ...data, ...extra });

  if (type === 'navigate') {
    const pages = ['dashboard', 'agent', 'content', 'video', 'products', 'assets', 'campaigns', 'tasks', 'analytics', 'service', 'settings'];
    const page = pages.includes(payload.page) ? payload.page : null;
    if (!page) throw bad(400, '未知页面');
    broadcast(sessionId, { type: 'remote:navigate', page, message: '手机遥控已切换页面' });
    audit(actor, '手机遥控切换页面', page, '');
    return done({ page });
  }
  if (type === 'agent_chat') {
    const prompt = String(payload.prompt || '').trim();
    if (!prompt) throw bad(400, '请输入指令');
    const r = await runAgent(prompt, { source: 'mobile' });
    broadcast(sessionId, { type: 'remote:agent', run: { id: r.id, prompt: r.prompt, title: r.title, summary: r.summary, artifacts: r.artifacts, steps: r.steps.map((s) => ({ tool: s.tool, title: s.title, status: s.status })), engine: r.engine }, message: '小星已在手机端完成指令' });
    return done({ run: r });
  }
  if (type === 'product_toggle') {
    const p = get('SELECT * FROM products WHERE id = ?', [payload.productId]);
    if (!p) throw bad(404, '商品不存在');
    const status = payload.status === 'on' ? 'on' : 'off';
    run('UPDATE products SET status = ?, updated_at = ? WHERE id = ?', [status, localNow(), p.id]);
    broadcast(sessionId, { type: 'remote:refresh', reason: 'product', message: `手机已将「${p.name}」${status === 'on' ? '上架' : '下架'}`, data: { productId: p.id, status } });
    audit(actor, status === 'on' ? '手机遥控上架商品' : '手机遥控下架商品', p.name, '');
    return done({ product: rowToProduct(get('SELECT * FROM products WHERE id = ?', [p.id])) });
  }
  if (type === 'task_status') {
    const t = get('SELECT * FROM tasks WHERE id = ?', [payload.taskId]);
    if (!t) throw bad(404, '任务不存在');
    const status = ['todo', 'doing', 'done'].includes(payload.status) ? payload.status : 'done';
    run('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', [status, localNow(), t.id]);
    const label = { todo: '待办', doing: '进行中', done: '已完成' }[status];
    broadcast(sessionId, { type: 'remote:refresh', reason: 'task', message: `手机已把任务「${t.title.slice(0, 16)}」更新为${label}`, data: { taskId: t.id, status } });
    audit(actor, '手机遥控更新任务', t.title, status);
    return done({ task: get('SELECT * FROM tasks WHERE id = ?', [t.id]) });
  }
  if (type === 'task_create') {
    const title = String(payload.title || '').trim();
    if (!title) throw bad(400, '请填写任务标题');
    const r = run('INSERT INTO tasks (title, description, module, priority, status, assignee, due_date, campaign_id, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [title, payload.description || '来自手机遥控创建', ['内容', '视频', '商品', '运营', '客服', '数据'].includes(payload.module) ? payload.module : '运营', 'medium', 'todo', payload.assignee || '小星', addDaysStr(todayStr(), 1), null, actor, localNow(), localNow()]);
    broadcast(sessionId, { type: 'remote:refresh', reason: 'task', message: `手机新建了任务「${title.slice(0, 18)}」`, data: { taskId: r.lastId } });
    audit(actor, '手机遥控创建任务', title, '');
    return done({ task: get('SELECT * FROM tasks WHERE id = ?', [r.lastId]) });
  }
  if (type === 'customer_ai_reply') {
    const c = get('SELECT * FROM conversations WHERE id = ?', [payload.conversationId]);
    if (!c) throw bad(404, '会话不存在');
    const out = await executeTool('reply_customer', { conversation_id: c.id }, { artifacts: [], artifactKeys: new Set() });
    if (out.error) throw bad(400, out.error);
    broadcast(sessionId, { type: 'remote:refresh', reason: 'conversation', message: `手机已用 AI 回复「${c.customer_name}」`, data: { conversationId: c.id } });
    return done({ result: out.result });
  }
  if (type === 'customer_send') {
    const c = get('SELECT * FROM conversations WHERE id = ?', [payload.conversationId]);
    if (!c) throw bad(404, '会话不存在');
    const content = String(payload.content || '').trim();
    if (!content) throw bad(400, '请输入回复内容');
    run('INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?,?,?,?)', [c.id, 'agent', content, localNow()]);
    run('UPDATE conversations SET unread = 0, last_message_at = ? WHERE id = ?', [localNow(), c.id]);
    broadcast(sessionId, { type: 'remote:refresh', reason: 'conversation', message: `手机已回复「${c.customer_name}」`, data: { conversationId: c.id } });
    audit(actor, '手机遥控回复客户', c.customer_name, content.slice(0, 30));
    return done({ ok: true });
  }
  if (type === 'content_generate_save') {
    const out = await executeTool('generate_content', {
      type: payload.type || 'post', topic: payload.topic || '星次元好物分享', channel: payload.channel || '', tone: payload.tone || '元气种草',
      product_name: payload.product_name || undefined, schedule: !!payload.schedule,
    }, { artifacts: [], artifactKeys: new Set() });
    if (out.error) throw bad(400, out.error);
    broadcast(sessionId, { type: 'remote:refresh', reason: 'content', message: `手机已生成内容《${out.result.title.slice(0, 18)}》`, data: { contentId: out.result.id } });
    return done({ result: out.result });
  }
  if (type === 'video_render') {
    const render = startRender(Number(payload.projectId), payload.provider || 'local');
    broadcast(sessionId, { type: 'remote:refresh', reason: 'video', message: `手机已启动视频渲染 #${render.id}`, data: { projectId: payload.projectId, renderId: render.id } });
    audit(actor, '手机遥控启动视频渲染', `项目 #${payload.projectId}`, `渲染 #${render.id}`);
    return done({ render });
  }
  if (type === 'refresh') {
    broadcast(sessionId, { type: 'remote:refresh', reason: 'manual', message: '手机已刷新桌面端数据' });
    return done({ ok: true });
  }
  throw bad(400, `不支持的遥控指令：${type}`);
}));

/* ============================ 静态资源与前端 ============================ */
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '1h' }));
app.use('/renders', express.static(path.join(DATA_DIR, 'renders'), { maxAge: '1h' }));
if (fs.existsSync(WEB_DIST)) app.use(express.static(WEB_DIST, { maxAge: '1h', index: false }));

app.use('/api', (req, res) => res.status(404).json({ error: '接口不存在' }));
app.get('*', (req, res) => {
  const indexFile = path.join(WEB_DIST, 'index.html');
  if (fs.existsSync(indexFile)) return res.sendFile(indexFile);
  res.status(503).send('<h3>前端尚未构建</h3><p>请运行 <code>npm run build</code>，或直接双击 <code>start.bat</code> 一键启动。</p>');
});

// 统一错误处理
app.use((err, req, res, next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  const message = err.code === 'LIMIT_FILE_SIZE' ? '文件超过 300MB 上限' : err.message || '服务器内部错误';
  if (status >= 500) console.error('[API ERROR]', req.method, req.url, err);
  res.status(status).json({ error: message });
});

/* ============================ WebSocket 实时通道 ============================ */
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws, req) => {
  let params;
  try { params = new URL(req.url, 'http://localhost').searchParams; } catch { ws.close(4000, 'bad request'); return; }
  const session = params.get('session') || '';
  const role = params.get('role') === 'mobile' ? 'mobile' : 'desktop';
  const pair = get('SELECT * FROM pair_tokens WHERE session_id = ?', [session]);
  const valid = pair && (role === 'mobile' ? params.get('token') === pair.token : params.get('hostKey') === pair.host_key) && Date.parse(pair.expires_at) > Date.now();
  if (!valid) { ws.close(4001, 'unauthorized'); return; }
  const client = { ws, role, deviceName: pair.device_name };
  if (!rooms.has(session)) rooms.set(session, new Set());
  rooms.get(session).add(client);
  ws.send(JSON.stringify({ type: 'connected', role, session }));
  presence(session);
  ws.on('message', (raw) => {
    try {
      const m = JSON.parse(raw.toString());
      if (m.type === 'ping') ws.send(JSON.stringify({ type: 'pong', t: Date.now() }));
    } catch { /* ignore */ }
  });
  ws.on('close', () => {
    const set = rooms.get(session);
    if (set) { set.delete(client); if (!set.size) rooms.delete(session); }
    presence(session);
  });
  ws.on('error', () => { /* ignore */ });
});

/* ============================ 启动 ============================ */
async function bootstrap() {
  const seeded = await seedIfEmpty();
  if (process.env.SKIP_SAMPLE_RENDER !== '1') {
    try { await ensureSampleRender(); } catch (e) { console.warn('[sample-render]', e.message); }
  }
  server.listen(PORT, HOST, () => {
    const lan = getLanIp();
    console.log(`\n🌟 星次元 · AI 电商智能体驾驶舱 已启动`);
    console.log(`   本机访问:   http://localhost:${PORT}`);
    console.log(`   局域网访问: http://${lan}:${PORT}  （手机需与电脑连接同一 Wi-Fi）`);
    console.log(`   AI 引擎:    ${aiEngineLabel()} ｜ 本地渲染: ${ffmpegAvailable() ? '可用' : '未检测到 ffmpeg'}`);
    console.log(`   数据目录:   ${DATA_DIR}${seeded ? '（已初始化演示数据）' : ''}\n`);
  });
}

bootstrap().catch((e) => { console.error('启动失败：', e); process.exit(1); });
