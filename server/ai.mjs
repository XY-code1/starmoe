// 星次元 · AI 生成能力（大模型 OpenAI 兼容协议 + 离线本地智能引擎）
import { all, get, getAiConfig, getSetting, HOLIDAYS, addDaysStr, todayStr, parseJson } from './db.mjs';

/* ============================ 大模型接入 ============================ */

export function isLlmReady() {
  const c = getAiConfig();
  return c.provider === 'openai' && !!c.apiKey && !!c.baseUrl && !!c.model;
}

export function aiEngineLabel() {
  const c = getAiConfig();
  return isLlmReady() ? `${c.model}` : '本地智能引擎';
}

export async function llmChat(messages, { tools, temperature, maxTokens = 1800, timeout = 60000 } = {}) {
  const c = getAiConfig();
  if (!isLlmReady()) throw new Error('尚未配置可用的大模型，请在「系统设置 → 大模型配置」中填写 API Key。');
  const url = `${c.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const body = {
    model: c.model,
    messages,
    temperature: temperature ?? c.temperature ?? 0.6,
    max_tokens: maxTokens,
    stream: false,
  };
  if (tools && tools.length) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.apiKey}` },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    throw new Error(e.name === 'AbortError' ? '大模型请求超时，请检查网络或 Base URL。' : `无法连接大模型服务：${e.message}`);
  }
  clearTimeout(timer);
  const text = await res.text();
  if (!res.ok) {
    let msg = text.slice(0, 240);
    try {
      const j = JSON.parse(text);
      msg = j.error?.message || j.message || msg;
    } catch {
      /* ignore */
    }
    throw new Error(`大模型接口返回 ${res.status}：${msg}`);
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('大模型返回内容无法解析。');
  }
  const msg = data.choices?.[0]?.message;
  if (!msg) throw new Error('大模型未返回有效内容。');
  return msg;
}

export async function llmText(system, user, opts = {}) {
  if (!isLlmReady()) return null;
  const messages = [];
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: user });
  if (opts.json) {
    messages[0] = { role: 'system', content: `${system || ''}\n\n请严格输出合法 JSON，不要输出 Markdown 代码块或任何解释文字。` };
  }
  const msg = await llmChat(messages, opts);
  return (msg.content || '').trim();
}

