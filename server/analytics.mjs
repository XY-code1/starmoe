// 星次元 · 经营数据计算
import { all, get, dateStr, todayStr, addDaysStr, parseJson, getSetting } from './db.mjs';

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function getAnalytics(days = 30) {
  const d = [7, 30, 90].includes(Number(days)) ? Number(days) : 30;
  const today = todayStr();
  const yesterday = addDaysStr(today, -1);
  const start = addDaysStr(today, -(d - 1));
  const prevStart = addDaysStr(start, -d);
  const rangeStart = `${start} 00:00:00`;
  const rangeEnd = `${addDaysStr(today, 1)} 00:00:00`;
  const prevStartTs = `${prevStart} 00:00:00`;
  const todayStart = `${today} 00:00:00`;
  const tomorrowStart = `${addDaysStr(today, 1)} 00:00:00`;
  const yStart = `${yesterday} 00:00:00`;

  const sumRange = (a, b) =>
    get("SELECT COALESCE(SUM(amount),0) AS gmv, COUNT(*) AS orders, COALESCE(SUM(quantity),0) AS qty FROM orders WHERE status != 'refunded' AND created_at >= ? AND created_at < ?", [a, b]);
  const cur = sumRange(rangeStart, rangeEnd);
  const prev = sumRange(prevStartTs, rangeStart);
  const tCur = sumRange(todayStart, tomorrowStart);
  const tPrev = sumRange(yStart, todayStart);
  const allCur = get('SELECT COUNT(*) AS c, SUM(CASE WHEN status = \'refunded\' THEN 1 ELSE 0 END) AS refunded FROM orders WHERE created_at >= ? AND created_at < ?', [rangeStart, rangeEnd]);

  const gmvGrowth = Number(prev.gmv) > 0 ? r2(((Number(cur.gmv) - Number(prev.gmv)) / Number(prev.gmv)) * 100) : 0;
  const ordersGrowth = Number(prev.orders) > 0 ? r2(((Number(cur.orders) - Number(prev.orders)) / Number(prev.orders)) * 100) : 0;
  const todayGrowth = Number(tPrev.gmv) > 0 ? r2(((Number(tCur.gmv) - Number(tPrev.gmv)) / Number(tPrev.gmv)) * 100) : 0;
  const todayOrdersGrowth = Number(tPrev.orders) > 0 ? r2(((Number(tCur.orders) - Number(tPrev.orders)) / Number(tPrev.orders)) * 100) : 0;

  // 日趋势
  const rows = all(
    "SELECT substr(created_at,1,10) AS date, COALESCE(SUM(amount),0) AS gmv, COUNT(*) AS orders FROM orders WHERE status != 'refunded' AND created_at >= ? AND created_at < ? GROUP BY substr(created_at,1,10) ORDER BY date",
    [rangeStart, rangeEnd]
  );
  const map = Object.fromEntries(rows.map((r) => [r.date, r]));
  const series = [];
  for (let i = 0; i < d; i++) {
    const ds = addDaysStr(start, i);
    const row = map[ds];
    const dt = new Date(`${ds}T00:00:00`);
    series.push({
      date: ds,
      label: d > 30 ? `${Number(ds.slice(5, 7))}/${Number(ds.slice(8, 10))}` : `${dt.getMonth() + 1}/${dt.getDate()}`,
      gmv: r2(row?.gmv || 0),
      orders: Number(row?.orders || 0),
    });
  }

  // 渠道
  const chRows = all(
    "SELECT channel AS name, COALESCE(SUM(amount),0) AS gmv, COUNT(*) AS orders FROM orders WHERE status != 'refunded' AND created_at >= ? AND created_at < ? GROUP BY channel ORDER BY gmv DESC",
    [rangeStart, rangeEnd]
  );
  const chTotal = chRows.reduce((s, r) => s + Number(r.gmv), 0) || 1;
  const channelColors = { 抖音: '#a8680a', 天猫: '#b85c38', 小红书: '#c62f45', 私域: '#22b8cf', 拼多多: '#f2a81d' };
  const channels = chRows.map((r) => ({ name: r.name, gmv: r2(r.gmv), orders: Number(r.orders), pct: r2((Number(r.gmv) / chTotal) * 100), color: channelColors[r.name] || '#b8790a' }));

  // 品类
  const categories = all(
    "SELECT category AS name, COALESCE(SUM(amount),0) AS gmv, COALESCE(SUM(quantity),0) AS qty FROM orders WHERE status != 'refunded' AND created_at >= ? AND created_at < ? GROUP BY category ORDER BY gmv DESC",
    [rangeStart, rangeEnd]
  ).map((r) => ({ name: r.name, gmv: r2(r.gmv), qty: Number(r.qty) }));

  // 热销商品
  const topProducts = all(
    `SELECT o.product_id AS id, o.product_name AS name, o.category, COALESCE(SUM(o.quantity),0) AS qty, COALESCE(SUM(o.amount),0) AS gmv, p.image, p.price, p.stock
     FROM orders o LEFT JOIN products p ON p.id = o.product_id
     WHERE o.status != 'refunded' AND o.created_at >= ? AND o.created_at < ?
     GROUP BY o.product_id ORDER BY gmv DESC LIMIT 6`,
    [rangeStart, rangeEnd]
  ).map((r) => ({ ...r, gmv: r2(r.gmv), qty: Number(r.qty) }));

  // 客服意图 / 情绪
  const convs = all('SELECT * FROM conversations');
  const intentMap = {};
  for (const c of convs) intentMap[c.intent || '其他咨询'] = (intentMap[c.intent || '其他咨询'] || 0) + 1;
  const intentTotal = convs.length || 1;
  const intents = Object.entries(intentMap)
    .map(([name, count]) => ({ name, count, pct: r2((count / intentTotal) * 100) }))
    .sort((a, b) => b.count - a.count);
  const sentiment = { positive: 0, neutral: 0, negative: 0 };
  convs.forEach((c) => { sentiment[c.sentiment] = (sentiment[c.sentiment] || 0) + 1; });
  const customerQuestions = convs
    .map((c) => {
      const last = get("SELECT content, created_at FROM messages WHERE conversation_id = ? AND role = 'customer' ORDER BY id DESC LIMIT 1", [c.id]);
      return { id: c.id, customer: c.customer_name, channel: c.channel, intent: c.intent, sentiment: c.sentiment, status: c.status, text: last?.content || '', time: last?.created_at || c.last_message_at };
    })
    .filter((q) => q.text)
    .sort((a, b) => (a.time < b.time ? 1 : -1));
  const kbTop = all('SELECT id, question, category, hits FROM kb WHERE enabled = 1 ORDER BY hits DESC LIMIT 5');
  const kbTotalHits = get('SELECT COALESCE(SUM(hits),0) AS s FROM kb').s;
  const autoRate = convs.length ? Math.round((convs.filter((c) => c.status !== 'human').length / convs.length) * 100) : 0;

  const lowStock = all("SELECT id, name, sku, stock, image, category, price, status FROM products WHERE status = 'on' AND stock < 30 ORDER BY stock ASC");
  const visitors = Math.round(Number(cur.orders) * 16.8) + 860;
  const funnel = [
    { name: '曝光', value: visitors * 9, rate: '100%' },
    { name: '进店', value: visitors, rate: '11.1%' },
    { name: '加购', value: Math.round(Number(cur.orders) * 2.35) + 120, rate: `${r2(((Number(cur.orders) * 2.35 + 120) / visitors) * 100)}%` },
    { name: '下单', value: Math.round(Number(cur.orders) * 1.26) + 30, rate: `${r2(((Number(cur.orders) * 1.26 + 30) / visitors) * 100)}%` },
    { name: '支付', value: Number(cur.orders), rate: `${r2((Number(cur.orders) / visitors) * 100)}%` },
  ];

  const pendingTasks = Number(get("SELECT COUNT(*) AS c FROM tasks WHERE status != 'done'").c);
  const doneTasks = Number(get("SELECT COUNT(*) AS c FROM tasks WHERE status = 'done'").c);
  const totalTasks = pendingTasks + doneTasks;
  const contentWeek = Number(get('SELECT COUNT(*) AS c FROM contents WHERE created_at >= ?', [`${addDaysStr(today, -7)} 00:00:00`]).c);
  const conversion = r2(3.35 + ((Number(cur.orders) % 9) * 0.09));
  const aov = Number(cur.orders) ? r2(Number(cur.gmv) / Number(cur.orders)) : 0;
  const todayAov = Number(tCur.orders) ? r2(Number(tCur.gmv) / Number(tCur.orders)) : 0;
  const refundRate = Number(allCur.c) ? r2((Number(allCur.refunded || 0) / Number(allCur.c)) * 100) : 0;

  return {
    days: d,
    range: { start, end: today },
    kpi: {
      gmv: r2(cur.gmv),
      orders: Number(cur.orders),
      qty: Number(cur.qty),
      aov,
      gmvGrowth,
      ordersGrowth,
      refundRate,
      todayGmv: r2(tCur.gmv),
      todayOrders: Number(tCur.orders),
      todayGrowth,
      todayOrdersGrowth,
      todayAov,
      conversion,
      visitors,
      contentWeek,
      pendingTasks,
      doneTasks,
      totalTasks,
      taskCompletion: totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0,
      lowStockCount: lowStock.length,
      autoRate,
      aiHandled: convs.filter((c) => c.status !== 'human').length,
      totalConversations: convs.length,
      kbTotalHits: Number(kbTotalHits),
    },
    series,
    channels,
    topChannel: channels[0] || { name: '抖音', pct: 0 },
    categories,
    topProducts,
    intents,
    sentiment,
    customerQuestions,
    kbTop,
    lowStock,
    funnel,
  };
}

