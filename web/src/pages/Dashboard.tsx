import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import {
  Coins, ShoppingBag, MousePointerClick, ListChecks, PenTool, Sparkles, ArrowUpRight, ArrowDownRight, RefreshCw,
  CalendarHeart, Clock, ChevronRight, CheckCircle2, Circle, AlertTriangle, Lightbulb, TrendingUp, PartyPopper,
  Clapperboard, ChartNoAxesCombined, MessagesSquare, Bot, ImagePlus, Upload, Radio, Zap, Target, Wallet, Flame,
} from 'lucide-react';
import { get, post, patch } from '../api';
import { useApp } from '../ctx';
import { Badge, ProgressRing, Spinner, EmptyState } from '../components/ui';
import Mascot from '../components/Mascot';
import { money, num, signed, fmtDate, fmtDateTime, fmtShortDate, timeAgo, PRIORITY, CONTENT_STATUS, CHANNEL_COLORS, cls, PAGE_PATHS } from '../lib';

const INSIGHT_STYLE: Record<string, any> = {
  opportunity: { icon: TrendingUp, tone: 'mint', label: '增长机会' },
  warning: { icon: AlertTriangle, tone: 'amber', label: '风险预警' },
  info: { icon: Lightbulb, tone: 'violet', label: '运营建议' },
};
const TEAM_ICON: Record<string, any> = { hub: Sparkles, copy: PenTool, video: Clapperboard, data: ChartNoAxesCombined, cs: MessagesSquare };

function TrendTip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="chart-tip">
      <strong>{p.date}</strong>
      <div><i style={{ background: '#d98e0c' }} />GMV <b>{money(p.gmv)}</b></div>
      <div><i style={{ background: '#b85c38' }} />订单 <b>{p.orders} 笔</b></div>
    </div>
  );
}

