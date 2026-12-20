import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Smartphone, RefreshCw, Sparkles, LayoutDashboard, Bot, PenTool, Clapperboard, Package, FolderOpen, CalendarHeart,
  ChartNoAxesCombined, MessagesSquare, ListChecks, Settings, Send, ArrowUp, ArrowDown, Wifi, WifiOff, ChevronRight,
  CheckCircle2, Clock, Plus, Play, AlertTriangle, Wallet, ShoppingCart, Target, Zap, QrCode, Store, PartyPopper,
  CircleDot, Headphones, UserRound, Lightbulb, X,
} from 'lucide-react';
import { get, post } from '../api';
import { money, num, timeAgo, fmtDate, cls, channelColor } from '../lib';
import Mascot from '../components/Mascot';

const PAGES = [
  { key: 'dashboard', label: '驾驶舱', icon: LayoutDashboard, color: '#a8680a' },
  { key: 'agent', label: '智能体', icon: Bot, color: '#d98e0c' },
  { key: 'campaigns', label: '运营策划', icon: CalendarHeart, color: '#b85c38' },
  { key: 'content', label: '内容中心', icon: PenTool, color: '#d97706' },
  { key: 'video', label: '视频工坊', icon: Clapperboard, color: '#0e8fa8' },
  { key: 'products', label: '商品中心', icon: Package, color: '#18a87c' },
  { key: 'assets', label: '素材中心', icon: FolderOpen, color: '#f2a81d' },
  { key: 'analytics', label: '数据分析', icon: ChartNoAxesCombined, color: '#a8680a' },
  { key: 'service', label: '智能客服', icon: MessagesSquare, color: '#18a87c' },
  { key: 'tasks', label: '任务中心', icon: ListChecks, color: '#b85c38' },
  { key: 'settings', label: '系统设置', icon: Settings, color: '#8a8f9c' },
];
const TABS = [
  { key: 'home', label: '遥控', icon: Smartphone },
  { key: 'agent', label: '小星', icon: Sparkles },
  { key: 'products', label: '商品', icon: Package },
  { key: 'tasks', label: '任务', icon: ListChecks },
  { key: 'service', label: '客服', icon: Headphones },
];
const QUICK_PROMPTS = [
  '分析近 30 天销售，给出 3 条建议并生成改进任务',
  '为银河小夜灯写 3 条小红书文案并排期',
  '把库存低于 30 的商品整理成补货任务',
  '处理未读客服消息，并总结客户最关心的问题',
  '策划一场年货节活动，预算 8 万，并拆解任务',
];
const MODULES = ['内容', '视频', '商品', '运营', '客服', '数据'];
const TASK_ST: Record<string, { label: string; tone: string }> = { todo: { label: '待办', tone: 'neutral' }, doing: { label: '进行中', tone: 'violet' }, done: { label: '已完成', tone: 'mint' } };
const CONTENT_TYPES = [{ v: 'post', l: '小红书种草' }, { v: 'script', l: '短视频脚本' }, { v: 'holiday', l: '节日文案' }, { v: 'livestream', l: '直播口播' }];

type Flash = { id: number; text: string; tone: 'ok' | 'err' | 'info' };

