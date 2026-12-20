// 星次元 · SQLite 数据层（使用 Node 22 内置 node:sqlite，零原生依赖）
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

let db = null;
let dataDir = '';

export const pad = (n) => String(n).padStart(2, '0');

export function localNow(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
export function dateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function addDays(date, n) {
  const d = new Date(typeof date === 'string' ? `${date}T00:00:00` : date);
  d.setDate(d.getDate() + n);
  return d;
}
export function addDaysStr(date, n) {
  return dateStr(addDays(date, n));
}
export function todayStr() {
  return dateStr(new Date());
}

export function initDb(dir) {
  dataDir = dir;
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'uploads', 'seed'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'renders'), { recursive: true });
  db = new DatabaseSync(path.join(dataDir, 'xingciyuan.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, sku TEXT UNIQUE, category TEXT,
      price REAL, cost REAL, stock INTEGER DEFAULT 0, status TEXT DEFAULT 'off',
      sales INTEGER DEFAULT 0, gmv REAL DEFAULT 0, rating REAL DEFAULT 4.9,
      image TEXT, tags TEXT DEFAULT '[]', description TEXT, created_at TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, type TEXT, mime TEXT, size INTEGER DEFAULT 0,
      url TEXT, thumb_url TEXT, tags TEXT DEFAULT '[]', source TEXT DEFAULT 'upload', created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS contents (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, type TEXT, channel TEXT, status TEXT DEFAULT 'draft',
      body TEXT, excerpt TEXT, cover TEXT, scheduled_at TEXT, product_id INTEGER, campaign_id INTEGER,
      tags TEXT DEFAULT '[]', created_at TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, holiday TEXT, theme TEXT, start_date TEXT, end_date TEXT,
      status TEXT DEFAULT 'planning', plan TEXT, budget REAL DEFAULT 0, goal TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, description TEXT, module TEXT, priority TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'todo', assignee TEXT, due_date TEXT, campaign_id INTEGER, created_by TEXT, created_at TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT, customer_name TEXT, avatar_color TEXT, channel TEXT, intent TEXT,
      sentiment TEXT DEFAULT 'neutral', status TEXT DEFAULT 'ai', unread INTEGER DEFAULT 0,
      last_message_at TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER, role TEXT, content TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS kb (
      id INTEGER PRIMARY KEY AUTOINCREMENT, question TEXT, answer TEXT, category TEXT, hits INTEGER DEFAULT 0,
      enabled INTEGER DEFAULT 1, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT, order_no TEXT, product_id INTEGER, product_name TEXT, category TEXT,
      channel TEXT, amount REAL, quantity INTEGER, customer_name TEXT, status TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS agent_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, prompt TEXT, status TEXT, steps TEXT DEFAULT '[]',
      summary TEXT, artifacts TEXT DEFAULT '[]', engine TEXT, duration_ms INTEGER DEFAULT 0, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS video_projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, ratio TEXT DEFAULT '9:16', provider TEXT DEFAULT 'local',
      style TEXT DEFAULT 'sakura', bgm_asset_id INTEGER, storyboard TEXT DEFAULT '[]', cover TEXT, topic TEXT,
      status TEXT DEFAULT 'draft', created_at TEXT, updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS renders (
      id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER, provider TEXT, status TEXT DEFAULT 'queued',
      progress INTEGER DEFAULT 0, output_url TEXT, error TEXT, prompt TEXT, duration REAL DEFAULT 0,
      created_at TEXT, completed_at TEXT
    );
    CREATE TABLE IF NOT EXISTS team_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, role TEXT, department TEXT, email TEXT,
      status TEXT DEFAULT 'active', avatar_color TEXT DEFAULT '#a8680a', created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT, action TEXT, target TEXT, detail TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS pair_tokens (
      token TEXT PRIMARY KEY, session_id TEXT, host_key TEXT, expires_at TEXT, device_name TEXT, created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, type TEXT DEFAULT 'info', read INTEGER DEFAULT 0, created_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
  `);
  return db;
}

export function getDb() {
  if (!db) throw new Error('DB not initialized');
  return db;
}
export function getDataDir() {
  return dataDir;
}

export function all(sql, params = []) {
  return db.prepare(sql).all(...params);
}
export function get(sql, params = []) {
  return db.prepare(sql).get(...params);
}
export function run(sql, params = []) {
  const r = db.prepare(sql).run(...params);
  return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
}

export function parseJson(v, fallback) {
  if (v == null) return fallback;
  if (typeof v === 'object') return v;
  try {
    return JSON.parse(v);
  } catch {
    return fallback;
  }
}

export function rowToProduct(r) {
  if (!r) return null;
  return { ...r, tags: parseJson(r.tags, []) };
}
export function rowToContent(r) {
  if (!r) return null;
  return { ...r, tags: parseJson(r.tags, []) };
}
export function rowToAsset(r) {
  if (!r) return null;
  return { ...r, tags: parseJson(r.tags, []) };
}
export function rowToCampaign(r) {
  if (!r) return null;
  return { ...r, plan: parseJson(r.plan, {}) };
}
export function rowToProject(r) {
  if (!r) return null;
  return { ...r, storyboard: parseJson(r.storyboard, []) };
}
export function rowToRun(r) {
  if (!r) return null;
  return { ...r, steps: parseJson(r.steps, []), artifacts: parseJson(r.artifacts, []) };
}

/* ---------------------------- 设置 ---------------------------- */

export function getSetting(key, fallback = null) {
  const r = get('SELECT value FROM settings WHERE key = ?', [key]);
  if (!r) return fallback;
  return parseJson(r.value, fallback);
}
export function setSetting(key, value) {
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, JSON.stringify(value)]);
}

export const DEFAULT_SETTINGS = {
  ai: {
    provider: 'local',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
    temperature: 0.6,
    systemPrompt: '你是星次元杂货铺的 AI 运营总控「小星」，擅长电商运营、内容策划、视频编导、数据分析与客户服务。回答简洁、可执行、有温度。',
  },
  video: {
    provider: 'local',
    jimeng: { apiKey: '', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-seedance-1-0-lite-t2v-250428' },
    vidu: { apiKey: '', baseUrl: 'https://api.vidu.cn/ent/v2', model: 'viduq1' },
  },
  store: {
    name: '星次元杂货铺',
    slogan: '和一万个可爱灵魂做朋友',
    serviceAutoReply: true,
  },
};

export function getAiConfig() {
  return { ...DEFAULT_SETTINGS.ai, ...(getSetting('ai', {}) || {}) };
}
export function getVideoConfig() {
  const v = getSetting('video', {}) || {};
  return {
    ...DEFAULT_SETTINGS.video,
    ...v,
    jimeng: { ...DEFAULT_SETTINGS.video.jimeng, ...(v.jimeng || {}) },
    vidu: { ...DEFAULT_SETTINGS.video.vidu, ...(v.vidu || {}) },
  };
}
export function getStoreConfig() {
  return { ...DEFAULT_SETTINGS.store, ...(getSetting('store', {}) || {}) };
}
export function publicAiConfig() {
  const ai = getAiConfig();
  return { ...ai, apiKey: ai.apiKey ? '••••••••••••' : '', hasKey: !!ai.apiKey };
}
export function publicVideoConfig() {
  const v = getVideoConfig();
  return {
    provider: v.provider,
    jimeng: { ...v.jimeng, apiKey: v.jimeng.apiKey ? '••••••••••••' : '', hasKey: !!v.jimeng.apiKey },
    vidu: { ...v.vidu, apiKey: v.vidu.apiKey ? '••••••••••••' : '', hasKey: !!v.vidu.apiKey },
  };
}

export function audit(actor, action, target, detail = '') {
  try {
    run('INSERT INTO audit_logs (actor, action, target, detail, created_at) VALUES (?,?,?,?,?)', [actor || '林小星', action, target || '', detail, localNow()]);
  } catch {
    /* 审计失败不阻断业务 */
  }
}

export function notify(title, body, type = 'info') {
  run('INSERT INTO notifications (title, body, type, read, created_at) VALUES (?,?,?,0,?)', [title, body, type, localNow()]);
}

/* ---------------------------- 节日日历 ---------------------------- */

export const HOLIDAYS = [
  { name: '冬至', date: '2026-12-21', emoji: '🥟', tone: '温暖团圆', palette: ['#d97706', '#ffc24a'], keywords: '暖冬,汤圆,饺子,围炉,治愈好物' },
  { name: '圣诞节', date: '2026-12-25', emoji: '🎄', tone: '奇妙礼遇', palette: ['#c62f45', '#18a87c'], keywords: '礼物,交换惊喜,苹果,圣诞树,限定礼盒' },
  { name: '元旦', date: '2027-01-01', emoji: '🎆', tone: '新年新愿', palette: ['#a8680a', '#b85c38'], keywords: '跨年,新年愿望,仪式感,礼盒,焕新' },
  { name: '年货节', date: '2027-01-26', emoji: '🧧', tone: '年味囤货', palette: ['#c62f45', '#f2a81d'], keywords: '年货,囤货,送礼,零食,坚果,红红火火' },
  { name: '春节', date: '2027-02-06', emoji: '🐲', tone: '新春纳福', palette: ['#c62f45', '#ffc24a'], keywords: '拜年,压岁钱,新年礼,全家福,开运' },
  { name: '情人节', date: '2027-02-14', emoji: '💝', tone: '心动告白', palette: ['#b85c38', '#eebfa6'], keywords: '告白,情侣,礼物,心动,限定包装' },
  { name: '元宵节', date: '2027-02-20', emoji: '🏮', tone: '花灯团圆', palette: ['#d97706', '#ffc24a'], keywords: '花灯,汤圆,猜灯谜,团圆,甜蜜' },
  { name: '38 女王节', date: '2027-03-08', emoji: '👑', tone: '悦己宠爱', palette: ['#d98e0c', '#e8a05c'], keywords: '悦己,宠爱自己,女神礼,美妆,手账' },
  { name: '618 年中大促', date: '2027-06-18', emoji: '🛒', tone: '年中狂欢', palette: ['#c62f45', '#a8680a'], keywords: '囤货,年中大促,爆款,满减,直播' },
  { name: '端午节', date: '2027-06-09', emoji: '🍃', tone: '清新安康', palette: ['#18a87c', '#ffc24a'], keywords: '粽子,艾草,香囊,安康,夏日' },
  { name: '七夕', date: '2027-08-08', emoji: '🌌', tone: '星河浪漫', palette: ['#a8680a', '#e8a05c'], keywords: '星河,告白,情侣好物,限定,浪漫' },
  { name: '中秋节', date: '2027-09-15', emoji: '🌕', tone: '月满人团圆', palette: ['#f2a93b', '#0e8fa8'], keywords: '月饼,赏月,团圆礼,玉兔,花灯' },
  { name: '国庆节', date: '2027-10-01', emoji: '🎉', tone: '假期奇遇', palette: ['#d97706', '#ffc24a'], keywords: '黄金周,出游,假期,礼盒,囤货' },
  { name: '双 11', date: '2027-11-11', emoji: '⚡', tone: '年度狂欢', palette: ['#c62f45', '#a8680a'], keywords: '全年最低,爆款,预售,直播,囤货' },
  { name: '双 12', date: '2027-12-12', emoji: '✨', tone: '年终回馈', palette: ['#a8680a', '#22b8cf'], keywords: '年终回馈,最后一场,礼盒,会员' },
];

export function getHolidays() {
  const today = todayStr();
  return HOLIDAYS.map((h) => {
    const daysLeft = Math.ceil((new Date(`${h.date}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000);
    return { ...h, daysLeft };
  })
    .filter((h) => h.daysLeft >= 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
