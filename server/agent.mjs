// 星次元 · AI 智能体「小星」：工具调用、任务规划与自主执行
import {
  all, get, run, localNow, todayStr, addDaysStr, parseJson, audit, getAiConfig, getStoreConfig, HOLIDAYS, getHolidays, notify,
} from './db.mjs';
import {
  isLlmReady, llmChat, generateContent, generateCampaignPlan, generateInsights, generateProductIdeas,
  generateCustomerReply, generateStoryboard, searchKb, detectIntent, detectSentiment, CONTENT_TYPES,
} from './ai.mjs';
import { getAnalytics, getDashboard } from './analytics.mjs';
import { startRender } from './render.mjs';

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const TOOL_LABELS = {
  get_dashboard_overview: '读取驾驶舱总览',
  analyze_sales: '销售数据分析',
  analyze_customer_questions: '客户之声分析',
  generate_content: 'AI 内容创作',
  plan_campaign: '活动策划与任务拆解',
  create_task: '创建任务',
  auto_plan_tasks: 'AI 自动排期',
  list_tasks: '读取任务列表',
  update_task_status: '更新任务状态',
  create_restock_tasks: '生成补货任务',
  list_products: '读取商品列表',
  set_product_status: '商品上下架',
  update_product_stock: '调整商品库存',
  create_product: '创建商品',
  generate_product_ideas: 'AI 商品策划',
  list_assets: '读取素材库',
  create_video_project: '视频分镜与渲染',
  search_kb: '检索客服知识库',
  add_kb: '新增知识库条目',
  reply_customer: '智能客服回复',
  navigate_page: '页面跳转',
};

const PAGE_NAMES = {
  dashboard: '驾驶舱', agent: '智能体中心', content: '内容中心', video: '视频工坊', products: '商品中心',
  assets: '素材中心', campaigns: '运营策划', tasks: '任务中心', analytics: '数据分析', service: '智能客服', settings: '系统设置',
};

/* ============================ 工具定义（供大模型 Function Calling） ============================ */

const fn = (name, description, properties = {}, required = []) => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
});

export const TOOL_DEFS = [
  fn('get_dashboard_overview', '读取当前驾驶舱关键数据：今日 GMV、订单、任务、低库存、进行中活动与 AI 团队状态。'),
  fn('analyze_sales', '分析近 N 天销售数据（GMV、订单、客单价、渠道、品类、热销商品、转化漏斗、低库存），并生成经营洞察。', {
    days: { type: 'number', description: '分析天数，可选 7 / 30 / 90，默认 30' },
    create_tasks: { type: 'boolean', description: '是否把高优先级洞察自动转为任务，默认 false' },
  }),
  fn('analyze_customer_questions', '分析客户咨询意图、情绪分布、高频问题与知识库命中情况。'),
  fn('generate_content', '创作并保存一条电商内容（小红书种草、商品详情页、短视频脚本、直播口播稿、公众号推文、节日文案）。', {
    type: { type: 'string', enum: ['post', 'detail', 'script', 'livestream', 'article', 'holiday'] },
    topic: { type: 'string', description: '内容主题' },
    product_name: { type: 'string', description: '关联商品名称（可选）' },
    channel: { type: 'string', description: '发布渠道（可选）' },
    tone: { type: 'string', description: '语气风格（可选）' },
    schedule: { type: 'boolean', description: '是否直接排期，默认 false 保存为草稿' },
  }, ['type', 'topic']),
  fn('plan_campaign', '为指定节日生成完整活动策划方案（主题、口号、人群、节奏、渠道、内容日历、预算、KPI、风险），保存活动并可自动拆解任务。', {
    holiday: { type: 'string', description: '节日名称，如 圣诞节、年货节、38 女王节、618 年中大促' },
    goal: { type: 'string', description: '活动目标' },
    budget: { type: 'number', description: '预算（元）' },
    spawn_tasks: { type: 'boolean', description: '是否自动派发任务到任务看板，默认 true' },
    channels: { type: 'array', items: { type: 'string' }, description: '渠道列表' },
  }, ['holiday']),
  fn('create_task', '在任务看板创建一个任务。', {
    title: { type: 'string' }, description: { type: 'string' }, module: { type: 'string', enum: ['内容', '视频', '商品', '运营', '客服', '数据'] },
    priority: { type: 'string', enum: ['high', 'medium', 'low'] }, assignee: { type: 'string' }, due_date: { type: 'string', description: 'YYYY-MM-DD' },
  }, ['title']),
  fn('auto_plan_tasks', '根据当前活动、低库存、内容排期与客户问题自动生成一组可执行任务。', { focus: { type: 'string', description: '排期重点（可选）' } }),
  fn('list_tasks', '查询任务列表。', { status: { type: 'string', enum: ['todo', 'doing', 'done'] }, assignee: { type: 'string' } }),
  fn('update_task_status', '更新任务状态（待办 todo / 进行中 doing / 已完成 done）。', {
    task_id: { type: 'number' }, title_keyword: { type: 'string' }, status: { type: 'string', enum: ['todo', 'doing', 'done'] },
  }, ['status']),
  fn('create_restock_tasks', '为库存低于阈值的在售商品批量创建补货任务。', { threshold: { type: 'number', description: '库存阈值，默认 30' } }),
  fn('list_products', '查询商品列表，可按状态或低库存筛选。', { status: { type: 'string', enum: ['on', 'off', 'draft'] }, low_stock: { type: 'boolean' } }),
  fn('set_product_status', '商品上架或下架。', { product_id: { type: 'number' }, name_keyword: { type: 'string' }, status: { type: 'string', enum: ['on', 'off'] } }, ['status']),
  fn('update_product_stock', '调整商品库存数量。', { product_id: { type: 'number' }, name_keyword: { type: 'string' }, stock: { type: 'number' } }, ['stock']),
  fn('create_product', '创建一个新商品草稿。', {
    name: { type: 'string' }, category: { type: 'string' }, price: { type: 'number' }, cost: { type: 'number' }, stock: { type: 'number' },
    description: { type: 'string' }, image_kind: { type: 'string', description: '插画类型：plush/mug/notebook/lamp/snack/tote/mirror/pens/squishy/headphones' },
  }, ['name', 'price']),
  fn('generate_product_ideas', '基于销售、库存与品类机会生成商品策划/选品建议。', {
    category: { type: 'string' }, budget: { type: 'number' }, count: { type: 'number' }, create_drafts: { type: 'boolean', description: '是否把建议商品创建为草稿，默认 false' },
  }),
  fn('list_assets', '查询素材库中的图片、视频、音频、PDF、文档。', { type: { type: 'string', enum: ['image', 'video', 'audio', 'pdf', 'doc'] }, search: { type: 'string' } }),
  fn('create_video_project', '根据主题和商品自动生成 4 镜头分镜、创建视频项目，并可立即启动渲染（默认本地引擎，也可选择 jimeng / vidu）。', {
    topic: { type: 'string' }, product_name: { type: 'string' }, style: { type: 'string', enum: ['sakura', 'galaxy', 'mint', 'sunset', 'lemon'] },
    ratio: { type: 'string', enum: ['9:16', '16:9', '1:1'] }, provider: { type: 'string', enum: ['local', 'jimeng', 'vidu'] },
    auto_render: { type: 'boolean', description: '是否立即渲染，默认 true' },
  }, ['topic']),
  fn('search_kb', '按客户问题检索客服知识库。', { query: { type: 'string' } }, ['query']),
  fn('add_kb', '新增一条客服知识库问答。', { question: { type: 'string' }, answer: { type: 'string' }, category: { type: 'string' } }, ['question', 'answer']),
  fn('reply_customer', '为指定客户或未读/负面会话生成并发送 AI 客服回复。', {
    conversation_id: { type: 'number' }, customer_name: { type: 'string' }, scope: { type: 'string', enum: ['unread', 'negative', 'all'] }, message: { type: 'string', description: '自定义回复内容（可选，不填则由 AI 生成）' },
  }),
  fn('navigate_page', '在前端打开指定功能页面。', { page: { type: 'string', enum: Object.keys(PAGE_NAMES) } }, ['page']),
];

/* ============================ 匹配辅助 ============================ */