export default function Mobile() {
  const token = useMemo(() => new URLSearchParams(window.location.search).get('token') || '', []);
  const [phase, setPhase] = useState<'loading' | 'invalid' | 'ready'>('loading');
  const [invalidMsg, setInvalidMsg] = useState('');
  const [pair, setPair] = useState<any>(null);
  const [state, setState] = useState<any>(null);
  const [tab, setTab] = useState('home');
  const [flashes, setFlashes] = useState<Flash[]>([]);
  const [wsOk, setWsOk] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activePage, setActivePage] = useState('');
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const wsRef = useRef<WebSocket | null>(null);
  const flashId = useRef(0);

  // 小星
  const [prompt, setPrompt] = useState('');
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentRuns, setAgentRuns] = useState<any[]>([]);
  const [openRun, setOpenRun] = useState<number | null>(null);

  // 商品
  const [prodSearch, setProdSearch] = useState('');

  // 任务
  const [newTask, setNewTask] = useState<any>({ title: '', module: '运营', assignee: '小星' });
  const [taskBusy, setTaskBusy] = useState(false);

  // 客服
  const [replyFor, setReplyFor] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');

  // 生成内容 / 视频渲染
  const [contentForm, setContentForm] = useState<any>({ type: 'post', topic: '', schedule: true });
  const [contentBusy, setContentBusy] = useState(false);
  const [renderBusy, setRenderBusy] = useState<number | null>(null);

  const flash = useCallback((text: string, tone: Flash['tone'] = 'ok') => {
    const id = ++flashId.current;
    setFlashes((f) => [...f.slice(-2), { id, text, tone }]);
    setTimeout(() => setFlashes((f) => f.filter((x) => x.id !== id)), 3600);
  }, []);

  const markInvalid = (msg: string) => {
    setInvalidMsg(msg || '二维码已过期，请在电脑端重新生成');
    setPhase('invalid');
  };

  const loadState = useCallback(async (silent = false) => {
    if (!token) { markInvalid('缺少遥控令牌，请重新扫描电脑端二维码'); return; }
    if (!silent) setRefreshing(true);
    try {
      const s = await get(`/remote/${token}/state`);
      setState(s);
      setPhase('ready');
    } catch (e: any) {
      const msg = e.message || '连接失败';
      if (/过期|令牌|不存在|410/.test(msg)) markInvalid(msg);
      else if (!silent) flash(msg, 'err');
    } finally {
      setRefreshing(false);
    }
  }, [token, flash]);

  // 首次校验 + 加载
  useEffect(() => {
    (async () => {
      try {
        const p = await get(`/pair/${token}`);
        setPair(p);
        await loadState();
      } catch (e: any) {
        markInvalid(e.message || '二维码已过期，请在电脑端重新生成');
      }
    })();
  }, [token]);

  // 轮询
  useEffect(() => {
    if (phase !== 'ready') return;
    const t = setInterval(() => loadState(true), 7000);
    return () => clearInterval(t);
  }, [phase, loadState]);

  // WebSocket 实时同步
  useEffect(() => {
    if (phase !== 'ready' || !state?.sessionId || !token) return;
    let closed = false;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${window.location.host}/ws?session=${encodeURIComponent(state.sessionId)}&role=mobile&token=${encodeURIComponent(token)}`);
      wsRef.current = ws;
      ws.onopen = () => setWsOk(true);
      ws.onmessage = (ev) => {
        let m: any;
        try { m = JSON.parse(ev.data); } catch { return; }
        if (m.type === 'remote:refresh' || m.type === 'remote:agent' || m.type === 'remote:navigate') {
          loadState(true);
        }
      };
      ws.onclose = () => { if (!closed) setWsOk(false); };
      ws.onerror = () => setWsOk(false);
    } catch { setWsOk(false); }
    return () => { closed = true; try { wsRef.current?.close(); } catch { /* ignore */ } };
  }, [phase, state?.sessionId, token, loadState]);

  const cmd = async (type: string, payload: any = {}, okMsg?: string, key?: string) => {
    if (key) setBusy((b) => ({ ...b, [key]: true }));
    try {
      const r = await post(`/remote/${token}/command`, { type, payload });
      if (okMsg) flash(okMsg, 'ok');
      await loadState(true);
      return r;
    } catch (e: any) {
      const msg = e.message || '操作失败';
      if (/过期|令牌|410/.test(msg)) markInvalid(msg);
      else flash(msg, 'err');
      return null;
    } finally {
      if (key) setBusy((b) => ({ ...b, [key]: false }));
    }
  };

  const navigateDesktop = async (page: string) => {
    const label = PAGES.find((p) => p.key === page)?.label || page;
    const r = await cmd('navigate', { page }, `电脑端已切换到「${label}」`);
    if (r) setActivePage(page);
  };

  const runAgent = async (text?: string) => {
    const p = (text ?? prompt).trim();
    if (!p) { flash('先告诉小星你想完成什么', 'info'); return; }
    setAgentBusy(true);
    setPrompt('');
    try {
      const r = await cmd('agent_chat', { prompt: p }, undefined);
      if (r?.run) {
        setAgentRuns((list) => [r.run, ...list].slice(0, 8));
        setOpenRun(r.run.id);
        flash('小星已在电脑端完成指令', 'ok');
      }
    } finally { setAgentBusy(false); }
  };

  const toggleProduct = async (p: any) => {
    const next = p.status === 'on' ? 'off' : 'on';
    await cmd('product_toggle', { productId: p.id, status: next }, `「${p.name}」已${next === 'on' ? '上架' : '下架'}`, `prod-${p.id}`);
  };

  const changeTask = async (t: any, status: string) => {
    await cmd('task_status', { taskId: t.id, status }, `任务已更新为${TASK_ST[status].label}`, `task-${t.id}`);
  };

  const createTask = async () => {
    if (!newTask.title.trim()) { flash('请填写任务标题', 'info'); return; }
    setTaskBusy(true);
    const r = await cmd('task_create', { ...newTask, title: newTask.title.trim() }, '任务已创建并同步到电脑端');
    if (r) setNewTask({ title: '', module: '运营', assignee: '小星' });
    setTaskBusy(false);
  };

  const aiReply = async (c: any) => {
    const r = await cmd('customer_ai_reply', { conversationId: c.id }, `已用 AI 回复「${c.customer_name}」`, `conv-ai-${c.id}`);
    if (r?.result?.replies?.[0]) flash(`回复内容：${r.result.replies[0].reply.slice(0, 46)}…`, 'info');
  };

  const sendReply = async (c: any) => {
    const content = replyText.trim();
    if (!content) { flash('请输入回复内容', 'info'); return; }
    const r = await cmd('customer_send', { conversationId: c.id, content }, `已回复「${c.customer_name}」`, `conv-send-${c.id}`);
    if (r) { setReplyFor(null); setReplyText(''); }
  };

  const generateContent = async () => {
    if (!contentForm.topic.trim()) { flash('请填写内容主题', 'info'); return; }
    setContentBusy(true);
    const r = await cmd('content_generate_save', { ...contentForm, topic: contentForm.topic.trim(), channel: contentForm.type === 'post' ? '小红书' : contentForm.type === 'script' ? '抖音' : contentForm.type === 'holiday' ? '私域' : '抖音' }, undefined, 'gen-content');
    if (r?.result) { flash(`已生成并保存《${r.result.title}》`, 'ok'); setContentForm((f: any) => ({ ...f, topic: '' })); }
    setContentBusy(false);
  };

  const renderVideo = async (v: any) => {
    setRenderBusy(v.id);
    const r = await cmd('video_render', { projectId: v.id, provider: v.provider || 'local' });
    if (r?.render) flash(`已启动《${v.title}》渲染 #${r.render.id}，完成后自动入库`, 'ok');
    setRenderBusy(null);
  };

  /* ---------------- 渲染：加载 / 过期 ---------------- */
  if (phase === 'loading') {
    return (
      <div className="m-shell m-center">
        <div className="m-loading"><Mascot size={120} float /><h2>正在连接驾驶舱…</h2><p>星次元手机遥控器正在校验令牌</p></div>
      </div>
    );
  }
  if (phase === 'invalid') {
    return (
      <div className="m-shell m-center">
        <div className="m-invalid">
          <span className="m-invalid-ico"><QrCode size={40} /></span>
          <h2>遥控连接已失效</h2>
          <p>{invalidMsg}</p>
          <div className="m-invalid-tip"><AlertTriangle size={15} /> 请在电脑端点击「手机遥控」重新生成二维码，再用手机扫码打开。</div>
          <button className="btn btn-white" onClick={() => { setPhase('loading'); (async () => { try { const p = await get(`/pair/${token}`); setPair(p); await loadState(); } catch (e: any) { markInvalid(e.message); } })(); }}><RefreshCw size={15} /> 重试连接</button>
        </div>
      </div>
    );
  }

  const kpi = state?.kpi || {};
  const products = (state?.products || []).filter((p: any) => !prodSearch.trim() || p.name.toLowerCase().includes(prodSearch.trim().toLowerCase()) || (p.sku || '').toLowerCase().includes(prodSearch.trim().toLowerCase()));
  const tasks = state?.tasks || [];
  const convs = state?.conversations || [];
  const videos = state?.videos || [];
  const store = state?.store || {};
  const camp = state?.activeCampaign;

  return (
    <div className="m-shell">
      <header className="m-top">
        <div className="m-brand">
          <span className="m-logo"><Mascot size={40} /></span>
          <div><strong>{store.name || '星次元杂货铺'}</strong><small>手机遥控器 · {pair?.deviceName || '手机端'}</small></div>
        </div>
        <div className="m-top-right">
          <span className={cls('m-link', (wsOk || state) && 'ok')}>{wsOk ? <Wifi size={13} /> : <CircleDot size={13} />}{wsOk ? '实时' : '同步'}</span>
          <button className="m-refresh" onClick={() => loadState()} disabled={refreshing} aria-label="刷新"><RefreshCw size={16} className={refreshing ? 'spin' : ''} /></button>
        </div>
      </header>

      <div className="m-flashes">
        {flashes.map((f) => (
          <div key={f.id} className={cls('m-flash', `tone-${f.tone}`)}>
            {f.tone === 'ok' ? <CheckCircle2 size={15} /> : f.tone === 'err' ? <AlertTriangle size={15} /> : <Lightbulb size={15} />}
            <span>{f.text}</span>
          </div>
        ))}
      </div>

      <main className="m-main">
        {/* ============ 遥控首页 ============ */}
        {tab === 'home' && (
          <>
            <div className="m-kpi-grid">
              <div className="m-kpi"><small>今日 GMV</small><strong>{money(kpi.todayGmv, true)}</strong><em className={cls(kpi.todayGrowth >= 0 ? 'up' : 'down')}>{kpi.todayGrowth >= 0 ? '▲' : '▼'} {Math.abs(Number(kpi.todayGrowth) || 0).toFixed(1)}%</em></div>
              <div className="m-kpi"><small>今日订单</small><strong>{num(kpi.todayOrders)}</strong><em>客单价 {money(kpi.todayAov)}</em></div>
              <div className="m-kpi"><small>待办任务</small><strong>{kpi.pendingTasks ?? 0}</strong><em>完成率 {kpi.taskCompletion ?? 0}%</em></div>
              <div className="m-kpi"><small>AI 接待率</small><strong>{kpi.autoRate ?? 0}%</strong><em>低库存 {kpi.lowStockCount ?? 0} 款</em></div>
            </div>

            <section className="m-card">
              <div className="m-card-head"><h3><LayoutDashboard size={16} /> 遥控电脑页面</h3><small>点击即切换</small></div>
              <div className="m-page-grid">
                {PAGES.map((p) => {
                  const Icon = p.icon;
                  return (
                    <button key={p.key} className={cls('m-page-btn', activePage === p.key && 'active')} onClick={() => navigateDesktop(p.key)} style={{ ['--pc' as any]: p.color }}>
                      <span className="m-page-ico"><Icon size={18} /></span>
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {camp && (
              <section className="m-card m-camp">
                <div className="m-card-head"><h3><PartyPopper size={16} /> 进行中的活动</h3><span className="m-badge">{camp.progress}%</span></div>
                <strong className="m-camp-title">{camp.title}</strong>
                <small>{camp.holiday} · {fmtDate(camp.start_date)} ~ {fmtDate(camp.end_date)} · 任务 {camp.taskDone}/{camp.taskTotal}</small>
                <div className="m-progress"><i style={{ width: `${camp.progress || 0}%` }} /></div>
                <div className="m-camp-actions">
                  <button className="m-mini-btn" onClick={() => navigateDesktop('campaigns')}>查看活动方案 <ChevronRight size={13} /></button>
                  <button className="m-mini-btn" onClick={() => navigateDesktop('tasks')}>跟进任务 <ChevronRight size={13} /></button>
                </div>
              </section>
            )}

            <section className="m-card">
              <div className="m-card-head"><h3><Sparkles size={16} /> 手机端快捷操作</h3></div>
              <div className="m-quick-actions">
                <button className="m-quick-btn" onClick={() => runAgent('分析近 30 天销售，给出 3 条建议并生成改进任务')} disabled={agentBusy}><span className="tone-violet"><Bot size={17} /></span><div><strong>AI 经营诊断</strong><small>小星分析并生成任务</small></div><ChevronRight size={15} /></button>
                <button className="m-quick-btn" onClick={() => { setTab('tasks'); setTimeout(() => document.getElementById('m-new-task')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); }}><span className="tone-pink"><Plus size={17} /></span><div><strong>快速新建任务</strong><small>直接派发给团队成员</small></div><ChevronRight size={15} /></button>
                <button className="m-quick-btn" onClick={() => { setTab('service'); }}><span className="tone-mint"><Headphones size={17} /></span><div><strong>处理客服消息</strong><small>{convs.filter((c: any) => c.unread > 0).length} 个会话有未读</small></div><ChevronRight size={15} /></button>
                <button className="m-quick-btn" onClick={async () => { const r = await cmd('refresh', {}, '已通知电脑端刷新全部数据', 'refresh'); }}><span className="tone-sky"><RefreshCw size={17} className={busy.refresh ? 'spin' : ''} /></span><div><strong>刷新电脑端数据</strong><small>同步最新看板与列表</small></div><ChevronRight size={15} /></button>
              </div>
            </section>

            <section className="m-card">
              <div className="m-card-head"><h3><PenTool size={16} /> 手机生成内容</h3><small>生成后自动入库</small></div>
              <div className="m-type-row">
                {CONTENT_TYPES.map((t) => <button key={t.v} className={cls('m-chip', contentForm.type === t.v && 'active')} onClick={() => setContentForm({ ...contentForm, type: t.v })}>{t.l}</button>)}
              </div>
              <div className="m-inline-form">
                <input value={contentForm.topic} onChange={(e) => setContentForm({ ...contentForm, topic: e.target.value })} placeholder="输入主题，如：双旦送礼不踩雷" />
                <button className="m-send" onClick={generateContent} disabled={contentBusy}>{contentBusy ? <RefreshCw size={15} className="spin" /> : <Sparkles size={15} />} 生成</button>
              </div>
              <label className="m-check"><input type="checkbox" checked={!!contentForm.schedule} onChange={(e) => setContentForm({ ...contentForm, schedule: e.target.checked })} /> 同时加入发布排期（明天 19:00）</label>
            </section>

            <section className="m-card">
              <div className="m-card-head"><h3><Clapperboard size={16} /> 视频项目渲染</h3><small>{videos.length} 个项目</small></div>
              {videos.length === 0 && <div className="m-empty">还没有视频项目，去电脑端「视频工坊」新建一个吧</div>}
              <div className="m-video-list">
                {videos.map((v: any) => (
                  <div key={v.id} className="m-video-row">
                    <span className="m-video-cover" style={{ background: v.cover ? `url(${v.cover}) center/cover` : 'linear-gradient(135deg,#f2a81d,#b85c38)' }} />
                    <div className="m-video-main"><strong>{v.title}</strong><small>{v.ratio} · {v.provider === 'local' ? '本地引擎' : v.provider === 'jimeng' ? '即梦 AI' : 'Vidu'}</small></div>
                    <button className="m-mini-btn primary" onClick={() => renderVideo(v)} disabled={renderBusy === v.id}>{renderBusy === v.id ? <RefreshCw size={13} className="spin" /> : <Play size={13} />} 渲染</button>
                  </div>
                ))}
              </div>
            </section>

            {state?.holidays?.length > 0 && (
              <section className="m-card">
                <div className="m-card-head"><h3><CalendarHeart size={16} /> 即将到来的节日</h3></div>
                <div className="m-holiday-list">
                  {state.holidays.map((h: any) => (
                    <div key={h.name} className="m-holiday-row"><span>{h.emoji}</span><strong>{h.name}</strong><small>{h.date.slice(5)} · 还有 {h.daysLeft} 天</small></div>
                  ))}
                </div>
                <button className="m-mini-btn" onClick={() => navigateDesktop('campaigns')}>去电脑端策划活动 <ChevronRight size={13} /></button>
              </section>
            )}
          </>
        )}

        {/* ============ 小星 ============ */}
        {tab === 'agent' && (
          <>
            <section className="m-card m-agent-hero">
              <Mascot size={86} float />
              <div><h3>和小星说目标</h3><p>它会自主拆解步骤，调用应用里所有功能并在电脑端实时执行。</p></div>
            </section>
            <section className="m-card">
              <div className="m-chips-wrap">
                {QUICK_PROMPTS.map((q) => <button key={q} className="m-prompt-chip" onClick={() => runAgent(q)} disabled={agentBusy}>{q}</button>)}
              </div>
              <div className="m-agent-composer">
                <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} placeholder="例如：给银河小夜灯做一条 15 秒种草视频并渲染" />
                <button className="btn btn-ai m-agent-send" onClick={() => runAgent()} disabled={agentBusy}>{agentBusy ? <><RefreshCw size={16} className="spin" /> 小星执行中…</> : <><Sparkles size={16} /> 交给小星执行</>}</button>
              </div>
            </section>
            {agentBusy && <div className="m-agent-loading"><Mascot size={72} mood="think" float /><span>小星正在理解目标、调度工具并执行…</span></div>}
            {agentRuns.map((run) => (
              <section key={run.id} className="m-card m-run-card">
                <button className="m-run-head" onClick={() => setOpenRun(openRun === run.id ? null : run.id)}>
                  <span className="m-run-ico"><Sparkles size={15} /></span>
                  <div><strong>{run.title}</strong><small>{timeAgo(run.created_at)} · {run.steps?.length || 0} 步 · {run.engine}</small></div>
                  <ChevronRight size={15} className={cls('m-run-chev', openRun === run.id && 'open')} />
                </button>
                {openRun === run.id && (
                  <div className="m-run-body">
                    <div className="m-run-prompt">“{run.prompt}”</div>
                    <div className="m-run-summary">{String(run.summary || '').split('\n').map((line: string, i: number) => <p key={i}>{line}</p>)}</div>
                    <div className="m-run-steps">
                      {(run.steps || []).map((s: any, i: number) => (
                        <div key={i} className={cls('m-run-step', s.status === 'failed' && 'failed')}>
                          {s.status === 'failed' ? <X size={13} /> : <CheckCircle2 size={13} />}
                          <span>{s.label || s.tool}</span><small>{s.title}</small>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            ))}
          </>
        )}

        {/* ============ 商品 ============ */}
        {tab === 'products' && (
          <>
            <div className="m-search"><Package size={15} /><input value={prodSearch} onChange={(e) => setProdSearch(e.target.value)} placeholder="搜索商品名称或 SKU…" /></div>
            <div className="m-list-meta">共 {products.length} 个商品 · 在售 {(state?.products || []).filter((p: any) => p.status === 'on').length} 个</div>
            {products.map((p: any) => (
              <div key={p.id} className="m-card m-prod">
                <span className="m-prod-img" style={{ background: `url(${p.image}) center/cover` }} />
                <div className="m-prod-main">
                  <strong>{p.name}</strong>
                  <small>{p.category} · {money(p.price)} · 库存 <b className={cls(p.stock < 30 && 'low')}>{p.stock}</b></small>
                  <div className="m-prod-tags"><span className={cls('m-status', p.status === 'on' ? 'on' : p.status === 'off' ? 'off' : 'draft')}>{p.status === 'on' ? '在售' : p.status === 'off' ? '已下架' : '草稿'}</span><small>累计售出 {num(p.sales)} 件</small></div>
                </div>
                {p.status !== 'draft' ? (
                  <button className={cls('m-toggle-btn', p.status === 'on' && 'is-on')} onClick={() => toggleProduct(p)} disabled={busy[`prod-${p.id}`]}>
                    {busy[`prod-${p.id}`] ? <RefreshCw size={14} className="spin" /> : p.status === 'on' ? <><ArrowDown size={14} /> 下架</> : <><ArrowUp size={14} /> 上架</>}
                  </button>
                ) : (
                  <button className="m-toggle-btn" onClick={() => toggleProduct(p)} disabled={busy[`prod-${p.id}`]}><ArrowUp size={14} /> 上架</button>
                )}
              </div>
            ))}
            {products.length === 0 && <div className="m-empty">没有找到匹配的商品</div>}
          </>
        )}

        {/* ============ 任务 ============ */}
        {tab === 'tasks' && (
          <>
            <section className="m-card" id="m-new-task">
              <div className="m-card-head"><h3><Plus size={16} /> 新建任务</h3><small>同步到电脑端任务中心</small></div>
              <input className="m-input" value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} placeholder="任务标题，如：准备双旦直播脚本" />
              <div className="m-type-row">
                {MODULES.map((m) => <button key={m} className={cls('m-chip', newTask.module === m && 'active')} onClick={() => setNewTask({ ...newTask, module: m })}>{m}</button>)}
              </div>
              <div className="m-inline-form">
                <input value={newTask.assignee} onChange={(e) => setNewTask({ ...newTask, assignee: e.target.value })} placeholder="负责人（如：小星、桃桃）" />
                <button className="m-send" onClick={createTask} disabled={taskBusy}>{taskBusy ? <RefreshCw size={15} className="spin" /> : <Plus size={15} />} 创建</button>
              </div>
            </section>
            <div className="m-list-meta">最近 {tasks.length} 项任务 · 点击状态即可流转</div>
            {tasks.map((t: any) => (
              <div key={t.id} className={cls('m-card m-task', t.status === 'done' && 'done')}>
                <div className="m-task-top">
                  <span className="m-task-mod">{t.module}</span>
                  <strong>{t.title}</strong>
                </div>
                <div className="m-task-meta">
                  <span><UserRound size={12} /> {t.assignee}</span>
                  <span><Clock size={12} /> {fmtDate(t.due_date)}</span>
                  {t.priority === 'high' && <span className="m-pri-high">高优</span>}
                </div>
                <div className="m-task-states">
                  {(['todo', 'doing', 'done'] as const).map((st) => (
                    <button key={st} className={cls('m-state-btn', t.status === st && 'active', `st-${st}`)} onClick={() => changeTask(t, st)} disabled={busy[`task-${t.id}`] || t.status === st}>{TASK_ST[st].label}</button>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}

        {/* ============ 客服 ============ */}
        {tab === 'service' && (
          <>
            <div className="m-list-meta">{convs.length} 个会话 · {convs.reduce((s: number, c: any) => s + (c.unread || 0), 0)} 条未读消息</div>
            {convs.map((c: any) => (
              <div key={c.id} className="m-card m-conv">
                <div className="m-conv-top">
                  <span className="m-conv-avatar" style={{ background: c.avatar_color || '#a8680a' }}>{String(c.customer_name).slice(0, 1)}</span>
                  <div className="m-conv-main">
                    <strong>{c.customer_name}{c.unread > 0 && <i className="m-unread">{c.unread}</i>}</strong>
                    <small><span className="m-dot" style={{ background: channelColor(c.channel) }} />{c.channel} · {c.intent || '其他咨询'} · {timeAgo(c.last_message_at)}</small>
                  </div>
                  <span className={cls('m-status', c.status === 'ai' ? 'on' : c.status === 'human' ? 'off' : 'draft')}>{c.status === 'ai' ? 'AI 接待' : c.status === 'human' ? '人工' : '已结束'}</span>
                </div>
                <p className="m-conv-last">{c.last_message || '暂无消息'}</p>
                <div className="m-conv-actions">
                  <button className="m-mini-btn primary" onClick={() => aiReply(c)} disabled={busy[`conv-ai-${c.id}`]}>{busy[`conv-ai-${c.id}`] ? <RefreshCw size={13} className="spin" /> : <Sparkles size={13} />} AI 回复</button>
                  <button className="m-mini-btn" onClick={() => { setReplyFor(replyFor === c.id ? null : c.id); setReplyText(''); }}><Send size={13} /> 手动回复</button>
                  <button className="m-mini-btn" onClick={() => navigateDesktop('service')}>去电脑端 <ChevronRight size={13} /></button>
                </div>
                {replyFor === c.id && (
                  <div className="m-inline-form m-reply-form">
                    <input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="输入回复内容…" onKeyDown={(e) => { if (e.key === 'Enter') sendReply(c); }} />
                    <button className="m-send" onClick={() => sendReply(c)} disabled={busy[`conv-send-${c.id}`]}><Send size={14} /> 发送</button>
                  </div>
                )}
              </div>
            ))}
            {convs.length === 0 && <div className="m-empty">暂无客服会话</div>}
          </>
        )}
      </main>

      <nav className="m-tabbar">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.key} className={cls('m-tab', tab === t.key && 'active')} onClick={() => setTab(t.key)}>
              <Icon size={19} /><span>{t.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