export default function Dashboard() {
  const { refreshKey, bumpRefresh, toast, openAgent } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [trendDays, setTrendDays] = useState(14);
  const [insights, setInsights] = useState<any[]>([]);
  const [insightEngine, setInsightEngine] = useState('');
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [taskBusy, setTaskBusy] = useState<any>(null);

  const load = async () => {
    try {
      const d = await get('/dashboard');
      setData(d);
    } catch (e: any) {
      toast(e.message || '加载失败', 'error');
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [refreshKey]);

  const loadInsights = async (silent = false) => {
    setInsightsLoading(true);
    try {
      const d = await post('/analytics/insights', { days: 30 });
      setInsights(d.insights || []);
      setInsightEngine(d.engine || '');
      if (!silent) toast('小星已更新经营洞察', 'success');
    } catch (e: any) {
      if (!silent) toast(e.message || '洞察生成失败', 'error');
    } finally { setInsightsLoading(false); }
  };
  useEffect(() => { loadInsights(true); }, []);

  const trend = useMemo(() => (data?.salesTrend || []).slice(-trendDays), [data, trendDays]);
  const spark = useMemo(() => (data?.salesTrend || []).slice(-7).map((d: any) => d.gmv), [data]);
  const maxSpark = Math.max(...spark, 1);
  const topGmv = Math.max(...(data?.topProducts || []).map((p: any) => p.gmv), 1);

  const toggleTask = async (t: any) => {
    setTaskBusy(t.id);
    try {
      await patch(`/tasks/${t.id}/status`, { status: t.status === 'done' ? 'todo' : 'done' });
      toast(t.status === 'done' ? '任务已恢复为待办' : '任务已完成，真棒！', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '操作失败', 'error'); } finally { setTaskBusy(null); }
  };

  if (loading && !data) {
    return <div className="page-loading"><Mascot size={96} float /><Spinner size={22} label="驾驶舱数据加载中…" /></div>;
  }
  if (!data) return <EmptyState title="数据加载失败" desc="请检查后端服务是否正常运行" action={<button className="btn btn-primary" onClick={load}>重新加载</button>} />;

  const kpi = data.kpi;
  const camp = data.activeCampaign;
  const daysLeft = camp ? Math.max(0, Math.ceil((new Date(`${camp.end_date}T23:59:59`).getTime() - Date.now()) / 86400000)) : 0;
  const tickerItems = (data.notifications || []).map((n: any) => `【${n.title}】${n.body}`).concat((data.auditLogs || []).map((l: any) => `【${l.action}】${l.target}${l.detail ? ' · ' + l.detail : ''}`));
  const tickerText = tickerItems.length ? tickerItems : ['星次元驾驶舱已就绪，等待你的下一个目标。'];

  const kpis = [
    { label: '今日 GMV', value: money(kpi.todayGmv), delta: kpi.todayGrowth, icon: Coins, tone: 'violet', sub: '较昨日', spark: true },
    { label: '今日订单', value: num(kpi.todayOrders), delta: kpi.todayOrdersGrowth, icon: ShoppingBag, tone: 'pink', sub: '较昨日', suffix: ' 笔' },
    { label: '支付转化率', value: `${kpi.conversion}%`, delta: null, icon: MousePointerClick, tone: 'sky', sub: `近 30 天客单价 ${money(kpi.todayAov || 0)}` },
    { label: '待办任务', value: num(kpi.pendingTasks), delta: null, icon: ListChecks, tone: 'amber', sub: `整体完成率 ${kpi.taskCompletion}%`, to: '/tasks' },
    { label: '本周内容产出', value: num(kpi.contentWeek), delta: null, icon: PenTool, tone: 'mint', sub: `素材 ${data.counts.assets} · 商品 ${data.counts.products}`, to: '/content' },
  ];

  return (
    <div className="dashboard">
      {/* Hero */}
      <section className="hero">
        <div className="hero-deco hero-deco-1" /><div className="hero-deco hero-deco-2" /><div className="hero-deco hero-deco-3" />
        <div className="hero-stars" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
        <div className="hero-left">
          <div className="hero-eyebrow"><span className="live-dot" /> STARMOE COCKPIT · AI 自动驾驶中</div>
          <h1>{data.greeting}，林小星 <span className="wave">👋</span></h1>
          <p className="hero-desc">
            今天是 {data.dateLabel}。小星已为你守候：<b>{kpi.pendingTasks}</b> 项任务待处理，<b>{kpi.lowStockCount}</b> 款商品库存告急，
            {camp ? <>「<b>{camp.title}</b>」正在火热进行中。</> : '暂无进行中的活动。'}
          </p>
          <div className="hero-actions">
            <button className="btn btn-white" onClick={() => openAgent('帮我做今日自动排期，并总结今天的经营概况')}><Sparkles size={16} /> 让小星安排今天</button>
            <button className="btn btn-hero-ghost" onClick={() => openAgent('分析近 30 天销售并生成经营诊断，给出 3 条可执行建议')}><ChartNoAxesCombined size={16} /> 生成经营简报</button>
            <button className="btn btn-hero-ghost" onClick={() => navigate('/campaigns')}><CalendarHeart size={16} /> 策划节日活动</button>
          </div>
        </div>
        <div className="hero-right">
          <div className="hero-orbit orbit-1" /><div className="hero-orbit orbit-2" />
          <div className="hero-mascot"><Mascot size={232} float /></div>
          <div className="hero-float-chip chip-a"><span className="chip-ico pink"><PartyPopper size={15} /></span><div><small>进行中活动</small><strong>{camp ? camp.holiday : '待策划'}</strong></div></div>
          <div className="hero-float-chip chip-b"><span className="chip-ico mint"><Bot size={15} /></span><div><small>AI 自动接待率</small><strong>{kpi.autoRate}%</strong></div></div>
          <div className="hero-float-chip chip-c"><span className="chip-ico amber"><Zap size={15} /></span><div><small>30 天 GMV 环比</small><strong>{signed(kpi.gmvGrowth)}</strong></div></div>
        </div>
      </section>

      {/* Live ticker */}
      <div className="ticker">
        <span className="ticker-label"><Radio size={13} /> LIVE</span>
        <div className="ticker-track"><div className="ticker-move">{[...tickerText, ...tickerText].map((t, i) => <span key={i}>{t}</span>)}</div></div>
      </div>

      {/* KPI */}
      <section className="kpi-grid">
        {kpis.map((k: any) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className={cls('card hoverable kpi-card', `kpi-${k.tone}`, k.to && 'clickable')} onClick={() => k.to && navigate(k.to)}>
              <div className="kpi-top">
                <span className="kpi-icon"><Icon size={20} /></span>
                {k.delta !== null && k.delta !== undefined ? (
                  <span className={cls('delta', k.delta >= 0 ? 'up' : 'down')}>{k.delta >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{Math.abs(k.delta)}% <small>{k.sub}</small></span>
                ) : <span className="kpi-sub-top">{k.sub}</span>}
              </div>
              <div className="kpi-label">{k.label}</div>
              <div className="kpi-value">{k.value}{k.suffix && <small>{k.suffix}</small>}</div>
              {k.spark ? (
                <div className="kpi-spark" title="近 7 天 GMV 走势">
                  {spark.map((v: number, i: number) => <i key={i} style={{ height: `${Math.max(14, (v / maxSpark) * 100)}%` }} />)}
                </div>
              ) : k.delta === null && k.sub && !k.to ? <div className="kpi-foot-note">{k.sub}</div> : null}
            </div>
          );
        })}
      </section>

      {/* Row 1 */}
      <section className="dash-grid">
        <div className="card span-8 pad">
          <div className="card-head">
            <div><h3>销售趋势</h3><p>近 {trendDays} 天 GMV 与订单走势，实时追踪增长节奏</p></div>
            <div className="segmented seg-sm">
              {[7, 14].map((d) => <button key={d} className={cls('seg-item', trendDays === d && 'active')} onClick={() => setTrendDays(d)}>近 {d} 天</button>)}
            </div>
          </div>
          <div className="chart-box" style={{ height: 286 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 12, right: 8, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="gmvFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f2a81d" stopOpacity={0.34} />
                    <stop offset="100%" stopColor="#f2a81d" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 6" vertical={false} stroke="#efeae0" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#7a8290' }} dy={8} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#7a8290' }} tickFormatter={(v: any) => (v >= 10000 ? `${(v / 10000).toFixed(1)}w` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)} />
                <Tooltip content={<TrendTip />} cursor={{ stroke: '#e8c98a', strokeDasharray: '4 4' }} />
                <Area type="monotone" dataKey="gmv" name="GMV" stroke="#d98e0c" strokeWidth={3} fill="url(#gmvFill)" activeDot={{ r: 6, fill: '#d98e0c', stroke: '#fff', strokeWidth: 3 }} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card span-4 pad insights-card">
          <div className="card-head">
            <div><h3>AI 经营洞察</h3><p>{insightEngine === 'llm' ? '大模型深度诊断' : '小星实时诊断'} · 近 30 天</p></div>
            <button className="icon-btn soft" onClick={() => loadInsights(false)} disabled={insightsLoading} title="重新生成洞察"><RefreshCw size={16} className={insightsLoading ? 'spin' : ''} /></button>
          </div>
          <div className="insights-list">
            {insightsLoading && insights.length === 0 && [0, 1, 2].map((i) => <div key={i} className="insight-skeleton"><i /><div><span /><span /></div></div>)}
            {!insightsLoading && insights.length === 0 && <EmptyState icon={<Lightbulb size={24} />} title="暂无洞察" desc="点击右上角刷新，让小星分析最新经营数据" />}
            {insights.slice(0, 3).map((ins: any, i: number) => {
              const st = INSIGHT_STYLE[ins.level] || INSIGHT_STYLE.info;
              const Icon = st.icon;
              return (
                <div key={i} className={cls('insight-item', `tone-${st.tone}`)}>
                  <span className="insight-ico"><Icon size={16} /></span>
                  <div className="insight-main">
                    <div className="insight-title"><strong>{ins.title}</strong><Badge tone={st.tone}>{st.label}</Badge></div>
                    <p>{ins.detail}</p>
                    <div className="insight-action"><Sparkles size={12} /> {ins.action}</div>
                  </div>
                </div>
              );
            })}
          </div>
          <button className="card-link" onClick={() => navigate('/analytics')}>查看完整经营分析 <ChevronRight size={14} /></button>
        </div>
      </section>

      {/* Row 2 */}
      <section className="dash-grid">
        <div className="span-4 campaign-card">
          <div className="campaign-card-inner">
            <div className="camp-deco" /><div className="camp-stars"><i /><i /><i /></div>
            <div className="camp-top">
              <span className="camp-tag"><PartyPopper size={14} /> 活动作战室</span>
              {camp && <Badge tone="mint" dot>{camp.status === 'active' ? '进行中' : '筹备中'}</Badge>}
            </div>
            {camp ? (
              <>
                <h3>{camp.title}</h3>
                <p className="camp-meta"><Clock size={13} /> {fmtDate(camp.start_date)} ~ {fmtDate(camp.end_date)} · 距结束 {daysLeft} 天</p>
                <p className="camp-goal"><Target size={13} /> {camp.goal}</p>
                <div className="camp-progress-row">
                  <div className="camp-progress-info"><span>任务进度</span><b>{camp.taskDone}/{camp.taskTotal}</b></div>
                  <div className="progress-bar light"><i style={{ width: `${camp.progress}%` }} /></div>
                </div>
                <div className="camp-stats">
                  <div><small>活动预算</small><strong>{money(camp.budget, true)}</strong></div>
                  <div><small>完成度</small><strong>{camp.progress}%</strong></div>
                  <div><small>剩余天数</small><strong>{daysLeft} 天</strong></div>
                </div>
                <div className="camp-actions">
                  <button className="btn btn-white btn-sm" onClick={() => navigate('/campaigns')}>进入作战室 <ArrowUpRight size={14} /></button>
                  <button className="btn btn-hero-ghost btn-sm" onClick={() => openAgent(`为「${camp.title}」生成 3 条小红书预热文案并排期`)}><Sparkles size={14} /> 生成配套文案</button>
                </div>
              </>
            ) : <EmptyState title="暂无进行中的活动" desc="让小星帮你策划一场节日活动吧" action={<button className="btn btn-white btn-sm" onClick={() => navigate('/campaigns')}>去策划</button>} />}
          </div>
        </div>

        <div className="card span-4 pad">
          <div className="card-head">
            <div><h3>重点任务</h3><p>今日优先推进，点击圆圈即可完成</p></div>
            <button className="link-btn" onClick={() => navigate('/tasks')}>全部任务 <ChevronRight size={13} /></button>
          </div>
          <div className="dash-task-list">
            {(data.todayTasks?.length ? data.todayTasks : data.tasks || []).slice(0, 5).map((t: any) => {
              const done = t.status === 'done';
              const overdue = !done && t.due_date < new Date().toISOString().slice(0, 10);
              return (
                <div key={t.id} className={cls('dash-task', done && 'done')}>
                  <button className="task-check" onClick={() => toggleTask(t)} disabled={taskBusy === t.id} aria-label="切换任务状态">
                    {done ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                  </button>
                  <div className="dash-task-main" onClick={() => navigate('/tasks')}>
                    <div className="dash-task-title">{t.title}</div>
                    <div className="dash-task-meta">
                      <Badge tone={PRIORITY[t.priority]?.tone || 'neutral'}>{PRIORITY[t.priority]?.label || t.priority}</Badge>
                      <span className={cls('due', overdue && 'overdue')}><Clock size={11} /> {overdue ? '已逾期 ' : ''}{fmtShortDate(t.due_date)}</span>
                      <span className="assignee"><i style={{ background: t.assignee === '小星' ? '#a8680a' : '#b85c38' }} />{t.assignee}</span>
                    </div>
                  </div>
                </div>
              );
            })}
            {(!data.todayTasks?.length && !data.tasks?.length) && <EmptyState icon={<CheckCircle2 size={26} />} title="任务全部完成啦" desc="小星可以帮你自动排期新的任务" />}
          </div>
        </div>

        <div className="card span-4 pad">
          <div className="card-head">
            <div><h3>AI 团队</h3><p>5 位智能体协同作战，7×24 小时在线</p></div>
            <span className="online-pill"><i /> 全部在线</span>
          </div>
          <div className="ai-team-list">
            {data.aiTeam.map((m: any) => {
              const Icon = TEAM_ICON[m.key] || Bot;
              return (
                <div key={m.key} className="ai-team-item">
                  <span className="ai-team-avatar" style={{ background: `linear-gradient(135deg, ${m.color}, ${m.color}bb)` }}><Icon size={18} /></span>
                  <div className="ai-team-main">
                    <div className="ai-team-name"><strong>{m.name}</strong><span>{m.role}</span><Badge tone={m.status === 'online' ? 'mint' : 'violet'} dot>{m.status === 'online' ? '待命' : '工作中'}</Badge></div>
                    <p>{m.task}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Row 3 */}
      <section className="dash-grid">
        <div className="card span-4 pad">
          <div className="card-head"><div><h3>渠道表现</h3><p>近 30 天 GMV 渠道占比</p></div><Badge tone="violet">30 天</Badge></div>
          <div className="donut-wrap">
            <div className="donut-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.channels} dataKey="gmv" nameKey="name" innerRadius={58} outerRadius={84} paddingAngle={3} stroke="none">
                    {data.channels.map((c: any) => <Cell key={c.name} fill={c.color} />)}
                  </Pie>
                  <Tooltip formatter={(v: any, n: any) => [money(v), n]} contentStyle={{ borderRadius: 14, border: '1px solid #ebe5d8', boxShadow: '0 12px 30px rgba(60, 42, 12, .14)', fontSize: 13 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center"><small>TOP 渠道</small><strong>{data.channels[0]?.name || '—'}</strong><span>{data.channels[0]?.pct || 0}%</span></div>
            </div>
            <div className="donut-legend">
              {data.channels.map((c: any) => (
                <div key={c.name} className="legend-row">
                  <span className="legend-dot" style={{ background: c.color }} />
                  <span className="legend-name">{c.name}</span>
                  <div className="legend-bar"><i style={{ width: `${c.pct}%`, background: c.color }} /></div>
                  <b>{c.pct}%</b>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card span-4 pad">
          <div className="card-head"><div><h3>热销商品</h3><p>近 30 天销售额 TOP 4</p></div><button className="link-btn" onClick={() => navigate('/products')}>商品中心 <ChevronRight size={13} /></button></div>
          <div className="top-prod-list">
            {(data.topProducts || []).map((p: any, i: number) => (
              <div key={p.id || i} className="top-prod-item" onClick={() => navigate('/products')}>
                <span className={cls('rank', i === 0 && 'top')}>{i + 1}</span>
                <img src={p.image} alt={p.name} />
                <div className="top-prod-main">
                  <strong>{p.name}</strong>
                  <div className="top-prod-bar"><i style={{ width: `${Math.max(12, (p.gmv / topGmv) * 100)}%` }} /></div>
                  <small>售出 {p.qty} 件 · {p.category}</small>
                </div>
                <b className="top-prod-gmv">{money(p.gmv, true)}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="card span-4 pad">
          <div className="card-head"><div><h3>内容排期</h3><p>待发布与草稿内容</p></div><button className="link-btn" onClick={() => navigate('/content')}>内容中心 <ChevronRight size={13} /></button></div>
          <div className="dash-content-list">
            {(data.recentContents || []).map((c: any) => (
              <div key={c.id} className="dash-content-item" onClick={() => navigate('/content')}>
                <span className="content-cover" style={{ background: c.cover ? `url(${c.cover}) center/cover` : 'linear-gradient(135deg,#f2a81d,#b85c38)' }} />
                <div className="dash-content-main">
                  <strong>{c.title}</strong>
                  <div><span className="channel-dot" style={{ background: CHANNEL_COLORS[c.channel] || '#b8790a' }} />{c.channel} · {c.scheduled_at ? fmtDateTime(c.scheduled_at) : '未排期'}</div>
                </div>
                <Badge tone={CONTENT_STATUS[c.status]?.tone || 'neutral'}>{CONTENT_STATUS[c.status]?.label || c.status}</Badge>
              </div>
            ))}
            {!data.recentContents?.length && <EmptyState icon={<PenTool size={24} />} title="暂无待排期内容" />}
          </div>
        </div>
      </section>

      {/* Row 4 */}
      <section className="card pad assets-strip">
        <div className="card-head">
          <div><h3>最新素材</h3><p>图片、视频、音频、PDF 与文档统一入库，随时用于内容创作与视频剪辑</p></div>
          <div className="head-actions">
            <button className="btn btn-soft btn-sm" onClick={() => navigate('/assets')}><Upload size={14} /> 上传素材</button>
            <button className="link-btn" onClick={() => navigate('/assets')}>素材中心 <ChevronRight size={13} /></button>
          </div>
        </div>
        <div className="asset-mini-grid">
          {(data.assets || []).map((a: any) => (
            <button key={a.id} className="asset-mini" onClick={() => navigate('/assets')}>
              <img src={a.thumb_url || a.url} alt={a.name} />
              <span className="asset-mini-overlay"><ImagePlus size={18} /></span>
              <span className="asset-mini-name">{a.name}</span>
            </button>
          ))}
          <button className="asset-mini asset-mini-add" onClick={() => navigate('/assets')}>
            <span><Upload size={22} /><b>上传新素材</b><small>图片 / 视频 / 音频 / PDF</small></span>
          </button>
        </div>
      </section>
    </div>
  );
}