const PRODUCT_ALIASES = [
  ['小夜灯', '银河小夜灯'], ['月亮灯', '银河小夜灯'], ['抱抱玩偶', '星屑抱抱玩偶'], ['玩偶', '星屑抱抱玩偶'], ['马克杯', '喵酱陶瓷马克杯'],
  ['手账本', '樱语手账本套装'], ['手账', '樱语手账本套装'], ['零食盲盒', '次元零食盲盒'], ['零食', '次元零食盲盒'], ['盲盒', '次元零食盲盒'],
  ['托特包', '元气帆布托特包'], ['帆布包', '元气帆布托特包'], ['美妆镜', '魔法少女美妆镜'], ['补妆镜', '魔法少女美妆镜'],
  ['中性笔', '星愿中性笔六件套'], ['捏捏乐', '云朵减压捏捏乐'], ['减压玩具', '云朵减压捏捏乐'], ['猫耳耳机', '猫耳蓝牙耳机'], ['蓝牙耳机', '猫耳蓝牙耳机'], ['耳机', '猫耳蓝牙耳机'],
];

function matchProduct(text = '', products = null) {
  const list = products || all('SELECT * FROM products');
  const t = String(text);
  for (const p of list) {
    if (t.includes(p.name)) return p;
  }
  for (const [alias, name] of PRODUCT_ALIASES) {
    if (t.includes(alias)) {
      const p = list.find((x) => x.name === name);
      if (p) return p;
    }
  }
  return null;
}

const HOLIDAY_ALIASES = [
  ['双旦', '圣诞节'], ['圣诞', '圣诞节'], ['跨年', '元旦'], ['新年', '元旦'], ['元旦', '元旦'], ['年货', '年货节'], ['春节', '春节'], ['过年', '春节'],
  ['情人节', '情人节'], ['七夕', '七夕'], ['元宵', '元宵节'], ['38', '38 女王节'], ['三八', '38 女王节'], ['女王', '38 女王节'], ['女神', '38 女王节'],
  ['618', '618 年中大促'], ['端午', '端午节'], ['中秋', '中秋节'], ['国庆', '国庆节'], ['双11', '双 11'], ['双十一', '双 11'], ['双12', '双 12'], ['双十二', '双 12'], ['冬至', '冬至'],
];

function matchHoliday(text = '') {
  const t = String(text).replace(/\s+/g, '');
  for (const [alias, name] of HOLIDAY_ALIASES) {
    if (t.includes(alias)) return name;
  }
  return null;
}

function parseCount(text, fallback = 1, max = 4) {
  const m = String(text).match(/(\d+|两|二|三|四|五)\s*(?:条|篇|个|份)/);
  if (!m) return fallback;
  const map = { 两: 2, 二: 2, 三: 3, 四: 4, 五: 5 };
  const n = map[m[1]] || Number(m[1]) || fallback;
  return Math.max(1, Math.min(max, n));
}
function parseBudget(text) {
  const m = String(text).match(/预算\s*(?:是|为|[:：])?\s*([0-9]+(?:\.[0-9]+)?)\s*(万|w|W|k|K|千)?/);
  if (!m) return null;
  let n = Number(m[1]);
  if (['万', 'w', 'W'].includes(m[2])) n *= 10000;
  else if (['k', 'K', '千'].includes(m[2])) n *= 1000;
  return Math.round(n);
}
function parseDays(text, fallback = 30) {
  const m = String(text).match(/(?:近|最近|过去)?\s*(\d+)\s*天/);
  if (!m) return fallback;
  const n = Number(m[1]);
  if (n <= 7) return 7;
  if (n <= 30) return 30;
  return 90;
}
function cleanTopic(text) {
  const tm = text.match(/(?:主题(?:是|为|[:：])?|关于|围绕|以)\s*[「“"]?([^，。,；;」”"]{2,30})/);
  if (!tm) return '';
  return tm[1]
    .replace(/(?:写|生成|创作|做|策划|来)\s*\d*\s*(?:条|篇|个)?.*$/, '')
    .replace(/的?(?:小红书|抖音|种草|文案|脚本|笔记|口播|推文|详情页|内容).*$/, '')
    .trim();
}
function pageFromText(text = '') {
  const map = [
    ['驾驶舱', 'dashboard'], ['首页', 'dashboard'], ['总览', 'dashboard'], ['智能体', 'agent'], ['小星', 'agent'],
    ['内容', 'content'], ['文案', 'content'], ['视频', 'video'], ['剪辑', 'video'], ['商品', 'products'], ['素材', 'assets'],
    ['运营', 'campaigns'], ['活动', 'campaigns'], ['任务', 'tasks'], ['数据', 'analytics'], ['分析', 'analytics'],
    ['客服', 'service'], ['设置', 'settings'],
  ];
  for (const [k, v] of map) if (text.includes(k)) return v;
  return null;
}

/* ============================ 本地规划器 ============================ */