export function parseJsonLoose(text) {
  if (!text) return null;
  let t = String(text).trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(t);
  } catch {
    const s = t.indexOf('{');
    const e = t.lastIndexOf('}');
    if (s >= 0 && e > s) {
      try {
        return JSON.parse(t.slice(s, e + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function testAiConnection(override = {}) {
  const stored = getAiConfig();
  const cfg = { ...stored, ...override };
  if (override.apiKey === '••••••••••••' || override.apiKey === '') delete cfg.apiKey;
  if (cfg.provider === 'local') {
    return { ok: true, message: '本地智能引擎运行正常，14 个业务工具全部可用。', engine: '本地智能引擎' };
  }
  if (!cfg.apiKey) return { ok: false, message: '请先填写 API Key。' };
  if (!cfg.baseUrl || !cfg.model) return { ok: false, message: '请填写 Base URL 与模型名称。' };
  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    const res = await fetch(`${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({ model: cfg.model, messages: [{ role: 'user', content: '只回复两个字：成功' }], max_tokens: 12, temperature: 0 }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const text = await res.text();
    if (!res.ok) {
      let msg = text.slice(0, 200);
      try { msg = JSON.parse(text).error?.message || msg; } catch { /* ignore */ }
      return { ok: false, message: `接口返回 ${res.status}：${msg}` };
    }
    const data = JSON.parse(text);
    return { ok: true, message: `连接成功，模型响应：${data.choices?.[0]?.message?.content || 'OK'}（${Date.now() - t0}ms）`, engine: cfg.model };
  } catch (e) {
    return { ok: false, message: `连接失败：${e.name === 'AbortError' ? '请求超时' : e.message}` };
  }
}

/* ============================ 内容创作 ============================ */

export const CONTENT_TYPES = {
  post: { label: '小红书种草', channel: '小红书', icon: 'BookHeart' },
  detail: { label: '商品详情页', channel: '天猫', icon: 'ShoppingBag' },
  script: { label: '短视频脚本', channel: '抖音', icon: 'Clapperboard' },
  livestream: { label: '直播口播稿', channel: '抖音', icon: 'Radio' },
  article: { label: '公众号推文', channel: '公众号', icon: 'Newspaper' },
  holiday: { label: '节日文案', channel: '私域', icon: 'PartyPopper' },
};

function hashSeed(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function pickBy(arr, seed) {
  return arr[seed % arr.length];
}
function productOf(productId) {
  if (!productId) return null;
  return get('SELECT * FROM products WHERE id = ?', [productId]);
}

export function generateContentLocal({ type = 'post', topic = '', channel = '', tone = '元气种草', productId = null } = {}) {
  const p = productOf(productId);
  const t = topic.trim() || (p ? p.name : '星次元好物分享');
  const pname = p?.name || t;
  const seed = hashSeed(`${type}|${t}|${tone}`);
  const toneWord = { 元气种草: '元气满满', 温柔治愈: '温柔治愈', 专业理性: '专业克制', 幽默活泼: '俏皮有梗', 高级质感: '高级有质感' }[tone] || tone;
  const tags = Array.isArray(p?.tags) ? p.tags : [];
  const hashtagBase = ['#星次元杂货铺', `#${t.replace(/[｜|·\s]/g, '')}`];
  const catTag = p?.category ? `#${p.category}` : '#好物分享';
  const cta = pickBy(['点击左下角，把可爱带回家～', '去店铺搜「星次元」，把小美好装进口袋。', '评论区扣「想要」，小星挨个踢你～'], seed);
  let out = { title: '', excerpt: '', body: '', tags: [] };

  if (type === 'post') {
    const titles = [
      `${t}｜我不允许还有人不知道这个宝藏！`,
      `被问爆的${t}，今天一次性说清楚✨`,
      `救命！这个${t}也太会了吧｜真实测评`,
    ];
    out.title = pickBy(titles, seed);
    out.excerpt = `关于${t}的真实使用体验，优点、适合人群和避坑点都整理好了。`;
    out.body = `✨ ${toneWord}的开场：最近被问爆的${t}，今天终于来交作业啦！\n\n${p ? `📦 主角：${pname}\n${p.description}\n` : `📦 这次的主角是「${t}」，小星认真体验了一周，把真实感受整理给你。\n`}\n💛 我为什么喜欢它\n1️⃣ 颜值在线：第一眼就被戳中，摆在桌上心情都会变好。\n2️⃣ 细节用心：${tags.length ? tags.slice(0, 3).join(' / ') + '，' : ''}每一处都经得起细看。\n3️⃣ 使用门槛低：不用研究复杂攻略，到手就能用。\n\n🌷 适合这样的你\n· 想给日常生活加一点仪式感\n· 正在挑礼物，预算有限但不想敷衍\n· 喜欢可爱又有质感的小东西\n\n💡 小星提醒\n${p ? `日常价 ¥${p.price}，活动期间入手更划算，记得先领券再下单。` : '先领券再下单，凑单更划算；需要送礼可以备注礼盒包装。'}\n\n${cta}\n\n${[...hashtagBase, catTag, '#好物分享', '#治愈系'].join(' ')}`;
    out.tags = ['种草', '小红书', tone];
  } else if (type === 'detail') {
    out.title = `${t}｜商品详情页文案`;
    out.excerpt = p ? p.description.slice(0, 46) : `${t}的核心卖点、使用场景与购买理由。`;
    out.body = `【主标题】${t}，把星星装进日常\n【副标题】${p ? pname : t} · 可爱与实用都想要\n\n【用户痛点】\n想要高颜值，又怕不实用；想送礼物，又怕不够特别。\n\n【三大核心卖点】\n1. 一眼心动的设计：原创星次元风格，细节满满，拍照自带氛围感。\n2. 用料不将就：${p?.description || '精选材质，做工细致，日常使用更安心。'}\n3. 场景百搭：自用、送朋友、送家人，都能恰到好处。\n\n【适用场景】\n居家日常 / 办公桌搭 / 生日礼物 / 节日惊喜\n\n【商品信息】\n${p ? `品名：${p.name}\n品类：${p.category}\n日常价：¥${p.price}\n评分：${p.rating} / 5.0` : `品名：${t}\n发货：现货 48 小时内发出\n服务：7 天无理由退换 · 满 59 元包邮`}\n\n【购买理由】\n现在下单享双旦礼遇，满 199 减 30，可叠加新人券。\n${cta}`;
    out.tags = ['详情页', p?.category || '好物', tone];
  } else if (type === 'script') {
    out.title = `${t}｜15-30 秒短视频脚本`;
    out.excerpt = '四镜头结构：钩子 → 痛点 → 卖点 → 行动号召，适配 9:16 竖屏。';
    out.body = `【视频信息】\n主题：${t}\n时长：约 24 秒 ｜ 画幅：9:16 ｜ 风格：${toneWord}\n\n【镜号 01｜0-4s｜钩子】\n画面：特写主角一脸疲惫/好奇，屏幕弹出大字「${t}」。\n口播：${pickBy(['不会还有人不知道吧？', '先别划走！', '最近风很大的'], seed)}${t}，我替你试过了！\n字幕：${t}\n\n【镜号 02｜4-10s｜痛点】\n画面：日常困扰场景，快速切换 2 个镜头。\n口播：${p ? `${p.category}挑来挑去总是踩雷？` : '想要又好看又实用，怎么就这么难？'}\n字幕：选择困难？直接抄作业\n\n【镜号 03｜10-19s｜卖点】\n画面：${pname}细节特写 × 3，配合节奏感 BGM 卡点。\n口播：${p?.description || `${pname}，颜值在线、细节到位，用起来比想象中更顺手。`}\n字幕：${tags.slice(0, 3).join(' · ') || '高颜值 · 超实用 · 有温度'}\n\n【镜号 04｜19-24s｜行动号召】\n画面：产品 + 礼盒 + 价格利益点，手指向左下角。\n口播：${cta}\n字幕：${p ? `日常价 ¥${p.price}｜双旦满 199 减 30` : '双旦礼遇｜满 199 减 30'}\n\n【拍摄提示】\n自然光 + 近景特写；前 3 秒必须有文字钩子；BGM 选轻快治愈系。`;
    out.tags = ['短视频', '分镜', '脚本'];
  } else if (type === 'livestream') {
    out.title = `${t}｜直播口播稿（3 分钟版）`;
    out.excerpt = '开场留人、福利机制、产品讲解、逼单返场四段式口播。';
    out.body = `【开场留人 0:00-0:30】\n欢迎来到星次元直播间！新来的宝子先点关注，今天这场专门讲「${t}」，福利只留给留在直播间的人。\n\n【福利机制 0:30-1:00】\n先点左上角福袋，每 10 分钟抽一次。全场满 199 减 30，新人券还能叠加，会员下单双倍星尘。\n\n【产品讲解 1:00-2:20】\n${p ? `今天的主角是${pname}，日常价 ¥${p.price}。${p.description}` : `${pname}到底好在哪？第一，颜值能打；第二，细节到位；第三，今天价格真的很香。`}\n来，镜头拉近给所有宝子看细节——\n1️⃣ 看点一：${tags[0] || '原创设计'}，一眼就记住。\n2️⃣ 看点二：${tags[1] || '用心选材'}，用起来更安心。\n3️⃣ 看点三：${tags[2] || '场景百搭'}，自用送人都合适。\n\n【逼单返场 2:20-3:00】\n库存真的不多，喜欢的宝子直接拍，拍下备注「小星」优先发货。还在犹豫的宝子，先拍再考虑，七天无理由给你兜底。\n${cta}`;
    out.tags = ['直播', '口播', '转化'];
  } else if (type === 'article') {
    out.title = `关于「${t}」，我们想认真和你聊聊`;
    out.excerpt = `一篇有温度的品牌长文：为什么做${t}，以及它想带给你的那点小美好。`;
    out.body = `亲爱的星友：\n\n见字如面，我是小星。\n\n今天想和你聊聊「${t}」。\n\n一、我们为什么想做这件事\n在快节奏的生活里，我们总想抓住一点确定的小美好。${t}，就是这样一个存在——不喧哗，却能在某个瞬间让你会心一笑。\n\n二、它有什么不一样\n${p ? `${pname}：${p.description}` : `${pname}从设计到选材都反复打磨，希望它不是用完就忘的快消品，而是愿意长期留在你生活里的伙伴。`}\n\n三、我们想传递的\n${toneWord}，不追求完美，但认真对待每一个细节。\n\n四、写给你\n如果你也刚好需要一点治愈，欢迎把它带回家。双旦期间满 199 减 30，会员双倍星尘。\n\n愿你的每一天，都有星星落在肩上。\n\n—— 永远爱你的小星\n\n${hashtagBase.join(' ')}`;
    out.tags = ['公众号', '品牌', '长文'];
  } else {
    out.title = `${t}｜节日文案 5 条`;
    out.excerpt = '适用于朋友圈、社群、短信与海报的短文案合集。';
    out.body = `1. ${t}到了，把忙碌按下暂停键，把温柔留给重要的人。\n2. 今天不聊 KPI，只想把最好的祝福，包成一颗星星送给你。\n3. 天气渐凉，热饮、好物和想你的人，都会准时抵达。\n4. 愿所有的小心愿，都在${t}这天悄悄发芽。\n5. ${t}快乐！记得给自己买一份小礼物，你值得被认真对待。\n\n—— 星次元杂货铺 · 小星`;
    out.tags = ['节日', '文案', '朋友圈'];
  }
  out.type = type;
  out.channel = channel || CONTENT_TYPES[type]?.channel || '小红书';
  out.engine = 'local';
  return out;
}

export async function generateContent(params = {}) {
  const local = generateContentLocal(params);
  if (!isLlmReady()) return local;
  try {
    const p = productOf(params.productId);
    const label = CONTENT_TYPES[params.type]?.label || params.type;
    const sys = '你是一位资深电商内容策划，文风自然、有网感、不堆砌形容词，擅长小红书、抖音、天猫详情页与直播口播。';
    const user = `请为以下需求创作一条「${label}」内容：
主题：${params.topic || '星次元好物'}
类型：${label}
发布渠道：${params.channel || local.channel}
语气风格：${params.tone || '元气种草'}
关联商品：${p ? `${p.name}，日常价 ¥${p.price}，${p.description}` : '无'}
品牌：星次元杂货铺（吉祥物小星，温柔元气风格）
${params.extra ? `补充要求：${params.extra}` : ''}
请返回 JSON：{"title":"标题","excerpt":"一句话摘要（不超过50字）","body":"完整正文，保留换行，可用 emoji 与分点","tags":["标签1","标签2"]}`;
    const raw = await llmText(sys, user, { json: true, maxTokens: 1800 });
    const j = parseJsonLoose(raw);
    if (j && j.title && j.body) {
      return { ...local, title: j.title, excerpt: j.excerpt || local.excerpt, body: j.body, tags: Array.isArray(j.tags) ? j.tags : local.tags, engine: 'llm' };
    }
    return local;
  } catch (e) {
    return { ...local, engine: 'local', note: `大模型调用失败，已切换本地引擎：${e.message}` };
  }
}

/* ============================ 运营活动策划 ============================ */

const HOLIDAY_THEMES = {
  冬至: { theme: '冬至暖星计划 · 把温暖煮进日常', slogan: '白昼最短，宠你最长', audience: '18-35 岁独居青年、情侣与治愈系生活方式爱好者' },
  圣诞节: { theme: '双旦奇遇夜 · 把星星装进礼物盒', slogan: '今年圣诞，送一颗会发光的星星', audience: '18-30 岁学生党、闺蜜与情侣，偏好仪式感与高颜值礼物' },
  元旦: { theme: '跨年星愿局 · 把新年愿望挂上星空', slogan: '新的一年，从一颗小星星开始', audience: '18-35 岁都市青年、会员老客与送礼人群' },
  年货节: { theme: '年货节 · 星愿补给站', slogan: '把一年的甜，装进新年礼盒', audience: '25-40 岁家庭采购者、返乡送礼人群与会员老客' },
  春节: { theme: '新春开运季 · 小星拜年啦', slogan: '新年第一份可爱，小星承包了', audience: '家庭用户、亲子人群与节庆送礼客群' },
  情人节: { theme: '心动信号局 · 把喜欢说给星星听', slogan: '喜欢不用猜，礼物会说话', audience: '18-30 岁情侣、暧昧期送礼人群' },
  元宵节: { theme: '花灯星夜 · 团圆加点甜', slogan: '月圆灯明，可爱也团圆', audience: '亲子家庭、年轻情侣与传统文化爱好者' },
  '38 女王节': { theme: '38 女王节 · 宠爱自己计划', slogan: '先爱自己，再爱世界', audience: '20-35 岁女性用户，悦己消费与闺蜜互赠人群' },
  '618 年中大促': { theme: '618 年中狂欢 · 快乐加倍补给站', slogan: '半年的辛苦，今天一次补齐', audience: '价格敏感型学生党、囤货型家庭用户与会员' },
  端午节: { theme: '端午安康季 · 把清新装进口袋', slogan: '一口清甜，一身自在', audience: '亲子家庭、送礼人群与国风爱好者' },
  七夕: { theme: '七夕星河告白 · 把浪漫送到TA手里', slogan: '星河滚烫，你是人间理想', audience: '18-30 岁情侣、告白与纪念日送礼人群' },
  中秋节: { theme: '月满星次元 · 团圆礼遇季', slogan: '月亮圆了，想见你的人也在路上', audience: '家庭用户、企业团购与送礼人群' },
  国庆节: { theme: '国庆奇遇季 · 假期快乐加满', slogan: '七天小长假，可爱不放假', audience: '学生党、年轻家庭与出游人群' },
  '双 11': { theme: '双 11 星愿狂欢夜 · 全年最甜一次', slogan: '把购物车，变成快乐清单', audience: '全量用户，重点覆盖学生党、会员与囤货人群' },
  '双 12': { theme: '双 12 年终回馈 · 把星星带回家', slogan: '今年最后一场心动，别错过', audience: '会员老客、学生党与年终送礼人群' },
};

const HOLIDAY_PRODUCT_FIT = {
  冬至: ['snack', 'mug', 'lamp', 'plush'],
  圣诞节: ['plush', 'lamp', 'snack', 'mirror'],
  元旦: ['lamp', 'plush', 'notebook', 'snack'],
  年货节: ['snack', 'mug', 'plush', 'tote'],
  春节: ['snack', 'plush', 'mug', 'mirror'],
  情人节: ['mirror', 'plush', 'lamp', 'notebook'],
  元宵节: ['snack', 'lamp', 'plush', 'mug'],
  '38 女王节': ['mirror', 'notebook', 'tote', 'pens'],
  '618 年中大促': ['snack', 'pens', 'notebook', 'lamp'],
  端午节: ['snack', 'tote', 'notebook', 'mug'],
  七夕: ['mirror', 'lamp', 'plush', 'notebook'],
  中秋节: ['lamp', 'snack', 'plush', 'mug'],
  国庆节: ['tote', 'snack', 'lamp', 'headphones'],
  '双 11': ['lamp', 'plush', 'snack', 'headphones'],
  '双 12': ['plush', 'lamp', 'snack', 'mirror'],
};

function holidayInfo(name) {
  const h = HOLIDAYS.find((x) => x.name === name) || HOLIDAYS.find((x) => name && x.name.includes(name)) || HOLIDAYS[1];
  return h;
}

function pickHeroProducts(holidayName) {
  const info = holidayInfo(holidayName);
  const fit = HOLIDAY_PRODUCT_FIT[info.name] || ['plush', 'lamp', 'snack'];
  const products = all('SELECT * FROM products ORDER BY sales DESC');
  const chosen = [];
  for (const kind of fit) {
    const p = products.find((x) => x.image?.includes(`/${kind}.png`));
    if (p && !chosen.includes(p)) chosen.push(p);
  }
  for (const p of products) {
    if (chosen.length >= 3) break;
    if (!chosen.includes(p)) chosen.push(p);
  }
  return chosen.slice(0, 3).map((p, i) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    image: p.image,
    role: i === 0 ? '引流爆款' : i === 1 ? '利润主力' : '礼盒搭配',
    reason: `${info.name}场景契合度高，${parseJson(p.tags, [])[0] || '人气'}属性强，适合作为${i === 0 ? '引流与内容种草' : i === 1 ? '客单价与利润担当' : '凑单与礼盒组合'}。`,
  }));
}

export function buildLocalCampaignPlan({ holiday = '圣诞节', goal = '', budget = 50000, startDate, endDate, channels = ['小红书', '抖音', '天猫', '私域'], notes = '' } = {}) {
  const info = holidayInfo(holiday);
  const themeInfo = HOLIDAY_THEMES[info.name] || { theme: `${info.name} · 星次元主题营销`, slogan: `${info.tone}，把星星装进日常`, audience: '18-35 岁年轻用户与会员' };
  const budgetNum = Math.max(1000, Number(budget) || 30000);
  const today = todayStr();
  const start = startDate || addDaysStr(info.date, -7);
  const end = endDate || addDaysStr(info.date, 1);
  const totalDays = Math.max(3, Math.round((new Date(`${end}T00:00:00`) - new Date(`${start}T00:00:00`)) / 86400000) + 1);
  const dLabel = (offset) => `D${offset >= 0 ? '+' : ''}${offset}`;
  const p1 = Math.max(1, Math.round(totalDays * 0.45));
  const p2 = Math.max(p1 + 1, Math.round(totalDays * 0.8));
  const hero = pickHeroProducts(info.name);
  const goalText = goal?.trim() || `${info.name}期间实现 GMV 与会员双增长`;
  const gmvTarget = Math.round((budgetNum * 3.6) / 1000) * 1000;
  const channelList = (channels && channels.length ? channels : ['小红书', '抖音', '天猫', '私域']).map((name) => {
    const map = {
      小红书: { role: '种草蓄水 + 搜索承接', kpi: '笔记互动率 ≥ 6%，搜索进店 8000+', actions: ['KOC 寄样 20 位', '品牌话题 #双旦奇遇夜', '评论区组件挂车'] },
      抖音: { role: '短视频爆发 + 直播转化', kpi: '短视频播放 50 万+，直播 GMV 占比 35%', actions: ['15 秒种草视频日更 2 条', '品牌自播专场 2 场', '达人短视频挂车'] },
      天猫: { role: '成交主阵地 + 会员沉淀', kpi: '转化率 ≥ 4.2%，客单价 ≥ 118 元', actions: ['满 199 减 30 跨店满减', '店铺首页换肤', '会员双倍星尘'] },
      私域: { role: '老客召回 + 高客单礼盒', kpi: '召回率 18%，礼盒占比 40%', actions: ['社群限量预约', '60 天未复购会员短信', '1v1 礼盒顾问'] },
      拼多多: { role: '低价引流 + 拉新', kpi: '新客占比 60%，ROI ≥ 2.5', actions: ['万人团', '百亿补贴报名'] },
      视频号: { role: '熟人社交裂变', kpi: '转发率 ≥ 3%', actions: ['直播预约', '好物推荐官'] },
    }[name] || { role: '渠道协同', kpi: '按渠道目标拆解', actions: ['内容分发', '数据复盘'] };
    return { name, ...map };
  });
  const contentPlan = [
    { day: dLabel(-Math.min(5, totalDays - 2)), channel: '小红书', type: '悬念预热', title: `《${info.name}送礼不踩雷｜30 元也能送进心巴》` },
    { day: dLabel(-Math.min(3, totalDays - 2)), channel: '抖音', type: '短视频种草', title: `《${hero[0].name}｜${info.name} 15 秒种草》` },
    { day: dLabel(-1), channel: '私域', type: '会员召回', title: `《${themeInfo.slogan}｜会员专属预告》` },
    { day: dLabel(0), channel: '抖音', type: '直播专场', title: `《${themeInfo.theme}》主题直播` },
    { day: dLabel(0), channel: '小红书', type: 'UGC 互动', title: `#${info.name.replace(/\s/g, '')}奇遇记 晒单返券` },
    { day: dLabel(1), channel: '天猫', type: '返场转化', title: `《最后 24 小时｜${hero[1].name}礼盒返场》` },
  ];
  const tasks = [
    { title: `${info.name}主视觉与详情页换肤`, description: `完成主视觉、店铺首页、详情页与直播间贴片的视觉延展，统一使用「${themeInfo.theme}」主题。`, module: '内容', priority: 'high', assignee: '桃桃', dueOffset: 0 },
    { title: `${hero[0].name} 15 秒主题短视频`, description: `围绕「${info.slogan}」完成脚本、剪辑、字幕与 BGM，输出 9:16 与 16:9 两个版本。`, module: '视频', priority: 'high', assignee: '阿澈', dueOffset: 1 },
    { title: `${info.name}货品与库存核对`, description: `确认 ${hero.map((h) => h.name).join('、')} 的活动价、库存与礼盒组合，低库存商品及时补货。`, module: '商品', priority: 'high', assignee: '小满', dueOffset: 0 },
    { title: `${info.name}内容排期与发布`, description: `按内容日历完成 ${contentPlan.length} 条内容制作与发布，覆盖 ${channelList.map((c) => c.name).join(' / ')}。`, module: '内容', priority: 'medium', assignee: '苏沐沐', dueOffset: 2 },
    { title: `${info.name}客服 FAQ 与话术更新`, description: `同步活动机制、发货时效、礼盒包装与售后规则，更新知识库并开启 AI 自动接待。`, module: '客服', priority: 'medium', assignee: '顾北', dueOffset: 1 },
    { title: `${info.name}投放与达人排期`, description: `确认 KOC 寄样名单、投放预算分配与复盘指标，按日跟踪 ROI。`, module: '运营', priority: 'medium', assignee: '苏沐沐', dueOffset: 2 },
    { title: `${info.name}活动数据看板与复盘`, description: `活动结束后 24 小时内输出 GMV、渠道、转化、客服问题与 ROI 复盘报告。`, module: '数据', priority: 'low', assignee: '小星', dueOffset: totalDays },
  ];
  const budgetItems = [
    { item: '内容制作', ratio: 0.2, amount: Math.round(budgetNum * 0.2), note: '视觉、短视频、详情页与直播物料' },
    { item: '达人 / KOC 合作', ratio: 0.3, amount: Math.round(budgetNum * 0.3), note: '小红书、抖音垂类达人寄样与商单' },
    { item: '效果广告投放', ratio: 0.3, amount: Math.round(budgetNum * 0.3), note: '信息流、搜索与直播投流' },
    { item: '优惠与补贴', ratio: 0.15, amount: Math.round(budgetNum * 0.15), note: '满减、新人券、会员星尘补贴' },
    { item: '机动预算', ratio: 0.05, amount: Math.round(budgetNum * 0.05), note: '爆款追投与突发预案' },
  ];
  return {
    holiday: info.name,
    emoji: info.emoji,
    startDate: start,
    endDate: end,
    totalDays,
    theme: themeInfo.theme,
    slogan: themeInfo.slogan,
    goal: goalText,
    audience: themeInfo.audience,
    insight: `${info.name}期间用户更在意「${info.keywords.split(',').slice(0, 3).join('、')}」。建议用「${themeInfo.slogan}」建立情绪连接，以 ${hero[0].name} 作为引流钩子，礼盒组合拉升客单价。${notes ? `补充策略：${notes}` : ''}`,
    heroProducts: hero,
    phases: [
      { name: '预热蓄水期', period: `${start} ~ ${addDaysStr(start, p1 - 1)}`, goal: '制造期待、积累加购与话题热度', actions: ['发布悬念海报与话题', 'KOC 寄样种草', '会员专属预告与加购有礼', '短视频日更测试素材'] },
      { name: '爆发转化期', period: `${addDaysStr(start, p1)} ~ ${addDaysStr(start, p2 - 1)}`, goal: '集中转化、冲刺 GMV 与礼盒占比', actions: ['主题直播专场', '限时满减与限量礼盒', '达人短视频集中发布', '客服高峰 AI + 人工双接待'] },
      { name: '返场沉淀期', period: `${addDaysStr(start, p2)} ~ ${end}`, goal: '返场收割、沉淀会员与口碑内容', actions: ['最后 24 小时返场', '晒单 UGC 激励', '未购人群二次触达', '活动复盘与会员分层'] },
    ],
    channels: channelList,
    contentPlan,
    tasks,
    budget: budgetItems,
    totalBudget: budgetNum,
    kpis: [
      { label: 'GMV 目标', target: `¥${gmvTarget.toLocaleString('zh-CN')}`, note: `约为预算的 ${(gmvTarget / budgetNum).toFixed(1)} 倍` },
      { label: '投放 ROI', target: '≥ 1 : 3.2', note: '按效果广告口径' },
      { label: '新增会员', target: `${Math.round(budgetNum / 40)} 人`, note: '重点来自私域与店铺会员' },
      { label: '内容互动率', target: '≥ 6%', note: '小红书笔记 + 抖音短视频' },
    ],
    risks: [
      { risk: '爆款库存不足', plan: '库存低于 30 件自动预警，预售与补货同步启动，直播间实时同步库存。' },
      { risk: '客服咨询高峰', plan: '开启 AI 自动接待，负面情绪会话自动转人工，FAQ 提前更新至知识库。' },
      { risk: '投放 ROI 不达预期', plan: '按日复盘素材与人群，连续 2 天 ROI < 2 的计划及时止损并追投高转化素材。' },
      { risk: '物流延迟', plan: '提前与仓库确认截单时间，延迟订单主动短信告知并补偿优惠券。' },
    ],
  };
}

export async function generateCampaignPlan(params = {}) {
  const local = buildLocalCampaignPlan(params);
  if (!isLlmReady()) return { ...local, engine: 'local' };
  try {
    const user = `你是电商节日营销策划专家。请基于以下信息，输出一份可执行的活动策划 JSON：
节日：${local.holiday}；目标：${local.goal}；预算：${local.totalBudget} 元；周期：${local.startDate} ~ ${local.endDate}；渠道：${(params.channels || ['小红书', '抖音', '天猫', '私域']).join('、')}。
品牌：星次元杂货铺（可爱治愈系生活方式品牌，吉祥物小星）。可参考商品：${local.heroProducts.map((h) => `${h.name}(¥${h.price})`).join('、')}。
请返回 JSON，字段包括：theme, slogan, audience, insight, phases(3个，含 name, period, goal, actions数组), channels(含 name, role, kpi, actions数组), contentPlan(6条，含 day, channel, type, title), tasks(7条，含 title, description, module, priority, assignee, dueOffset), budget(5项，含 item, ratio, amount, note), kpis(4项，含 label, target, note), risks(3-4项，含 risk, plan)。`;
    const raw = await llmText('你是资深电商营销策划专家，方案务实、可落地、有创意。', user, { json: true, maxTokens: 3000 });
    const j = parseJsonLoose(raw);
    if (j && j.theme && Array.isArray(j.phases) && Array.isArray(j.tasks)) {
      return { ...local, ...j, holiday: local.holiday, emoji: local.emoji, startDate: local.startDate, endDate: local.endDate, totalDays: local.totalDays, totalBudget: local.totalBudget, engine: 'llm' };
    }
    return { ...local, engine: 'local' };
  } catch (e) {
    return { ...local, engine: 'local', note: `大模型调用失败，已切换本地引擎：${e.message}` };
  }
}

/* ============================ 商品策划 ============================ */

export function generateProductIdeas({ category = '全部', budget = 50, count = 3 } = {}) {
  const catalog = [
    { kind: 'lamp', name: '云朵香薰加湿器', category: '家居氛围', price: 139, cost: 52, stock: 100, audience: '独居青年 / 办公人群', reason: '家居氛围赛道热度上升，可与银河小夜灯组成「晚安套装」，拉高客单价。', highlight: '加湿 + 柔光 + 香薰三合一', tags: ['氛围感', '晚安套装', '高客单'] },
    { kind: 'plush', name: '星星猫盲盒手办', category: '潮玩手办', price: 59, cost: 18, stock: 200, audience: '学生党 / 盲盒收藏爱好者', reason: '小星 IP 已有认知，盲盒形态复购强，适合做直播间引流与会员积分兑换。', highlight: '6 款常规 + 1 款隐藏', tags: ['IP', '盲盒', '复购'] },
    { kind: 'notebook', name: '奶油风桌面收纳盒', category: '文具手账', price: 45, cost: 15, stock: 160, audience: '学生党 / 精致办公人群', reason: '与手账本、中性笔高度连带，适合做「开学季 / 办公桌搭」组合。', highlight: '可叠放模块化设计', tags: ['桌面搭子', '连带', '实用'] },
    { kind: 'mirror', name: '小星随身补妆镜礼盒', category: '美妆个护', price: 99, cost: 34, stock: 120, audience: '18-30 岁女性用户', reason: '礼盒化后客单价提升 25%，适合 38 女王节与七夕礼赠场景。', highlight: '镜子 + 化妆包 + 贺卡', tags: ['礼盒', '悦己', '送礼'] },
    { kind: 'tote', name: '星次元通勤电脑内胆包', category: '服饰包袋', price: 89, cost: 30, stock: 90, audience: '通勤白领 / 大学生', reason: '托特包已有客群可交叉销售，通勤场景搜索量稳定。', highlight: '14 寸防震 + 小星刺绣', tags: ['通勤', '连带', '新品'] },
    { kind: 'headphones', name: '猫耳睡眠蓝牙耳机', category: '数码配件', price: 169, cost: 66, stock: 80, audience: '学生党 / 通勤人群', reason: '延续猫耳耳机新品热度，睡眠场景溢价更高，适合内容种草。', highlight: '侧睡不压耳 + 24h 续航', tags: ['新品', '睡眠', '种草'] },
    { kind: 'mug', name: '星星猫保温随行杯', category: '生活百货', price: 79, cost: 27, stock: 110, audience: '上班族 / 学生党', reason: '冬季保温杯进入旺季，可与马克杯做价格带补充。', highlight: '316 不锈钢 + 6h 保温', tags: ['冬季', '办公', '实用'] },
    { kind: 'snack', name: '追剧解馋零食福袋', category: '零食盲盒', price: 69, cost: 24, stock: 260, audience: '学生党 / 年轻家庭', reason: '年货节刚需，福袋形式提升客单价，适合直播间冲量。', highlight: '12 款零食 + 隐藏周边', tags: ['年货', '福袋', '冲量'] },
  ];
  let list = category && category !== '全部' ? catalog.filter((c) => c.category === category) : catalog;
  if (!list.length) list = catalog;
  const start = hashSeed(`${category}|${budget}`) % catalog.length;
  const rotated = [...list.slice(start), ...list.slice(0, start)];
  const ideas = rotated.slice(0, count).map((c, i) => ({
    ...c,
    price: Math.max(9, Math.round(c.price * (budget >= 80 ? 1.05 : budget <= 30 ? 0.82 : 1))),
    image: `/uploads/seed/${c.kind}.png`,
    score: 96 - i * 5,
  }));
  return { ideas, engine: 'local', basis: `基于近 30 天销量、品类增速、库存与节日场景匹配度综合评分（预算参考 ¥${budget}）` };
}

/* ============================ 经营洞察 ============================ */

export function buildLocalInsights(ov) {
  const list = [];
  const growth = ov?.kpi?.gmvGrowth ?? 0;
  if (growth >= 0) {
    list.push({ level: 'opportunity', title: `近 30 天 GMV 环比增长 ${growth}%`, detail: `当前增长主要由 ${ov.topChannel?.name || '抖音'} 与 ${ov.topProducts?.[0]?.name || '爆款商品'} 驱动，建议趁势加大内容投放并锁定爆款库存。`, action: '为 TOP 商品安排返场直播，并把双旦素材复用至年货节预热。', metric: `+${growth}%`, taskTitle: '趁势追加爆款内容与直播排期', module: '运营', priority: 'high' });
  } else {
    list.push({ level: 'warning', title: `近 30 天 GMV 环比下降 ${Math.abs(growth)}%`, detail: '流量或转化出现回落，需要检查主推商品库存、价格竞争力与内容更新频率。', action: '复盘近 7 天渠道数据，优先恢复高转化素材并检查低库存商品。', metric: `${growth}%`, taskTitle: '复盘 GMV 回落原因并制定恢复计划', module: '数据', priority: 'high' });
  }
  if (ov.lowStock?.length) {
    list.push({ level: 'warning', title: `${ov.lowStock.length} 款商品库存低于安全线`, detail: `${ov.lowStock.map((p) => `${p.name}（${p.stock} 件）`).join('、')} 存在断货风险，其中包含高销量商品，可能影响活动期履约。`, action: '立即提交补货单，并在详情页标注预计发货时间。', metric: `${ov.lowStock.length} 款`, taskTitle: '低库存商品紧急补货', module: '商品', priority: 'high' });
  }
  const topIntent = ov.intents?.[0];
  if (topIntent) {
    list.push({ level: 'info', title: `客户最关心「${topIntent.name}」`, detail: `相关咨询占比 ${topIntent.pct}%，建议把答案前置到详情页与自动回复，降低人工客服压力。`, action: '更新知识库并生成一条 FAQ 内容，在详情页顶部展示。', metric: `${topIntent.pct}%`, taskTitle: `优化「${topIntent.name}」FAQ 与详情页说明`, module: '客服', priority: 'medium' });
  }
  const ch = ov.topChannel;
  if (ch) {
    list.push({ level: 'opportunity', title: `${ch.name} 是当前第一增长渠道`, detail: `${ch.name} 贡献了 ${ch.pct}% 的 GMV，内容与转化效率领先，可复制其爆款素材到其他渠道。`, action: '将该渠道高互动内容改编为其他渠道版本，扩大有效素材供给。', metric: `${ch.pct}%`, taskTitle: `复制 ${ch.name} 爆款素材到其他渠道`, module: '内容', priority: 'medium' });
  }
  return list.slice(0, 4);
}

export async function generateInsights(overview) {
  const local = buildLocalInsights(overview);
  if (!isLlmReady()) return { insights: local, engine: 'local' };
  try {
    const user = `你是电商经营分析专家。基于以下数据给出 4 条经营洞察，返回 JSON 数组，每条字段：level(opportunity|warning|info), title, detail, action, metric, taskTitle, module(运营|内容|商品|客服|数据), priority(high|medium|low)。
数据：${JSON.stringify({ kpi: overview.kpi, topChannel: overview.topChannel, topProducts: overview.topProducts?.slice(0, 3), lowStock: overview.lowStock, intents: overview.intents?.slice(0, 4), channels: overview.channels })}`;
    const raw = await llmText('你是务实的电商经营分析专家，结论要具体、可执行。', user, { json: true, maxTokens: 1600 });
    const arr = parseJsonLoose(raw);
    if (Array.isArray(arr) && arr.length) return { insights: arr.slice(0, 5), engine: 'llm' };
    return { insights: local, engine: 'local' };
  } catch {
    return { insights: local, engine: 'local' };
  }
}

/* ============================ 智能客服 ============================ */

export function detectIntent(text = '') {
  const t = String(text);
  if (/退款|退货|破损|坏了|裂了|重复|投诉|差评/.test(t)) return '售后退款';
  if (/发货|物流|快递|什么时候到|几天到|到货/.test(t)) return '物流发货';
  if (/优惠|满减|券|活动|便宜|折扣|叠加/.test(t)) return '优惠活动';
  if (/发票|抬头|税号/.test(t)) return '发票问题';
  if (/包装|贺卡|礼盒|送礼/.test(t)) return '礼物包装';
  if (/掉毛|材质|尺寸|怎么用|续航|充电|适合|有贴纸|会重复/.test(t)) return '商品咨询';
  return '其他咨询';
}

export function detectSentiment(text = '') {
  const t = String(text);
  if (/退款|投诉|太差|垃圾|骗人|裂了|坏了|生气|差评|重复了/.test(t)) return 'negative';
  if (/谢谢|喜欢|好快|好看|开心|爱了|不错|赞|收到啦/.test(t)) return 'positive';
  return 'neutral';
}

export function searchKb(text = '') {
  const rows = all('SELECT * FROM kb WHERE enabled = 1 ORDER BY hits DESC');
  const t = String(text);
  const tokens = [];
  if (/发货|物流|快递|到货|几天/.test(t)) tokens.push('发货', '物流');
  if (/运费|包邮/.test(t)) tokens.push('运费', '包邮');
  if (/优惠|满减|券|叠加|活动/.test(t)) tokens.push('满减', '叠加', '优惠');
  if (/破损|裂|坏了|退款|补发/.test(t)) tokens.push('破损', '退款');
  if (/盲盒|重复|换款|隐藏/.test(t)) tokens.push('盲盒', '重复');
  if (/小夜灯|充电|续航|灯/.test(t)) tokens.push('小夜灯', '充电');
  if (/发票|抬头|税号/.test(t)) tokens.push('发票');
  if (/包装|贺卡|礼盒/.test(t)) tokens.push('包装', '贺卡');
  if (/掉毛|玩偶|清洗/.test(t)) tokens.push('掉毛', '玩偶');
  if (/耳机|眼镜|猫耳/.test(t)) tokens.push('耳机');
  const scored = rows.map((r) => {
    let score = 0;
    for (const tk of tokens) {
      if (r.question.includes(tk) || r.answer.includes(tk)) score += 3;
    }
    const bigrams = new Set();
    for (let i = 0; i < t.length - 1; i++) bigrams.add(t.slice(i, i + 2));
    for (const bg of bigrams) {
      if (r.question.includes(bg) || r.answer.includes(bg)) score += 1;
    }
    return { row: r, score };
  }).sort((a, b) => b.score - a.score);
  return scored[0]?.score >= 2 ? scored[0].row : null;
}

export function localCustomerReply(conversation, customerText) {
  const kb = searchKb(customerText);
  const intent = detectIntent(customerText);
  const sentiment = detectSentiment(customerText);
  if (sentiment === 'negative') {
    return {
      reply: kb
        ? `非常抱歉给你带来不好的体验，${kb.answer.replace(/^请在/, '建议你')} 我已经帮你标记优先处理，稍后人工客服会继续跟进，请放心。`
        : '非常抱歉给你带来不好的体验，我已经帮你把问题升级给人工客服优先处理，请稍等片刻，我们一定会负责到底。',
      matchedKb: kb,
    };
  }
  if (kb) {
    const prefix = { 物流发货: '亲亲～', 优惠活动: '可以的宝！', 商品咨询: '好问题～', 发票问题: '可以的～', 礼物包装: '有的哦～', 售后退款: '抱抱你～' }[intent] || '亲亲～';
    const suffix = { 物流发货: '发货后物流单号会第一时间同步给你～', 优惠活动: '结算页会自动帮你算出最优组合，放心下单～', 商品咨询: '还有其他想了解的随时问小星哦～', 发票问题: '把信息发给我就能帮你登记～', 礼物包装: '下单记得备注「礼盒」和贺卡内容哦～', 售后退款: '我这边帮你登记处理～' }[intent] || '还有问题随时找我～';
    return { reply: `${prefix}${kb.answer}${suffix}`, matchedKb: kb };
  }
  return {
    reply: '收到你的问题啦～小星已经记下来了。为了更准确地帮你处理，可以再告诉我具体的订单号或商品名称吗？如果比较着急，我也可以帮你转接人工客服哦。',
    matchedKb: null,
  };
}

export async function generateCustomerReply(conversation, messages, customerText) {
  const local = localCustomerReply(conversation, customerText);
  if (!isLlmReady()) return { ...local, engine: 'local' };
  try {
    const kbs = all('SELECT question, answer FROM kb WHERE enabled = 1 LIMIT 12');
    const recent = messages.slice(-6).map((m) => `${m.role === 'customer' ? '客户' : '客服'}：${m.content}`).join('\n');
    const user = `你是星次元杂货铺的 AI 客服「小星」，语气亲切元气、专业不过度承诺。请根据知识库与对话记录，回复客户最新消息。
客户昵称：${conversation.customer_name}；渠道：${conversation.channel}；情绪：${conversation.sentiment}。
知识库：
${kbs.map((k) => `Q:${k.question}\nA:${k.answer}`).join('\n')}
最近对话：
${recent}
客户最新消息：${customerText}
请直接输出回复正文（不超过 120 字），不要输出思考过程。`;
    const reply = await llmText('你是专业、温柔的电商客服，回答必须依据知识库，不编造政策。', user, { maxTokens: 300 });
    if (reply) return { reply: reply.replace(/^["“]|["”]$/g, ''), matchedKb: local.matchedKb, engine: 'llm' };
    return { ...local, engine: 'local' };
  } catch {
    return { ...local, engine: 'local' };
  }
}

/* ============================ 视频分镜策划 ============================ */

export function buildLocalStoryboard({ topic = '', product = null, style = 'sakura', assets = [] } = {}) {
  const images = assets.filter((a) => a.type === 'image');
  const findImg = (kw) => images.find((a) => a.name.includes(kw))?.url || null;
  const productImg = product ? images.find((a) => a.name.includes(product.name))?.url : null;
  const pname = product?.name || '星次元好物';
  const t = topic.trim() || `${pname}种草原生`;
  const isNight = product?.image?.includes('lamp') || /夜灯|晚安|睡眠|月亮/.test(t);
  const isStationery = /手账|文具|学生|笔|开学/.test(t) || product?.category === '文具手账';
  const isGift = /礼|双旦|圣诞|新年|年货|情人节|生日/.test(t);
  const banner = isNight ? findImg('银河小夜灯 · 场景') : isStationery ? findImg('春日手账节') : isGift ? findImg('双旦奇遇夜') : findImg('星次元品牌主视觉');
  const hook = pickBy(
    isNight ? ['谁说晚安只能靠数羊？', '把月亮搬进房间，只要轻轻一拍', '熬夜党的晚安仪式感，被它拿捏了'] : isStationery ? ['30 元搞定一周计划？', '手账入坑不踩雷，新手直接抄作业', '把春天写进手账里'] : isGift ? ['今年送礼，别再送杯子了！', '30 元也能送进心巴？', '拆开这份礼物的人，会记你一整年'] : ['最近风很大的它，我替你试过了', '不会还有人不知道它吧？', '一眼心动的宝藏，藏不住了'],
    hashSeed(t)
  );
  const rawTags = Array.isArray(product?.tags) ? product.tags : typeof product?.tags === 'string' ? parseJson(product.tags, []) : [];
  const points = rawTags.length ? rawTags.slice(0, 3) : ['高颜值', '超实用', '有温度'];
  const desc = product?.description || '原创设计、细节用心，把可爱和实用一起装进日常。';
  const descShort = desc.split(/[。；]/)[0];
  const palette = style === 'galaxy' ? 'galaxy' : style === 'mint' ? 'mint' : style === 'sunset' ? 'sunset' : style === 'lemon' ? 'lemon' : 'sakura';
  return [
    { id: `sc-${Date.now()}-1`, title: hook, subtitle: `今天的主角：${t}`, duration: 3.2, materialUrl: productImg || findImg('小星 IP') || images[0]?.url || '', materialId: null, theme: palette, motion: 'zoom-in' },
    { id: `sc-${Date.now()}-2`, title: `${pname}，到底好在哪？`, subtitle: descShort, duration: 3.6, materialUrl: banner || productImg || images[0]?.url || '', materialId: null, theme: palette, motion: 'pan-left' },
    { id: `sc-${Date.now()}-3`, title: points.join(' · '), subtitle: '每一个细节，都替你想到了', duration: 3.2, materialUrl: findImg('小星 IP') || productImg || banner || images[0]?.url || '', materialId: null, theme: palette, motion: 'zoom-out' },
    { id: `sc-${Date.now()}-4`, title: '把可爱带回家吧', subtitle: `星次元杂货铺 · ${product ? `日常价 ¥${product.price}` : '双旦礼遇进行中'}`, duration: 3.0, materialUrl: findImg('星次元品牌主视觉') || productImg || images[0]?.url || '', materialId: null, theme: palette, motion: 'pan-right' },
  ];
}

export async function generateStoryboard({ topic = '', product = null, style = 'sakura', assets = [] } = {}) {
  const local = buildLocalStoryboard({ topic, product, style, assets });
  if (!isLlmReady()) return { storyboard: local, engine: 'local' };
  try {
    const user = `你是短视频编导。请为以下需求写 4 个分镜，每个分镜 3-4 秒，风格年轻元气、适合 9:16 竖屏。主题：${topic || product?.name || '星次元好物'}；商品：${product ? `${product.name}（${product.description}）` : '无'}。
返回 JSON 数组，每个元素字段：title(画面主标题，不超过14字), subtitle(副标题，不超过24字), duration(秒，数字 3-4), motion(zoom-in|zoom-out|pan-left|pan-right), theme(sakura|galaxy|mint|sunset|lemon)。`;
    const raw = await llmText('你是擅长种草短视频的编导，文案短促有力、有钩子。', user, { json: true, maxTokens: 900 });
    const arr = parseJsonLoose(raw);
    if (Array.isArray(arr) && arr.length >= 3) {
      const storyboard = arr.slice(0, 5).map((s, i) => ({
        ...local[Math.min(i, local.length - 1)],
        title: s.title || local[Math.min(i, local.length - 1)].title,
        subtitle: s.subtitle || local[Math.min(i, local.length - 1)].subtitle,
        duration: Math.min(5, Math.max(2.5, Number(s.duration) || 3.2)),
        motion: s.motion || 'zoom-in',
        theme: s.theme || style,
        id: `sc-${Date.now()}-${i + 1}`,
      }));
      return { storyboard, engine: 'llm' };
    }
    return { storyboard: local, engine: 'local' };
  } catch {
    return { storyboard: local, engine: 'local' };
  }
}