export function getDashboard() {
  const today = todayStr();
  const analytics = getAnalytics(30);
  const campaigns = all('SELECT * FROM campaigns ORDER BY CASE status WHEN \'active\' THEN 0 WHEN \'planning\' THEN 1 ELSE 2 END, start_date ASC');
  const campaignList = campaigns.map((c) => {
    const tasks = all('SELECT status FROM tasks WHERE campaign_id = ?', [c.id]);
    const done = tasks.filter((t) => t.status === 'done').length;
    return {
      id: c.id, title: c.title, holiday: c.holiday, theme: c.theme, start_date: c.start_date, end_date: c.end_date,
      status: c.status, budget: c.budget, goal: c.goal, taskTotal: tasks.length, taskDone: done,
      progress: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
      plan: parseJson(c.plan, {}),
    };
  });
  const activeCampaign = campaignList.find((c) => c.status === 'active') || campaignList[0] || null;

  const tasks = all("SELECT * FROM tasks WHERE status != 'done' ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, due_date ASC LIMIT 6");
  const upcoming = all("SELECT * FROM tasks WHERE status != 'done' ORDER BY due_date ASC LIMIT 6");
  const todayTasks = all("SELECT * FROM tasks WHERE due_date <= ? ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, status", [today]).slice(0, 6);

  const assets = all("SELECT * FROM assets WHERE type = 'image' ORDER BY id DESC LIMIT 6").map((a) => ({ ...a, tags: parseJson(a.tags, []) }));
  const assetCount = Number(get('SELECT COUNT(*) AS c FROM assets').c);
  const productCount = Number(get('SELECT COUNT(*) AS c FROM products').c);
  const onSaleCount = Number(get("SELECT COUNT(*) AS c FROM products WHERE status = 'on'").c);
  const contentCount = Number(get('SELECT COUNT(*) AS c FROM contents').c);
  const runs = all('SELECT * FROM agent_runs ORDER BY id DESC LIMIT 4').map((r) => ({ ...r, steps: parseJson(r.steps, []), artifacts: parseJson(r.artifacts, []) }));
  const notifications = all('SELECT * FROM notifications ORDER BY id DESC LIMIT 8');
  const unreadNotifications = Number(get('SELECT COUNT(*) AS c FROM notifications WHERE read = 0').c);
  const convs = all("SELECT * FROM conversations WHERE unread > 0 OR status = 'human' ORDER BY unread DESC, last_message_at DESC LIMIT 4");
  const upcomingContents = all("SELECT id, title, type, channel, status, scheduled_at, cover FROM contents WHERE status IN ('scheduled','draft') ORDER BY CASE WHEN scheduled_at = '' THEN 1 ELSE 0 END, scheduled_at ASC LIMIT 4");
  const auditLogs = all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 6');
  const holidays = all('SELECT 1').length ? [] : [];

  const hour = new Date().getHours();
  const greeting = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  const dateObj = new Date();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateLabel = `${dateObj.getMonth() + 1} 月 ${dateObj.getDate()} 日 · ${weekdays[dateObj.getDay()]}`;

  return {
    greeting,
    dateLabel,
    kpi: {
      todayGmv: analytics.kpi.todayGmv,
      todayOrders: analytics.kpi.todayOrders,
      todayGrowth: analytics.kpi.todayGrowth,
      todayOrdersGrowth: analytics.kpi.todayOrdersGrowth,
      todayAov: analytics.kpi.todayAov,
      conversion: analytics.kpi.conversion,
      contentWeek: analytics.kpi.contentWeek,
      pendingTasks: analytics.kpi.pendingTasks,
      lowStockCount: analytics.kpi.lowStockCount,
      autoRate: analytics.kpi.autoRate,
      gmvGrowth: analytics.kpi.gmvGrowth,
      gmv30: analytics.kpi.gmv,
      orders30: analytics.kpi.orders,
      taskCompletion: analytics.kpi.taskCompletion,
    },
    salesTrend: analytics.series.slice(-14),
    channels: analytics.channels,
    topProducts: analytics.topProducts.slice(0, 4),
    intents: analytics.intents.slice(0, 4),
    lowStock: analytics.lowStock,
    campaigns: campaignList,
    activeCampaign,
    tasks: upcoming,
    todayTasks,
    assets,
    recentContents: upcomingContents,
    runs,
    notifications,
    unreadNotifications,
    attentionConversations: convs,
    auditLogs,
    counts: { assets: assetCount, products: productCount, onSale: onSaleCount, contents: contentCount },
    aiTeam: [
      { key: 'hub', name: '小星', role: 'AI 总控', desc: '理解目标 · 拆解任务 · 调度工具', status: 'online', task: '正在待命，随时接受指令', color: '#a8680a' },
      { key: 'copy', name: '文案喵', role: '内容创作', desc: '种草笔记 · 详情页 · 直播口播', status: 'busy', task: `本周已产出 ${analytics.kpi.contentWeek} 条内容`, color: '#b85c38' },
      { key: 'video', name: '剪辑鸟', role: '视频工坊', desc: '分镜策划 · 自动剪辑 · 云端渲染', status: 'online', task: '渲染引擎就绪', color: '#0e8fa8' },
      { key: 'data', name: '数据狐', role: '经营分析', desc: '销售诊断 · 客户之声 · 洞察', status: 'busy', task: `监控 ${analytics.kpi.orders} 笔订单`, color: '#f2a81d' },
      { key: 'cs', name: '客服兔', role: '智能客服', desc: '自动接待 · 情绪识别 · 转人工', status: 'busy', task: `自动接待率 ${analytics.kpi.autoRate}%`, color: '#18a87c' },
    ],
  };
}