export function planLocal(prompt = '') {
  const text = String(prompt).trim();
  const steps = [];
  const add = (tool, args, title) => {
    if (steps.some((s) => s.tool === tool && JSON.stringify(s.args) === JSON.stringify(args))) return;
    steps.push({ tool, args, title });
  };

  // 纯页面跳转
  const navMatch = text.match(/^(?:请)?(?:帮我)?(?:打开|进入|跳转到?|切换到?|去)\s*[「“"]?([^」”"，。,]{1,12}?)[」”"]?(?:页面|页|模块)?[。!！]?$/);
  if (navMatch) {
    const page = pageFromText(navMatch[1]);
    if (page) {
      add('navigate_page', { page }, `打开「${PAGE_NAMES[page]}」页面`);
      return steps;
    }
  }

  const product = matchProduct(text);
  const holiday = matchHoliday(text);
  const products = all('SELECT * FROM products');
  const count = parseCount(text, 1, 4);
  const budget = parseBudget(text);
  const schedule = /排期|定时|排发布时间|安排发布/.test(text);

  // 1. 活动策划
  const campaignPhrase = /(策划|规划|做|搞|准备|安排|制定|出).{0,10}(活动|节日|营销|大促|方案)|活动策划|策划方案|营销方案|节日策划|大促方案/.test(text)
    || (!!holiday && /策划|方案|营销|作战|活动规划/.test(text) && !/(文案|脚本|口播|笔记|推文)/.test(text.replace(/活动策划|策划方案/g, '')));
  if (campaignPhrase) {
    const h = holiday || getHolidays()[0]?.name || '圣诞节';
    const goalMatch = text.match(/目标(?:是|为|[:：])?\s*([^。；;]+)/);
    add('plan_campaign', {
      holiday: h,
      ...(goalMatch ? { goal: goalMatch[1].trim() } : {}),
      ...(budget ? { budget } : {}),
      spawn_tasks: !/不.{0,4}(派发|生成|拆解|创建).{0,3}任务|只要方案|先不派发/.test(text),
    }, `策划「${h}」活动方案${/不.{0,4}任务/.test(text) ? '' : '并拆解任务'}`);
  }

  // 2. 商品运营
  if (/(补货|库存)/.test(text) && /(任务|待办)/.test(text) && !/上架|下架/.test(text)) {
    const th = text.match(/低于\s*(\d+)|少于\s*(\d+)|库存\s*[<＜]\s*(\d+)/);
    add('create_restock_tasks', { threshold: th ? Number(th[1] || th[2] || th[3]) : 30 }, '为低库存商品创建补货任务');
  }
  const stockSet = text.match(/库存.{0,8}?(?:改|调整|增加|设为|设成|补到|提到|变成|到|为)\s*(\d+)/);
  if (product && stockSet) {
    add('update_product_stock', { product_id: product.id, stock: Number(stockSet[1]) }, `把「${product.name}」库存调整为 ${stockSet[1]} 件`);
  } else if (product && /(上架|下架)/.test(text) && !/(新品|新商品|新品上架)/.test(text)) {
    const status = /下架/.test(text) ? 'off' : 'on';
    add('set_product_status', { product_id: product.id, status }, `将「${product.name}」${status === 'off' ? '下架' : '上架'}`);
  }
  if (/(选品|商品策划|新品策划|开发新品|推新品|选什么品|爆品|商品规划|上架新品|上架一个新品|新品上架)/.test(text)) {
    const catMatch = products.map((p) => p.category).find((c) => text.includes(c));
    add('generate_product_ideas', {
      ...(catMatch ? { category: catMatch } : {}),
      ...(budget ? { budget } : {}),
      count: Math.max(3, parseCount(text, 3, 5)),
      create_drafts: /(上架|创建|采纳|入库|新品)/.test(text),
    }, '生成商品策划建议' + (/(上架|创建|采纳|入库|新品)/.test(text) ? '并创建商品草稿' : ''));
  }

  // 3. 视频工坊
  const wantsVideo = /(剪辑|成片|渲染|做个?视频|做一条视频|做条视频|生成视频|视频项目|vlog|拍个视频|剪个视频|剪一条|剪条|出片)/.test(text)
    || (/视频/.test(text) && !/(脚本|分镜|文案|口播|笔记)/.test(text));
  const wantsScript = /(脚本|分镜)/.test(text) && !/视频项目|剪辑|渲染|成片/.test(text.replace(/短视频脚本/g, '').replace(/分镜脚本/g, ''));
  let style = 'sakura';
  if (product?.image?.includes('lamp') || holiday === '圣诞节' || holiday === '元旦') style = holiday === '圣诞节' || holiday === '元旦' ? 'violet' : 'galaxy';
  if (/清新|薄荷|夏天/.test(text)) style = 'mint';
  if (/暖|橘|日落/.test(text)) style = 'sunset';
  if (product?.category === '文具手账') style = 'sakura';
  if (wantsVideo) {
    const topic = product?.name || cleanTopic(text) || text.replace(/^(请|帮我|给我|做|生成|剪|剪辑|一个|一条|个|条)+/, '').replace(/(的)?(短视频|视频|成片|种草视频|并渲染|并剪辑|并生成).*$/, '').trim() || '星次元好物种草';
    add('create_video_project', {
      topic: topic || '星次元好物种草',
      ...(product ? { product_name: product.name } : {}),
      style: ['sakura', 'galaxy', 'mint', 'sunset', 'lemon', 'violet'].includes(style) ? (style === 'violet' ? 'galaxy' : style) : 'sakura',
      ratio: /横屏|16:9/.test(text) ? '16:9' : /方形|1:1/.test(text) ? '1:1' : '9:16',
      auto_render: !/先不渲染|只.{0,4}分镜|不用渲染|仅分镜|先出分镜/.test(text),
    }, `为「${topic || '星次元好物'}」生成分镜${/先不渲染|只.{0,4}分镜|不用渲染|仅分镜|先出分镜/.test(text) ? '' : '并启动渲染'}`);
  }

  // 4. 内容创作
  const contentVerb = /(写|生成|创作|撰写|来几?条|来几?篇|出一?[条篇个]|做一?[条篇个]|文案|种草|笔记|口播|推文|详情页|内容)/.test(text);
  const contentTypes = [];
  const addType = (t) => { if (!contentTypes.includes(t)) contentTypes.push(t); };
  if (/(短视频|视频)?脚本|分镜/.test(text) && !/视频项目|剪辑|渲染|成片/.test(text.replace(/短视频脚本/g, '').replace(/分镜脚本/g, ''))) addType('script');
  if (/口播|直播/.test(text)) addType('livestream');
  if (/详情页/.test(text)) addType('detail');
  if (/推文|公众号|文章/.test(text)) addType('article');
  if (/节日文案|朋友圈|短文案/.test(text)) addType('holiday');
  if (/小红书|种草|笔记/.test(text)) addType('post');
  const hasExplicitContent = contentTypes.length > 0;
  if (contentVerb && !hasExplicitContent && !wantsVideo && !campaignPhrase && !/(补货|库存).*任务/.test(text) && !/(分析|诊断|复盘).*(数据|销售|经营)/.test(text)) addType('post');
  if (hasExplicitContent && !wantsVideo && !contentVerb && /(文案|脚本|笔记|口播|推文|详情页)/.test(text)) {
    // 例如「双旦文案」「短视频脚本」直接创作
  } else if (hasExplicitContent && wantsVideo && !/(写|文案|脚本|口播|笔记|推文)/.test(text)) {
    contentTypes.length = 0;
  }
  if (contentTypes.length) {
    const channelMatch = text.match(/小红书|抖音|天猫|公众号|私域|朋友圈|拼多多|视频号/);
    const tones = ['元气种草', '温柔治愈', '幽默活泼', '专业理性'];
    const topic = product?.name || cleanTopic(text) || (holiday ? `${holiday}好物` : '星次元好物分享');
    for (const type of contentTypes) {
      const n = type === 'holiday' ? 1 : count;
      for (let i = 0; i < n; i++) {
        add('generate_content', {
          type,
          topic,
          ...(product ? { product_name: product.name } : {}),
          channel: channelMatch ? (channelMatch[0] === '朋友圈' ? '私域' : channelMatch[0]) : undefined,
          tone: tones[i % tones.length],
          schedule: schedule && i === 0 ? true : schedule,
        }, `创作${CONTENT_TYPES[type].label}《${topic}》${n > 1 ? ` 第 ${i + 1} 条` : ''}`);
      }
    }
  }

  // 5. 数据分析
  const wantsCustomerVoice = /(客户之声|客户.{0,4}(问题|咨询|关注|声音)|客服.{0,4}(分析|数据)|咨询.{0,4}分析|问题.{0,4}分析)/.test(text) && /(分析|统计|看看|总结|洞察|哪些|什么)/.test(text);
  if (wantsCustomerVoice) add('analyze_customer_questions', {}, '分析客户咨询意图与情绪');
  const wantsSales = (/(销售|GMV|gmv|经营|业绩|营收|转化率|渠道|数据|周报|月报|复盘|诊断|洞察)/.test(text) || (/(分析|总结|看看)/.test(text) && !wantsCustomerVoice && !contentTypes.length && !wantsVideo && !campaignPhrase && !product))
    && !/文案|脚本|口播|推文|笔记/.test(text.replace(/数据分析/g, ''))
    && !wantsCustomerVoice;
  if (wantsSales) {
    add('analyze_sales', {
      days: parseDays(text, 30),
      create_tasks: /(生成|安排|创建|拆解|变成|转成|加入).{0,5}任务|任务/.test(text) && !/自动排期/.test(text),
    }, `分析近 ${parseDays(text, 30)} 天销售数据${/(生成|安排|创建|拆解|变成|转成|加入).{0,5}任务/.test(text) ? '并生成改进任务' : ''}`);
  }

  // 6. 智能客服
  const serviceIntent = /(客服|会话|客户消息|未读|回复|回一下|回访|接待|跟进)/.test(text) && /(回复|回一下|处理|接待|跟进|自动|未读)/.test(text) && !wantsCustomerVoice && !/转人工/.test(text);
  if (serviceIntent) {
    const convs = all('SELECT * FROM conversations');
    const conv = convs.find((c) => text.includes(c.customer_name));
    const scope = /(所有|全部)/.test(text) ? 'all' : /(负面|投诉|生气|情绪|人工)/.test(text) ? 'negative' : 'unread';
    add('reply_customer', conv ? { conversation_id: conv.id } : { scope }, conv ? `为「${conv.customer_name}」生成并发送客服回复` : `处理${scope === 'all' ? '全部' : scope === 'negative' ? '负面情绪' : '未读'}客户会话`);
  }
  const kbAdd = text.match(/添加知识库[:：]\s*(.+?)\s*[|｜]\s*(.+)/);
  if (kbAdd) add('add_kb', { question: kbAdd[1].trim(), answer: kbAdd[2].trim(), category: '其他' }, '新增客服知识库条目');

  // 7. 任务
  const autoPlan = /(自动排期|自动.{0,4}任务|安排.{0,3}(今天|今日|明天).{0,3}工作|今日工作|帮我.{0,6}排.{0,4}任务|任务.{0,3}规划|规划.{0,3}任务)/.test(text);
  if (autoPlan) {
    add('auto_plan_tasks', {}, '根据业务现状自动生成并排期任务');
  }
  const updateTask = /(标记|设为|改成|改为|更新).{0,10}(完成|进行中|待办)|完成任务|做完了|把.{0,16}任务.{0,6}(完成|开始)/.test(text);
  if (updateTask && !autoPlan && !campaignPhrase) {
    const status = /(开始|进行中)/.test(text) && !/完成/.test(text) ? 'doing' : 'done';
    const kw = (text.match(/[「“"]([^」”"]+)[」”"]/) || [])[1] || text.replace(/^(把|将|帮我|请)?/, '').replace(/(这个|那个)?任务.*$/, '').replace(/标记为?(完成|进行中)?/g, '').trim();
    add('update_task_status', { title_keyword: kw || undefined, status }, `把任务更新为「${status === 'done' ? '已完成' : '进行中'}」`);
  }
  const createTask = /(创建|新建|添加|加一个|记一个|安排一个|生成一个|新增).{0,8}(任务|待办)/.test(text) && !autoPlan && !campaignPhrase && !/(补货|库存).*任务/.test(text);
  if (createTask) {
    const tm = text.match(/(?:任务|待办)[:：]\s*([^。]+)/) || text.match(/[「“"]([^」”"]+)[」”"]/);
    const title = (tm ? tm[1] : text.replace(/^(请|帮我|给我|创建|新建|添加|加一个|记一个|安排一个|生成一个|新增)+/, '').replace(/^(一个|一条|个)?(任务|待办)[:：]?/, '').trim()) || '新的运营任务';
    const members = all('SELECT name FROM team_members').map((m) => m.name);
    const assignee = members.find((n) => text.includes(n)) || '小星';
    const module = /视频|剪辑/.test(text) ? '视频' : /内容|文案|脚本/.test(text) ? '内容' : /商品|库存/.test(text) ? '商品' : /客服/.test(text) ? '客服' : /数据/.test(text) ? '数据' : '运营';
    const due = text.match(/(\d{4}-\d{2}-\d{2})/);
    add('create_task', { title, module, priority: /紧急|重要|高优|优先/.test(text) ? 'high' : 'medium', assignee, ...(due ? { due_date: due[1] } : {}) }, `创建任务「${title.slice(0, 20)}」`);
  }

  return steps;
}

/* ============================ 工具执行器 ============================ */

function pushArtifact(ctx, a) {
  if (!a) return;
  const key = `${a.type}:${a.id || a.title || ''}`;
  if (!ctx.artifactKeys.has(key)) {
    ctx.artifactKeys.add(key);
    ctx.artifacts.push(a);
  }
}

function simpleProduct(p) {
  return { id: p.id, name: p.name, sku: p.sku, category: p.category, price: p.price, stock: p.stock, status: p.status, image: p.image, sales: p.sales };
}

async function executeToolInner(name, rawArgs = {}, ctx = {}) {
  const args = rawArgs || {};
  const today = todayStr();
  const artifacts = [];
  const emit = (a) => { artifacts.push(a); pushArtifact(ctx, a); };
  const uiActions = [];

  switch (name) {
    case 'get_dashboard_overview': {
      const d = getDashboard();
      return {
        result: {
          date: d.dateLabel, kpi: d.kpi, activeCampaign: d.activeCampaign ? { id: d.activeCampaign.id, title: d.activeCampaign.title, progress: d.activeCampaign.progress } : null,
          lowStock: d.lowStock.map((p) => ({ name: p.name, stock: p.stock })), pendingTasks: d.tasks.slice(0, 4).map((t) => ({ title: t.title, priority: t.priority, due_date: t.due_date })),
          channels: d.channels.map((c) => ({ name: c.name, pct: c.pct })), unreadConversations: d.attentionConversations.length,
        },
        artifacts, uiActions,
      };
    }
    case 'analyze_sales': {
      const days = [7, 30, 90].includes(Number(args.days)) ? Number(args.days) : 30;
      const a = getAnalytics(days);
      const { insights, engine } = await generateInsights(a);
      let tasksCreated = [];
      if (args.create_tasks) {
        for (const ins of insights.slice(0, 2)) {
          const title = ins.taskTitle || ins.title;
          const exists = get("SELECT id FROM tasks WHERE title = ? AND status != 'done'", [title]);
          if (exists) continue;
          const r = run('INSERT INTO tasks (title, description, module, priority, status, assignee, due_date, campaign_id, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [title, `${ins.detail}\n建议动作：${ins.action}`, ['内容', '视频', '商品', '运营', '客服', '数据'].includes(ins.module) ? ins.module : '数据', ['high', 'medium', 'low'].includes(ins.priority) ? ins.priority : 'medium', 'todo', '小星', addDaysStr(today, 2), null, '小星', localNow(), localNow()]);
          tasksCreated.push({ id: r.lastId, title, priority: ins.priority || 'medium' });
          emit({ type: 'task', id: r.lastId, title, label: '查看任务', page: '/tasks' });
        }
      }
      emit({ type: 'analysis', id: `sales-${days}`, title: `近 ${days} 天销售分析`, label: '查看数据分析', page: '/analytics' });
      return {
        result: {
          days, kpi: a.kpi, channels: a.channels, topChannel: a.topChannel, categories: a.categories.slice(0, 5),
          topProducts: a.topProducts.slice(0, 4).map((p) => ({ name: p.name, gmv: p.gmv, qty: p.qty })),
          lowStock: a.lowStock.map((p) => ({ name: p.name, stock: p.stock })), intents: a.intents,
          insights, tasksCreated, engine,
        },
        artifacts, uiActions,
      };
    }
    case 'analyze_customer_questions': {
      const a = getAnalytics(30);
      emit({ type: 'analysis', id: 'voice', title: '客户之声分析', label: '查看客户之声', page: '/analytics' });
      return {
        result: { intents: a.intents, sentiment: a.sentiment, autoRate: a.kpi.autoRate, kbTop: a.kbTop, recentQuestions: a.customerQuestions.slice(0, 5).map((q) => ({ customer: q.customer, intent: q.intent, sentiment: q.sentiment, text: q.text })) },
        artifacts, uiActions,
      };
    }
    case 'generate_content': {
      const type = CONTENT_TYPES[args.type] ? args.type : 'post';
      const product = args.product_id ? get('SELECT * FROM products WHERE id = ?', [args.product_id]) : args.product_name ? matchProduct(args.product_name) : null;
      const out = await generateContent({ type, topic: args.topic || product?.name || '星次元好物', productId: product?.id || null, channel: args.channel || '', tone: args.tone || '元气种草' });
      const scheduled = !!args.schedule;
      const cnt = Number(get("SELECT COUNT(*) AS c FROM contents WHERE status = 'scheduled'").c) || 0;
      const scheduledAt = scheduled ? `${addDaysStr(today, 1 + (cnt % 5))} 19:00` : '';
      const r = run(
        'INSERT INTO contents (title, type, channel, status, body, excerpt, cover, scheduled_at, product_id, campaign_id, tags, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [out.title, type, args.channel || out.channel, scheduled ? 'scheduled' : 'draft', out.body, out.excerpt, product?.image || '', scheduledAt, product?.id || null, null, JSON.stringify(out.tags || []), localNow(), localNow()]
      );
      emit({ type: 'content', id: r.lastId, title: out.title, label: '查看内容', page: '/content' });
      return {
        result: { id: r.lastId, title: out.title, type: CONTENT_TYPES[type].label, channel: args.channel || out.channel, status: scheduled ? 'scheduled' : 'draft', scheduled_at: scheduledAt, excerpt: out.excerpt, bodyPreview: out.body.slice(0, 240), engine: out.engine, note: out.note },
        artifacts, uiActions,
      };
    }
    case 'plan_campaign': {
      let holiday = args.holiday || '圣诞节';
      const matched = matchHoliday(holiday) || HOLIDAYS.find((h) => h.name === holiday)?.name;
      if (matched) holiday = matched;
      const plan = await generateCampaignPlan({ holiday, goal: args.goal || '', budget: args.budget || 50000, channels: args.channels || ['小红书', '抖音', '天猫', '私域'] });
      const start = plan.startDate || addDaysStr(today, 3);
      const end = plan.endDate || addDaysStr(start, 8);
      const c = run('INSERT INTO campaigns (title, holiday, theme, start_date, end_date, status, plan, budget, goal, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', [plan.theme, holiday, plan.theme, start, end, 'planning', JSON.stringify(plan), Number(args.budget) || plan.totalBudget || 50000, args.goal || plan.goal || '', localNow()]);
      emit({ type: 'campaign', id: c.lastId, title: plan.theme, label: '查看活动方案', page: '/campaigns' });
      let tasksCreated = [];
      if (args.spawn_tasks !== false) {
        for (const t of plan.tasks || []) {
          const due = addDaysStr(start, Math.max(0, Math.min(60, Number(t.dueOffset) || 0)));
          const tr = run('INSERT INTO tasks (title, description, module, priority, status, assignee, due_date, campaign_id, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [`${holiday} · ${t.title}`, t.description || '', ['内容', '视频', '商品', '运营', '客服', '数据'].includes(t.module) ? t.module : '运营', ['high', 'medium', 'low'].includes(t.priority) ? t.priority : 'medium', 'todo', t.assignee || '小星', due, c.lastId, '小星', localNow(), localNow()]);
          tasksCreated.push({ id: tr.lastId, title: `${holiday} · ${t.title}`, module: t.module, priority: t.priority, assignee: t.assignee, due_date: due });
          emit({ type: 'task', id: tr.lastId, title: `${holiday} · ${t.title}`, label: '查看任务', page: '/tasks' });
        }
      }
      notify('AI 已生成活动方案', `《${plan.theme}》已保存${tasksCreated.length ? `，并自动派发 ${tasksCreated.length} 项任务` : ''}。`, 'campaign');
      audit('小星', '生成活动方案', plan.theme, `活动 #${c.lastId}，${tasksCreated.length} 项任务`);
      return {
        result: { campaignId: c.lastId, theme: plan.theme, slogan: plan.slogan, holiday, startDate: start, endDate: end, totalBudget: plan.totalBudget || args.budget, kpis: plan.kpis, phases: (plan.phases || []).map((p) => ({ name: p.name, period: p.period })), heroProducts: (plan.heroProducts || []).map((h) => h.name), contentPlanCount: (plan.contentPlan || []).length, tasksCreated, engine: plan.engine || 'local', note: plan.note },
        artifacts, uiActions,
      };
    }
    case 'create_task': {
      const title = args.title || '新的运营任务';
      const due = /^\d{4}-\d{2}-\d{2}$/.test(args.due_date || '') ? args.due_date : addDaysStr(today, 2);
      const module = ['内容', '视频', '商品', '运营', '客服', '数据'].includes(args.module) ? args.module : '运营';
      const priority = ['high', 'medium', 'low'].includes(args.priority) ? args.priority : 'medium';
      const r = run('INSERT INTO tasks (title, description, module, priority, status, assignee, due_date, campaign_id, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [title, args.description || '', module, priority, 'todo', args.assignee || '小星', due, null, '小星', localNow(), localNow()]);
      emit({ type: 'task', id: r.lastId, title, label: '查看任务', page: '/tasks' });
      return { result: { id: r.lastId, title, module, priority, assignee: args.assignee || '小星', due_date: due }, artifacts, uiActions };
    }
    case 'auto_plan_tasks': {
      const created = [];
      const addTask = (title, description, module, priority, assignee, due) => {
        if (get("SELECT id FROM tasks WHERE title = ? AND status != 'done'", [title])) return;
        const r = run('INSERT INTO tasks (title, description, module, priority, status, assignee, due_date, campaign_id, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [title, description, module, priority, 'todo', assignee, due, null, '小星', localNow(), localNow()]);
        created.push({ id: r.lastId, title, priority, assignee, due_date: due });
        emit({ type: 'task', id: r.lastId, title, label: '查看任务', page: '/tasks' });
      };
      const low = all("SELECT * FROM products WHERE status = 'on' AND stock < 30 ORDER BY stock ASC");
      if (low.length) addTask(`补货：${low[0].name}等 ${low.length} 款低库存商品`, `当前库存：${low.map((p) => `${p.name} ${p.stock} 件`).join('、')}。请确认补货数量与到货时间，避免活动期断货。`, '商品', 'high', '小满', today);
      const camp = get("SELECT * FROM campaigns WHERE status IN ('active','planning') ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, start_date ASC LIMIT 1");
      if (camp) addTask(`完善「${camp.title}」内容排期与素材准备`, '检查活动内容日历、主视觉延展与短视频素材是否齐备，优先补齐未排期渠道。', '内容', 'high', '苏沐沐', addDaysStr(today, 1));
      const top = get("SELECT o.product_name AS name, p.category, SUM(o.quantity) AS qty FROM orders o LEFT JOIN products p ON p.id = o.product_id WHERE o.status != 'refunded' AND o.created_at >= ? GROUP BY o.product_name ORDER BY qty DESC LIMIT 1", [`${addDaysStr(today, -7)} 00:00:00`]);
      if (top) addTask(`为热销款「${top.name}」追加 2 条种草内容`, `近 7 天售出 ${top.qty} 件，建议围绕真实使用场景制作 2 条小红书笔记与 1 条 15 秒短视频，延续流量热度。`, '内容', 'medium', '桃桃', addDaysStr(today, 1));
      const topIntent = get('SELECT intent, COUNT(*) AS c FROM conversations GROUP BY intent ORDER BY c DESC LIMIT 1');
      if (topIntent) addTask(`优化「${topIntent.intent}」类客户问题的详情页说明`, `该意图是近期咨询第一（${topIntent.c} 个会话），建议补充 FAQ 并在详情页顶部展示，降低客服重复咨询。`, '客服', 'medium', '顾北', addDaysStr(today, 2));
      addTask('输出今日经营简报并同步团队', '汇总今日 GMV、订单、渠道表现、内容产出与客服接待，识别明日最值得做的 3 件事。', '数据', 'low', '小星', today);
      return { result: { created, count: created.length, focus: args.focus || '' }, artifacts, uiActions };
    }
    case 'list_tasks': {
      let rows = all('SELECT * FROM tasks ORDER BY CASE status WHEN \'doing\' THEN 0 WHEN \'todo\' THEN 1 ELSE 2 END, due_date ASC');
      if (args.status) rows = rows.filter((t) => t.status === args.status);
      if (args.assignee) rows = rows.filter((t) => t.assignee?.includes(args.assignee));
      return { result: { tasks: rows.slice(0, 20).map((t) => ({ id: t.id, title: t.title, status: t.status, priority: t.priority, assignee: t.assignee, due_date: t.due_date, module: t.module })), total: rows.length }, artifacts, uiActions };
    }
    case 'update_task_status': {
      const status = ['todo', 'doing', 'done'].includes(args.status) ? args.status : 'done';
      let t = args.task_id ? get('SELECT * FROM tasks WHERE id = ?', [args.task_id]) : null;
      if (!t && args.title_keyword) {
        const kw = String(args.title_keyword).replace(/[「」“”"\s]/g, '');
        const rows = all('SELECT * FROM tasks ORDER BY CASE status WHEN \'doing\' THEN 0 WHEN \'todo\' THEN 1 ELSE 2 END, id DESC');
        t = rows.find((x) => x.title.includes(kw) || kw.includes(x.title.slice(0, 6))) || rows.find((x) => kw.split(/[，。,]/).some((k) => k.length >= 2 && x.title.includes(k)));
      }
      if (!t) t = get("SELECT * FROM tasks WHERE status != 'done' ORDER BY CASE priority WHEN 'high' THEN 0 ELSE 1 END, due_date ASC LIMIT 1");
      if (!t) throw new Error('没有找到可更新的任务。');
      run('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', [status, localNow(), t.id]);
      emit({ type: 'task', id: t.id, title: t.title, label: '查看任务', page: '/tasks' });
      return { result: { id: t.id, title: t.title, status, statusLabel: { todo: '待办', doing: '进行中', done: '已完成' }[status] }, artifacts, uiActions };
    }
    case 'create_restock_tasks': {
      const threshold = Number(args.threshold) || 30;
      const low = all("SELECT * FROM products WHERE status = 'on' AND stock < ? ORDER BY stock ASC", [threshold]);
      const created = [];
      for (const p of low) {
        const title = `补货：${p.name}（当前库存 ${p.stock} 件）`;
        const exists = get("SELECT id FROM tasks WHERE title LIKE ? AND status != 'done'", [`补货：${p.name}%`]);
        if (exists) continue;
        const r = run('INSERT INTO tasks (title, description, module, priority, status, assignee, due_date, campaign_id, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [title, `${p.name} 当前库存 ${p.stock} 件，低于安全库存 ${threshold} 件。建议立即补货并同步活动排期，避免断货影响转化。`, '商品', 'high', 'todo', '小满', today, null, '小星', localNow(), localNow()]);
        created.push({ id: r.lastId, title, product: p.name, stock: p.stock });
        emit({ type: 'task', id: r.lastId, title, label: '查看任务', page: '/tasks' });
      }
      return { result: { threshold, lowStock: low.map((p) => ({ name: p.name, stock: p.stock })), created, skipped: low.length - created.length }, artifacts, uiActions };
    }
    case 'list_products': {
      let rows = all('SELECT * FROM products ORDER BY id');
      if (args.status) rows = rows.filter((p) => p.status === args.status);
      if (args.low_stock) rows = rows.filter((p) => p.stock < 30);
      return { result: { products: rows.map(simpleProduct), total: rows.length }, artifacts, uiActions };
    }
    case 'set_product_status': {
      let p = args.product_id ? get('SELECT * FROM products WHERE id = ?', [args.product_id]) : matchProduct(args.name_keyword || '');
      if (!p) throw new Error(`没有找到商品「${args.name_keyword || ''}」。`);
      const status = args.status === 'on' ? 'on' : 'off';
      run('UPDATE products SET status = ?, updated_at = ? WHERE id = ?', [status, localNow(), p.id]);
      emit({ type: 'product', id: p.id, title: p.name, label: '查看商品', page: '/products' });
      audit('小星', status === 'on' ? '上架商品' : '下架商品', p.name, `商品 #${p.id}`);
      return { result: { id: p.id, name: p.name, status, statusLabel: status === 'on' ? '已上架' : '已下架' }, artifacts, uiActions };
    }
    case 'update_product_stock': {
      let p = args.product_id ? get('SELECT * FROM products WHERE id = ?', [args.product_id]) : matchProduct(args.name_keyword || '');
      if (!p) throw new Error(`没有找到商品「${args.name_keyword || ''}」。`);
      const stock = Math.max(0, Math.round(Number(args.stock) || 0));
      run('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?', [stock, localNow(), p.id]);
      emit({ type: 'product', id: p.id, title: p.name, label: '查看商品', page: '/products' });
      return { result: { id: p.id, name: p.name, stock, oldStock: p.stock }, artifacts, uiActions };
    }
    case 'create_product': {
      const sku = `XCY-AI-${String(Date.now()).slice(-6)}`;
      const kind = args.image_kind || 'plush';
      const price = Number(args.price) || 59;
      const r = run('INSERT INTO products (name, sku, category, price, cost, stock, status, sales, gmv, rating, image, tags, description, created_at, updated_at) VALUES (?,?,?,?,?,?,?,0,0,4.8,?,?,?,?,?)', [args.name, sku, args.category || '新品', price, Number(args.cost) || Math.round(price * 0.35), Number(args.stock) || 100, 'draft', `/uploads/seed/${kind}.png`, JSON.stringify(['AI 选品', args.category || '新品']), args.description || '由小星根据经营数据生成的选品草稿，待完善详情后上架。', localNow(), localNow()]);
      emit({ type: 'product', id: r.lastId, title: args.name, label: '查看商品', page: '/products' });
      return { result: { id: r.lastId, name: args.name, sku, status: 'draft', price, stock: Number(args.stock) || 100 }, artifacts, uiActions };
    }
    case 'generate_product_ideas': {
      const res = generateProductIdeas({ category: args.category || '全部', budget: args.budget || 50, count: args.count || 3 });
      const created = [];
      if (args.create_drafts) {
        for (const idea of res.ideas) {
          const sku = `XCY-AI-${String(Date.now()).slice(-6)}${created.length}`;
          const r = run('INSERT INTO products (name, sku, category, price, cost, stock, status, sales, gmv, rating, image, tags, description, created_at, updated_at) VALUES (?,?,?,?,?,?,?,0,0,4.8,?,?,?,?,?)', [idea.name, sku, idea.category, idea.price, idea.cost, idea.stock, 'draft', idea.image, JSON.stringify(idea.tags || []), `${idea.reason} 核心亮点：${idea.highlight}。目标人群：${idea.audience}。`, localNow(), localNow()]);
          created.push({ id: r.lastId, name: idea.name, price: idea.price });
          emit({ type: 'product', id: r.lastId, title: idea.name, label: '查看商品草稿', page: '/products' });
        }
      }
      return { result: { ideas: res.ideas, created, basis: res.basis }, artifacts, uiActions };
    }
    case 'list_assets': {
      let rows = all('SELECT * FROM assets ORDER BY id DESC');
      if (args.type) rows = rows.filter((a) => a.type === args.type);
      if (args.search) rows = rows.filter((a) => a.name.includes(args.search) || (a.tags || '').includes(args.search));
      return { result: { assets: rows.slice(0, 20).map((a) => ({ id: a.id, name: a.name, type: a.type, url: a.url, tags: parseJson(a.tags, []) })), total: rows.length }, artifacts, uiActions };
    }
    case 'create_video_project': {
      const product = args.product_id ? get('SELECT * FROM products WHERE id = ?', [args.product_id]) : args.product_name ? matchProduct(args.product_name) : matchProduct(args.topic || '');
      const assets = all('SELECT * FROM assets');
      const style = ['sakura', 'galaxy', 'mint', 'sunset', 'lemon'].includes(args.style) ? args.style : 'sakura';
      const ratio = ['9:16', '16:9', '1:1'].includes(args.ratio) ? args.ratio : '9:16';
      const topic = args.topic || product?.name || '星次元好物种草';
      const { storyboard, engine } = await generateStoryboard({ topic, product, style, assets });
      const bgm = get("SELECT id FROM assets WHERE name LIKE ? LIMIT 1", [style === 'galaxy' ? '%星夜轻音乐%' : '%元气节拍%']) || get("SELECT id FROM assets WHERE type = 'audio' LIMIT 1");
      const r = run('INSERT INTO video_projects (title, ratio, provider, style, bgm_asset_id, storyboard, cover, topic, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [topic, ratio, args.provider || 'local', style, bgm?.id || null, JSON.stringify(storyboard), storyboard[0]?.materialUrl || '', topic, 'draft', localNow(), localNow()]);
      emit({ type: 'video', id: r.lastId, title: topic, label: '打开视频工坊', page: '/video' });
      let render = null;
      let note = '';
      if (args.auto_render !== false) {
        try {
          render = startRender(r.lastId, args.provider || 'local');
          emit({ type: 'render', id: render.id, title: `${topic} · 渲染 #${render.id}`, label: '查看成片', page: '/video' });
        } catch (e) {
          note = `渲染未启动：${e.message}`;
        }
      }
      return { result: { projectId: r.lastId, title: topic, ratio, style, scenes: storyboard.map((s) => ({ title: s.title, subtitle: s.subtitle, duration: s.duration })), storyboardEngine: engine, renderId: render?.id || null, renderStatus: render?.status || null, note }, artifacts, uiActions };
    }
    case 'search_kb': {
      const kb = searchKb(args.query || '');
      const rows = kb ? [kb] : all('SELECT * FROM kb WHERE enabled = 1 ORDER BY hits DESC LIMIT 3');
      return { result: { matched: !!kb, results: rows.map((k) => ({ id: k.id, question: k.question, answer: k.answer, category: k.category })) }, artifacts, uiActions };
    }
    case 'add_kb': {
      const r = run('INSERT INTO kb (question, answer, category, hits, enabled, created_at) VALUES (?,?,?,0,1,?)', [args.question, args.answer, args.category || '其他', localNow()]);
      return { result: { id: r.lastId, question: args.question, category: args.category || '其他' }, artifacts, uiActions };
    }
    case 'reply_customer': {
      let targets = [];
      const convs = all('SELECT * FROM conversations ORDER BY last_message_at DESC');
      if (args.conversation_id) targets = convs.filter((c) => c.id === Number(args.conversation_id));
      else if (args.customer_name) targets = convs.filter((c) => c.customer_name.includes(args.customer_name) || args.customer_name.includes(c.customer_name));
      if (!targets.length) {
        if (args.scope === 'all') targets = convs.slice(0, 5);
        else if (args.scope === 'negative') targets = convs.filter((c) => c.status === 'human' || c.sentiment === 'negative');
        else targets = convs.filter((c) => c.unread > 0);
      }
      if (!targets.length) targets = convs.slice(0, 1);
      const replies = [];
      for (const c of targets.slice(0, 6)) {
        const msgs = all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC', [c.id]);
        const lastCustomer = [...msgs].reverse().find((m) => m.role === 'customer');
        const text = lastCustomer?.content || '';
        let replyText = args.message;
        let matchedKb = null;
        let engine = 'manual';
        if (!replyText) {
          const out = await generateCustomerReply(c, msgs, text);
          replyText = out.reply;
          matchedKb = out.matchedKb;
          engine = out.engine;
        }
        run('INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?,?,?,?)', [c.id, 'agent', replyText, localNow()]);
        const sentiment = c.sentiment || detectSentiment(text);
        const keepHuman = c.status === 'human' || sentiment === 'negative';
        run('UPDATE conversations SET unread = 0, status = ?, last_message_at = ?, intent = COALESCE(NULLIF(intent, \'\'), ?) WHERE id = ?', [keepHuman ? 'human' : 'ai', localNow(), detectIntent(text), c.id]);
        replies.push({ conversationId: c.id, customer: c.customer_name, intent: c.intent, sentiment: c.sentiment, customerMessage: text, reply: replyText, matchedKb: matchedKb ? { question: matchedKb.question, category: matchedKb.category } : null, engine, keptHuman: keepHuman });
        emit({ type: 'conversation', id: c.id, title: c.customer_name, label: '查看会话', page: '/service' });
      }
      if (replies.length) {
        audit('小星', '发送客服回复', replies.map((r) => r.customer).join('、'), `共 ${replies.length} 条`);
      }
      return { result: { replies, count: replies.length }, artifacts, uiActions };
    }
    case 'navigate_page': {
      const page = PAGE_NAMES[args.page] ? args.page : 'dashboard';
      uiActions.push({ type: 'navigate', page });
      return { result: { page, name: PAGE_NAMES[page] }, artifacts, uiActions };
    }
    default:
      throw new Error(`未知工具：${name}`);
  }
}

export async function executeTool(name, args, ctx = {}) {
  if (!ctx.artifactKeys) ctx.artifactKeys = new Set();
  if (!ctx.artifacts) ctx.artifacts = [];
  try {
    const out = await executeToolInner(name, args, ctx);
    return out;
  } catch (e) {
    return { result: null, error: e.message || String(e), artifacts: [], uiActions: [] };
  }
}

/* ============================ 总结生成 ============================ */

function summarizeLocal(prompt, steps) {
  const parts = [];
  const ok = steps.filter((s) => s.status === 'done');
  for (const s of ok) {
    const r = s.result || {};
    switch (s.tool) {
      case 'plan_campaign':
        parts.push(`**🎉 活动方案已生成并保存**\n《${r.theme}》\n- 口号：${r.slogan}\n- 周期：${r.startDate} ~ ${r.endDate}，预算 ¥${Number(r.totalBudget || 0).toLocaleString('zh-CN')}\n- 主推货品：${(r.heroProducts || []).join('、')}\n- 已自动派发 **${(r.tasksCreated || []).length} 项任务** 到任务看板，内容日历共 ${r.contentPlanCount || 0} 条。\n- 核心 KPI：${(r.kpis || []).map((k) => `${k.label} ${k.target}`).join('；')}`);
        break;
      case 'generate_content':
        parts.push(`**✍️ 已创作${r.type}**\n《${r.title}》· ${r.channel} · ${r.status === 'scheduled' ? `已排期 ${r.scheduled_at}` : '已保存为草稿'}\n> ${r.excerpt || ''}`);
        break;
      case 'analyze_sales':
        parts.push(`**📊 近 ${r.days} 天经营分析**\n- GMV **¥${Number(r.kpi.gmv).toLocaleString('zh-CN')}**（环比 ${r.kpi.gmvGrowth >= 0 ? '+' : ''}${r.kpi.gmvGrowth}%），订单 ${r.kpi.orders} 笔，客单价 ¥${r.kpi.aov}，退款率 ${r.kpi.refundRate}%。\n- 第一渠道：**${r.topChannel?.name}**（占比 ${r.topChannel?.pct}%）；热销 TOP：${(r.topProducts || []).map((p) => p.name).join('、')}。\n${(r.insights || []).slice(0, 3).map((i, idx) => `- 洞察 ${idx + 1}：${i.title}——${i.action}`).join('\n')}${r.tasksCreated?.length ? `\n- 已把 ${r.tasksCreated.length} 条高优先级洞察转为任务：${r.tasksCreated.map((t) => t.title).join('、')}。` : ''}`);
        break;
      case 'analyze_customer_questions':
        parts.push(`**💬 客户之声分析**\n- 咨询意图 TOP：${(r.intents || []).slice(0, 4).map((i) => `${i.name} ${i.pct}%`).join('、')}\n- 情绪分布：正向 ${r.sentiment?.positive || 0} / 中性 ${r.sentiment?.neutral || 0} / 负面 ${r.sentiment?.negative || 0}，AI 自动接待率 ${r.autoRate}%。\n- 高频问题：${(r.kbTop || []).slice(0, 3).map((k) => k.question).join('；')}`);
        break;
      case 'create_video_project':
        parts.push(`**🎬 视频项目已创建**\n《${r.title}》· ${r.ratio} · ${r.scenes?.length || 0} 个分镜${r.renderId ? `\n- 已启动渲染（任务 #${r.renderId}，${r.renderStatus === 'queued' ? '排队中' : '渲染中'}），通常 10-20 秒完成，完成后可在「视频工坊」预览与下载。` : '\n- 当前仅生成分镜，可前往视频工坊继续编辑并渲染。'}${r.note ? `\n- 提示：${r.note}` : ''}`);
        break;
      case 'set_product_status':
        parts.push(`**📦 商品状态已更新**\n「${r.name}」已${r.status === 'on' ? '上架' : '下架'}。`);
        break;
      case 'update_product_stock':
        parts.push(`**📦 库存已更新**\n「${r.name}」库存：${r.oldStock} → **${r.stock} 件**。`);
        break;
      case 'create_product':
        parts.push(`**📦 已创建商品草稿**\n「${r.name}」SKU ${r.sku}，售价 ¥${r.price}，库存 ${r.stock} 件，可在商品中心完善后上架。`);
        break;
      case 'generate_product_ideas':
        parts.push(`**💡 商品策划建议**\n${(r.ideas || []).map((i, idx) => `${idx + 1}. **${i.name}**（建议价 ¥${i.price}，评分 ${i.score}）——${i.highlight}。${i.reason}`).join('\n')}${r.created?.length ? `\n- 已创建 ${r.created.length} 个商品草稿：${r.created.map((c) => c.name).join('、')}。` : ''}`);
        break;
      case 'create_restock_tasks':
        parts.push(`**🧾 补货任务已生成**\n低于 ${r.threshold} 件的在售商品：${(r.lowStock || []).map((p) => `${p.name}（${p.stock} 件）`).join('、') || '无'}。\n- 新建 ${r.created?.length || 0} 项补货任务${r.skipped ? `，${r.skipped} 项已存在自动跳过` : ''}。`);
        break;
      case 'auto_plan_tasks':
        parts.push(`**🗂️ 自动排期完成**\n已根据活动、库存、热销与客服数据生成 **${r.count} 项任务**：\n${(r.created || []).map((t) => `- ${t.title}（${t.assignee} · ${t.priority === 'high' ? '高优' : t.priority === 'medium' ? '中优' : '低优'}）`).join('\n')}`);
        break;
      case 'create_task':
        parts.push(`**✅ 任务已创建**\n「${r.title}」· ${r.module} · ${r.priority === 'high' ? '高优先级' : r.priority === 'medium' ? '中优先级' : '低优先级'} · 负责人 ${r.assignee} · 截止 ${r.due_date}`);
        break;
      case 'update_task_status':
        parts.push(`**✅ 任务状态已更新**\n「${r.title}」→ ${r.statusLabel}`);
        break;
      case 'reply_customer':
        parts.push(`**💬 已发送 ${r.count} 条客服回复**\n${(r.replies || []).map((x) => `- **${x.customer}**：${x.reply.slice(0, 90)}${x.reply.length > 90 ? '…' : ''}${x.keptHuman ? '（负面情绪，保留人工跟进）' : ''}`).join('\n')}`);
        break;
      case 'add_kb':
        parts.push(`**📚 知识库已更新**\n新增问答：${r.question}`);
        break;
      case 'get_dashboard_overview':
        parts.push(`**🛸 当前经营概览**\n- 今日 GMV ¥${Number(r.kpi.todayGmv).toLocaleString('zh-CN')}（较昨日 ${r.kpi.todayGrowth >= 0 ? '+' : ''}${r.kpi.todayGrowth}%），订单 ${r.kpi.todayOrders} 笔。\n- 待办任务 ${r.kpi.pendingTasks} 项，低库存 ${r.kpi.lowStockCount} 款，AI 自动接待率 ${r.kpi.autoRate}%。\n- 进行中活动：${r.activeCampaign ? `《${r.activeCampaign.title}》进度 ${r.activeCampaign.progress}%` : '暂无'}。\n\n你可以直接告诉我目标，例如：「策划年货节活动并拆解任务」「分析近 30 天销售并生成改进任务」「为银河小夜灯做一条 15 秒种草视频」「处理未读客服消息」。`);
        break;
      case 'navigate_page':
        parts.push(`已为你打开「${r.name}」。`);
        break;
      default:
        break;
    }
  }
  const failed = steps.filter((s) => s.status === 'failed');
  if (failed.length) {
    parts.push(`⚠️ 有 ${failed.length} 个步骤未完成：\n${failed.map((f) => `- ${f.title || TOOL_LABELS[f.tool]}：${f.error}`).join('\n')}`);
  }
  if (!parts.length) return '小星已经收到你的指令，但暂时没有找到可执行的步骤。你可以换一种说法，或告诉我更具体的目标。';
  return parts.join('\n\n');
}

const HELP_TEXT = `你好呀，我是 **小星**，星次元杂货铺的 AI 运营总控 ✨\n\n我可以自主规划并调用 **20 个业务工具**，直接帮你把事做完：\n- **运营策划**：节日活动方案、预算分配、内容日历、自动拆解任务\n- **内容创作**：小红书种草、详情页、短视频脚本、直播口播、公众号推文\n- **视频工坊**：AI 分镜 → 自动匹配素材 → 本地/即梦/Vidu 渲染成片\n- **商品运营**：选品策划、商品上下架、库存调整、低库存补货任务\n- **数据分析**：销售诊断、渠道/品类/转化分析、客户之声\n- **智能客服**：读取知识库，自动回复未读与负面会话\n\n试试对我说：**「策划一场年货节活动，预算 8 万，生成 3 条小红书文案并安排任务」**。`;

function capabilitiesSummary() {
  return HELP_TEXT;
}

/* ============================ 智能体主循环 ============================ */

function stepRecord(tool, args, title) {
  return { tool, label: TOOL_LABELS[tool] || tool, title: title || TOOL_LABELS[tool] || tool, args: args || {}, status: 'done', result: null, error: null, durationMs: 0 };
}

async function runLocalSteps(plan) {
  const ctx = { artifacts: [], artifactKeys: new Set() };
  const steps = [];
  for (const p of plan) {
    const step = stepRecord(p.tool, p.args, p.title);
    const t0 = Date.now();
    const out = await executeTool(p.tool, p.args, ctx);
    step.durationMs = Date.now() - t0;
    if (out.error) {
      step.status = 'failed';
      step.error = out.error;
    } else {
      step.result = out.result;
      step.uiActions = out.uiActions || [];
    }
    steps.push(step);
  }
  return { steps, artifacts: ctx.artifacts };
}

async function runLlmAgent(prompt) {
  const cfg = getAiConfig();
  const store = getStoreConfig();
  const today = todayStr();
  const sys = `你是「${store.name}」的 AI 运营总控「小星」。今天是 ${today}。
你可以自主调用工具来完成用户的电商运营目标：活动策划、内容创作、视频分镜与渲染、商品上下架、任务管理、销售与客户分析、智能客服等。
工作原则：
1. 先理解目标，再按依赖顺序调用工具；能执行就直接执行，不要反问用户。
2. 多步骤任务要连续调用多个工具（例如：策划活动 + 生成文案；分析销售 + 创建任务）。
3. 工具执行后，用简洁、有温度的中文汇报结果，使用 Markdown 分点与加粗，不要输出 JSON。
4. 数字、标题、状态必须来自工具返回结果，不得编造。
5. 如果工具失败，说明原因并给出替代方案。`;
  const messages = [{ role: 'system', content: sys }, { role: 'user', content: prompt }];
  const ctx = { artifacts: [], artifactKeys: new Set() };
  const steps = [];
  const uiActions = [];
  let finalText = '';
  for (let round = 0; round < 6; round++) {
    const msg = await llmChat(messages, { tools: TOOL_DEFS, temperature: 0.4, maxTokens: 2200 });
    messages.push(msg);
    const calls = msg.tool_calls || [];
    if (!calls.length) {
      finalText = (msg.content || '').trim();
      break;
    }
    for (const call of calls) {
      const toolName = call.function?.name;
      let args = {};
      try { args = JSON.parse(call.function?.arguments || '{}'); } catch { args = {}; }
      const title = `${TOOL_LABELS[toolName] || toolName}${args.holiday ? ` · ${args.holiday}` : args.topic ? ` · ${String(args.topic).slice(0, 16)}` : args.page ? ` · ${PAGE_NAMES[args.page] || args.page}` : ''}`;
      const step = stepRecord(toolName, args, title);
      const t0 = Date.now();
      const out = await executeTool(toolName, args, ctx);
      step.durationMs = Date.now() - t0;
      if (out.error) {
        step.status = 'failed';
        step.error = out.error;
      } else {
        step.result = out.result;
        step.uiActions = out.uiActions || [];
        for (const ua of out.uiActions || []) uiActions.push(ua);
      }
      steps.push(step);
      const toolContent = out.error ? JSON.stringify({ error: out.error }) : JSON.stringify(out.result).slice(0, 7000);
      messages.push({ role: 'tool', tool_call_id: call.id, content: toolContent });
    }
  }
  if (!finalText) {
    finalText = steps.length ? summarizeLocal(prompt, steps) : capabilitiesSummary();
  }
  return { steps, artifacts: ctx.artifacts, summary: finalText, uiActions, engine: cfg.model || 'openai' };
}

export async function runAgent(prompt, { source = 'web' } = {}) {
  const text = String(prompt || '').trim();
  if (!text) throw Object.assign(new Error('请输入你想让小星完成的任务。'), { status: 400 });
  const t0 = Date.now();
  const today = todayStr();
  let engine = '本地智能引擎';
  let steps = [];
  let artifacts = [];
  let summary = '';
  let uiActions = [];
  let note = '';

  const helpIntent = /^(你好|您好|嗨|hi|hello|在吗|你能做什么|你会什么|有什么功能|怎么用|帮助|help)[!！?？。.\s]*$/i.test(text);

  if (helpIntent) {
    summary = capabilitiesSummary();
  } else if (isLlmReady()) {
    try {
      const res = await runLlmAgent(text);
      steps = res.steps; artifacts = res.artifacts; summary = res.summary; uiActions = res.uiActions; engine = res.engine;
    } catch (e) {
      const plan = planLocal(text);
      if (plan.length) {
        const res = await runLocalSteps(plan);
        steps = res.steps; artifacts = res.artifacts;
        summary = summarizeLocal(text, steps) + `\n\n> 大模型调用失败，已自动切换本地智能引擎完成上述步骤（${e.message}）。`;
        uiActions = steps.flatMap((s) => s.uiActions || []);
        engine = '本地智能引擎（降级）';
        note = e.message;
      } else {
        throw Object.assign(new Error(`大模型调用失败：${e.message}`), { status: 502 });
      }
    }
  } else {
    const plan = planLocal(text);
    if (!plan.length) {
      // 未识别出明确动作：读取驾驶舱并给出可执行建议
      const res = await runLocalSteps([{ tool: 'get_dashboard_overview', args: {}, title: '读取当前经营概览' }]);
      steps = res.steps; artifacts = res.artifacts;
      summary = summarizeLocal(text, steps);
    } else {
      const res = await runLocalSteps(plan);
      steps = res.steps; artifacts = res.artifacts;
      summary = summarizeLocal(text, steps);
      uiActions = steps.flatMap((s) => s.uiActions || []);
    }
  }

  const durationMs = Date.now() - t0;
  const title = text.length > 26 ? `${text.slice(0, 26)}…` : text;
  const r = run(
    'INSERT INTO agent_runs (title, prompt, status, steps, summary, artifacts, engine, duration_ms, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    [title, text, steps.some((s) => s.status === 'failed') ? 'partial' : 'completed', JSON.stringify(steps), summary, JSON.stringify(artifacts), engine, durationMs, localNow()]
  );
  audit('小星', '执行 AI 指令', title, `引擎：${engine}，调用 ${steps.length} 个工具，耗时 ${durationMs}ms${source === 'mobile' ? '（来自手机遥控）' : ''}`);
  return {
    id: r.lastId, title, prompt: text, status: 'completed', steps, summary, artifacts, engine, durationMs, note, uiActions,
    createdAt: localNow(), source,
  };
}

export function listAgentRuns(limit = 20) {
  return all('SELECT * FROM agent_runs ORDER BY id DESC LIMIT ?', [limit]).map((r) => ({
    ...r, steps: parseJson(r.steps, []), artifacts: parseJson(r.artifacts, []),
  }));
}

export function getAgentRun(id) {
  const r = get('SELECT * FROM agent_runs WHERE id = ?', [id]);
  if (!r) return null;
  return { ...r, steps: parseJson(r.steps, []), artifacts: parseJson(r.artifacts, []) };
}

export function agentCapabilities() {
  return {
    engine: isLlmReady() ? getAiConfig().model : '本地智能引擎',
    llmReady: isLlmReady(),
    tools: Object.entries(TOOL_LABELS).map(([name, label]) => ({ name, label })),
    examples: [
      '策划一场年货节活动，预算 8 万，并拆解任务',
      '分析近 30 天销售，给出 3 条建议并生成改进任务',
      '为银河小夜灯写 3 条小红书文案并排期',
      '把库存低于 30 的商品整理成补货任务',
      '给银河小夜灯做一条 15 秒种草视频并渲染',
      '把云朵减压捏捏乐上架，并写一条上新文案',
      '处理未读客服消息，并总结客户最关心的问题',
      '帮我做今日自动排期',
    ],
  };
}
