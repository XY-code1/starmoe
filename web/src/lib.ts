// 星次元 · 通用格式化与字典
export const cls = (...args: any[]) => args.filter(Boolean).join(' ');

export const money = (n: any, compact = false) => {
  const v = Number(n) || 0;
  if (compact && Math.abs(v) >= 10000) return `¥${(v / 10000).toFixed(v >= 100000 ? 1 : 2)}万`;
  return `¥${v.toLocaleString('zh-CN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
export const num = (n: any) => (Number(n) || 0).toLocaleString('zh-CN');
export const signed = (n: any, unit = '%') => `${Number(n) >= 0 ? '+' : ''}${Number(n || 0).toFixed(1)}${unit}`;

export const parseDate = (s: any) => {
  if (!s) return null;
  if (s instanceof Date) return s;
  const d = new Date(String(s).replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
};
export const timeAgo = (s: any) => {
  const d = parseDate(s);
  if (!d) return '';
  const diff = Date.now() - d.getTime();
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 86400000 * 7) return `${Math.floor(diff / 86400000)} 天前`;
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
};
export const fmtDateTime = (s: any) => (s ? String(s).slice(0, 16) : '—');
export const fmtDate = (s: any) => (s ? String(s).slice(0, 10) : '—');
export const fmtShortDate = (s: any) => {
  const d = parseDate(s);
  return d ? `${d.getMonth() + 1}/${d.getDate()}` : '—';
};
export const fmtTime = (s: any) => (s ? String(s).slice(11, 16) : '');
export const bytes = (n: any) => {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  if (v < 1024 * 1024 * 1024) return `${(v / 1024 / 1024).toFixed(1)} MB`;
  return `${(v / 1024 / 1024 / 1024).toFixed(2)} GB`;
};
export const pad2 = (n: number) => String(n).padStart(2, '0');
export const dateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const addDays = (date: string | Date, n: number) => {
  const d = typeof date === 'string' ? new Date(`${date.slice(0, 10)}T00:00:00`) : new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};
export const addDaysStr = (date: string | Date, n: number) => dateStr(addDays(date, n));
export const todayStr = () => dateStr(new Date());

export const CHANNEL_COLORS: Record<string, string> = { 小红书: '#c62f45', 抖音: '#f2a81d', 天猫: '#b85c38', 私域: '#22b8cf', 拼多多: '#a8680a', 公众号: '#18a87c', 视频号: '#d97706' };
export const channelColor = (c: string) => CHANNEL_COLORS[c] || '#b8790a';

export const PRODUCT_STATUS: Record<string, { label: string; tone: string }> = { on: { label: '在售', tone: 'mint' }, off: { label: '已下架', tone: 'neutral' }, draft: { label: '草稿', tone: 'amber' } };
export const CONTENT_STATUS: Record<string, { label: string; tone: string }> = { draft: { label: '草稿', tone: 'neutral' }, scheduled: { label: '已排期', tone: 'violet' }, published: { label: '已发布', tone: 'mint' } };
export const TASK_STATUS: Record<string, { label: string; tone: string; color: string }> = { todo: { label: '待办', tone: 'neutral', color: '#8a8f9c' }, doing: { label: '进行中', tone: 'violet', color: '#a8680a' }, done: { label: '已完成', tone: 'mint', color: '#12946b' } };
export const PRIORITY: Record<string, { label: string; tone: string }> = { high: { label: '高优', tone: 'rose' }, medium: { label: '中优', tone: 'amber' }, low: { label: '低优', tone: 'sky' } };
export const CAMPAIGN_STATUS: Record<string, { label: string; tone: string }> = { planning: { label: '筹备中', tone: 'violet' }, active: { label: '进行中', tone: 'mint' }, done: { label: '已结束', tone: 'neutral' } };
export const CONV_STATUS: Record<string, { label: string; tone: string }> = { ai: { label: 'AI 接待', tone: 'violet' }, human: { label: '人工处理', tone: 'rose' }, closed: { label: '已结束', tone: 'neutral' } };
export const SENTIMENT: Record<string, { label: string; tone: string; emoji: string }> = { positive: { label: '正向', tone: 'mint', emoji: '😊' }, neutral: { label: '中性', tone: 'sky', emoji: '🙂' }, negative: { label: '负面', tone: 'rose', emoji: '😣' } };
export const RENDER_STATUS: Record<string, { label: string; tone: string }> = { queued: { label: '排队中', tone: 'amber' }, rendering: { label: '渲染中', tone: 'violet' }, completed: { label: '已完成', tone: 'mint' }, failed: { label: '失败', tone: 'rose' } };
export const ASSET_TYPE: Record<string, { label: string; tone: string }> = { image: { label: '图片', tone: 'violet' }, video: { label: '视频', tone: 'rose' }, audio: { label: '音频', tone: 'sky' }, pdf: { label: 'PDF', tone: 'amber' }, doc: { label: '文档', tone: 'mint' } };
export const CONTENT_TYPE_LABEL: Record<string, string> = { post: '小红书种草', detail: '商品详情页', script: '短视频脚本', livestream: '直播口播稿', article: '公众号推文', holiday: '节日文案' };
export const PAGE_PATHS: Record<string, string> = { dashboard: '/', agent: '/agent', content: '/content', video: '/video', products: '/products', assets: '/assets', campaigns: '/campaigns', tasks: '/tasks', analytics: '/analytics', service: '/service', settings: '/settings' };
export const PAGE_TITLES: Record<string, string> = { dashboard: '驾驶舱', agent: '智能体中心', content: '内容中心', video: '视频工坊', products: '商品中心', assets: '素材中心', campaigns: '运营策划', tasks: '任务中心', analytics: '数据分析', service: '智能客服', settings: '系统设置' };
export const VIDEO_STYLES = [
  { id: 'sakura', name: '粉樱治愈', colors: ['#b85c38', '#f6ddc4'] },
  { id: 'galaxy', name: '星河梦幻', colors: ['#1b1f27', '#d98e0c'] },
  { id: 'mint', name: '清新薄荷', colors: ['#12946b', '#8fe6cb'] },
  { id: 'sunset', name: '暖阳橘粉', colors: ['#d97706', '#ffd07a'] },
  { id: 'lemon', name: '柠檬元气', colors: ['#ffbe4a', '#fff3d6'] },
];
export const VIDEO_THEMES = [
  { id: 'sakura', name: '粉樱', c1: '#b85c38', c2: '#e3a97c', accent: '#ffe2a0' },
  { id: 'galaxy', name: '星河', c1: '#1b1f27', c2: '#d98e0c', accent: '#ffe2a0' },
  { id: 'mint', name: '薄荷', c1: '#12946b', c2: '#2fc796', accent: '#ffe2a0' },
  { id: 'sunset', name: '暖阳', c1: '#d97706', c2: '#e8a05c', accent: '#ffe2a0' },
  { id: 'lemon', name: '柠檬', c1: '#ffbe4a', c2: '#ffd07a', accent: '#b85c38' },
  { id: 'violet', name: '曜金', c1: '#1b1f27', c2: '#f2a81d', accent: '#ffe2a0' },
];
export const VIDEO_PROVIDER_LABEL: Record<string, string> = { local: '本地引擎', jimeng: '即梦 AI', vidu: 'Vidu' };
export const RATIO_LABEL: Record<string, string> = { '9:16': '竖屏 9:16', '16:9': '横屏 16:9', '1:1': '方形 1:1', '4:3': '横屏 4:3' };
export const AVATAR_COLORS = ['#a8680a', '#b85c38', '#0e8fa8', '#b45309', '#12946b', '#9a3412', '#7a5308'];
