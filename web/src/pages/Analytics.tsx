import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChartNoAxesCombined, RefreshCw, Download, Upload, Sparkles, TrendingUp, TrendingDown, ShoppingCart, Wallet,
  Percent, Headphones, PackageX, ArrowRight, ListChecks, Plus, FileSpreadsheet, MessagesSquare, Target, Lightbulb,
  AlertTriangle, CheckCircle2, Smile, Meh, Frown, Database, Clock,
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, BarChart, Bar,
} from 'recharts';
import { get, post, uploadSingle } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, EmptyState, Modal, Spinner, Segmented, MarkdownLite } from '../components/ui';
import { money, num, signed, fmtDateTime, timeAgo, channelColor, SENTIMENT, cls, todayStr } from '../lib';

const LEVEL_META: Record<string, { label: string; tone: string; icon: any }> = {
  opportunity: { label: '增长机会', tone: 'mint', icon: TrendingUp },
  warning: { label: '风险预警', tone: 'rose', icon: AlertTriangle },
  info: { label: '运营建议', tone: 'sky', icon: Lightbulb },
};

function TrendTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="chart-tip">
      <strong>{d.date}</strong>
      <span>GMV <b>{money(d.gmv)}</b></span>
      <span>订单 <b>{num(d.orders)} 单</b></span>
    </div>
  );
}

export default function Analytics() {
  const { refreshKey, bumpRefresh, toast } = useApp();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [insights, setInsights] = useState<any[] | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsEngine, setInsightsEngine] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    try {
      const d = await get(`/analytics?days=${days}`);
      setData(d);
    } catch (e: any) { toast(e.message || '加载失败', 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [days, refreshKey]);

  const genInsights = async () => {
    setInsightsLoading(true);
    try {
      const r = await post('/analytics/insights', { days });
      setInsights(r.insights || []);
      setInsightsEngine(r.engine || 'local');
      toast(r.engine === 'llm' ? '大模型经营洞察已生成' : '数据狐已生成经营洞察', 'success');
    } catch (e: any) { toast(e.message || '生成洞察失败', 'error'); }
    finally { setInsightsLoading(false); }
  };

  const createTaskFromInsight = async (ins: any) => {
    try {
      await post('/tasks', {
        title: ins.taskTitle || ins.title, description: `${ins.detail}\n建议动作：${ins.action}`, module: ins.module || '运营', priority: ins.priority || 'medium', assignee: '小星', due_date: todayStr(),
      });
      toast('已从洞察创建任务，可在任务中心跟进', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '创建任务失败', 'error'); }
  };

  const doImport = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { toast('请选择 CSV 文件', 'warning'); return; }
    setImporting(true);
    setImportResult(null);
    try {
      const r = await uploadSingle('/analytics/import', file);
      setImportResult(r);
      toast(`导入完成：成功 ${r.imported} 条，跳过 ${r.skipped} 条`, r.imported > 0 ? 'success' : 'warning');
      if (r.imported > 0) { bumpRefresh(); load(); }
    } catch (e: any) { toast(e.message || '导入失败', 'error'); }
    finally { setImporting(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const downloadTemplate = () => {
    const csv = '\uFEFF日期,商品,金额,数量,渠道,品类,客户,状态\n' + `${todayStr()},银河小夜灯,129,2,抖音,家居氛围,示例客户,已完成\n${todayStr()},星星猫抱枕,79,1,小红书,毛绒玩偶,示例客户,已支付\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = '星次元销售数据导入模板.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const kpi = data?.kpi || {};
  const series = data?.series || [];
  const channels = data?.channels || [];
  const categories = data?.categories || [];
  const topProducts = data?.topProducts || [];
  const funnel = data?.funnel || [];
  const intents = data?.intents || [];
  const sentiment = data?.sentiment || { positive: 0, neutral: 0, negative: 0 };
  const questions = data?.customerQuestions || [];
  const kbTop = data?.kbTop || [];
  const lowStock = data?.lowStock || [];
  const sentimentTotal = (sentiment.positive || 0) + (sentiment.neutral || 0) + (sentiment.negative || 0) || 1;
  const maxFunnel = Math.max(...funnel.map((f: any) => f.value), 1);
  const maxIntent = Math.max(...intents.map((i: any) => i.count), 1);

  return (
    <div className="analytics-page">
      <PageHeader
        title="数据分析"
        subtitle="销售趋势、渠道结构、转化漏斗与客户之声一屏掌握；支持导出经营报告与导入外部销售数据。"
        icon={<ChartNoAxesCombined size={24} />}
        actions={
          <>
            <Segmented size="sm" value={days} onChange={setDays} options={[{ value: 7, label: '近 7 天' }, { value: 30, label: '近 30 天' }, { value: 90, label: '近 90 天' }]} />
            <button className="btn btn-soft" onClick={() => { setImportOpen(true); setImportResult(null); }}><Upload size={15} /> 导入 CSV</button>
            <a className="btn btn-soft" href={`/api/analytics/export?days=${days}`} download><Download size={15} /> 导出报告</a>
            <button className="btn btn-primary" onClick={load} disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''} /> 刷新数据</button>
          </>
        }
        badge={data?.range ? <Badge tone="violet" dot>{data.range.start} ~ {data.range.end}</Badge> : null}
      />

      {loading && !data ? <div className="page-loading"><Spinner size={22} label="正在计算经营数据…" /></div> : (
        <>
          <div className="an-kpi-grid">
            <div className="kpi-card tone-violet">
              <div className="kpi-top"><span className="kpi-icon"><Wallet size={18} /></span><span className={cls('kpi-delta', kpi.gmvGrowth >= 0 ? 'up' : 'down')}>{kpi.gmvGrowth >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}{signed(kpi.gmvGrowth)}</span></div>
              <div className="kpi-label">区间 GMV</div>
              <div className="kpi-value">{money(kpi.gmv, true)}</div>
              <div className="kpi-foot-note">今日 {money(kpi.todayGmv, true)} · {signed(kpi.todayGrowth)}</div>
            </div>
            <div className="kpi-card tone-sky">
              <div className="kpi-top"><span className="kpi-icon"><ShoppingCart size={18} /></span><span className={cls('kpi-delta', kpi.ordersGrowth >= 0 ? 'up' : 'down')}>{kpi.ordersGrowth >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}{signed(kpi.ordersGrowth)}</span></div>
              <div className="kpi-label">支付订单数</div>
              <div className="kpi-value">{num(kpi.orders)}</div>
              <div className="kpi-foot-note">今日 {num(kpi.todayOrders)} 单 · 售出 {num(kpi.qty)} 件</div>
            </div>
            <div className="kpi-card tone-pink">
              <div className="kpi-top"><span className="kpi-icon"><Target size={18} /></span><span className="kpi-delta neutral">客单价</span></div>
              <div className="kpi-label">平均客单价</div>
              <div className="kpi-value">{money(kpi.aov)}</div>
              <div className="kpi-foot-note">今日客单价 {money(kpi.todayAov)}</div>
            </div>
            <div className="kpi-card tone-mint">
              <div className="kpi-top"><span className="kpi-icon"><Percent size={18} /></span><span className="kpi-delta neutral">访客 {num(kpi.visitors)}</span></div>
              <div className="kpi-label">支付转化率</div>
              <div className="kpi-value">{kpi.conversion}%</div>
              <div className="kpi-foot-note">退款率 {kpi.refundRate}%</div>
            </div>
            <div className="kpi-card tone-amber">
              <div className="kpi-top"><span className="kpi-icon"><Headphones size={18} /></span><span className="kpi-delta neutral">{kpi.aiHandled}/{kpi.totalConversations} 会话</span></div>
              <div className="kpi-label">AI 自动接待率</div>
              <div className="kpi-value">{kpi.autoRate}%</div>
              <div className="kpi-foot-note">知识库命中 {num(kpi.kbTotalHits)} 次</div>
            </div>
            <div className="kpi-card tone-rose">
              <div className="kpi-top"><span className="kpi-icon"><PackageX size={18} /></span><span className="kpi-delta neutral">任务完成 {kpi.taskCompletion}%</span></div>
              <div className="kpi-label">低库存预警</div>
              <div className="kpi-value">{kpi.lowStockCount} 款</div>
              <div className="kpi-foot-note">待办任务 {kpi.pendingTasks} 项 · 本周内容 {kpi.contentWeek} 条</div>
            </div>
          </div>

          <div className="dash-grid an-grid">
            <div className="card pad span-8">
              <div className="side-card-head">
                <h4><TrendingUp size={16} /> 销售趋势</h4>
                <span className="muted-sm">GMV 与订单量 · 近 {days} 天</span>
              </div>
              <div className="chart-box an-trend-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series} margin={{ top: 12, right: 10, left: -8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="anGmv" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f2a81d" stopOpacity={0.34} />
                        <stop offset="100%" stopColor="#f2a81d" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 6" stroke="#efeae0" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#7a8290' }} dy={8} interval={days > 30 ? 9 : days > 7 ? 3 : 0} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#7a8290' }} tickFormatter={(v: any) => (v >= 10000 ? `${(v / 10000).toFixed(1)}万` : v)} width={48} />
                    <Tooltip content={<TrendTip />} cursor={{ stroke: '#e8c98a', strokeDasharray: '4 4' }} />
                    <Area type="monotone" dataKey="gmv" stroke="#d98e0c" strokeWidth={2.6} fill="url(#anGmv)" activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card pad span-4">
              <div className="side-card-head">
                <h4><ChartNoAxesCombined size={16} /> 渠道占比</h4>
                <Badge tone="violet">TOP {data?.topChannel?.name}</Badge>
              </div>
              <div className="donut-wrap">
                <div className="donut-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={channels} dataKey="gmv" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={3} stroke="none">
                        {channels.map((c: any) => <Cell key={c.name} fill={c.color || channelColor(c.name)} />)}
                      </Pie>
                      <Tooltip formatter={(v: any, n: any) => [money(v), n]} contentStyle={{ borderRadius: 14, border: '1px solid #ebe5d8', boxShadow: '0 12px 30px rgba(60, 42, 12, .14)', fontSize: 13 }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="donut-center"><strong>{money(kpi.gmv, true)}</strong><small>总 GMV</small></div>
                </div>
                <div className="donut-legend">
                  {channels.map((c: any) => (
                    <div key={c.name} className="legend-row">
                      <span className="legend-dot" style={{ background: c.color || channelColor(c.name) }} />
                      <span className="legend-name">{c.name}</span>
                      <span className="legend-val">{money(c.gmv, true)}</span>
                      <b>{c.pct}%</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="card pad span-4">
              <div className="side-card-head"><h4><Target size={16} /> 转化漏斗</h4><span className="muted-sm">曝光 → 支付</span></div>
              <div className="funnel-list">
                {funnel.map((f: any, i: number) => (
                  <div key={f.name} className="funnel-row">
                    <div className="funnel-head"><span><i>{i + 1}</i>{f.name}</span><strong>{num(f.value)}</strong></div>
                    <div className="funnel-bar"><i style={{ width: `${Math.max(8, (f.value / maxFunnel) * 100)}%` }} /></div>
                    <small>占曝光 {f.rate}</small>
                  </div>
                ))}
              </div>
            </div>

            <div className="card pad span-4">
              <div className="side-card-head"><h4><FileSpreadsheet size={16} /> 品类销售</h4><span className="muted-sm">按 GMV 排序</span></div>
              <div className="chart-box an-cat-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categories} layout="vertical" margin={{ top: 4, right: 18, left: 6, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="4 6" stroke="#efeae0" horizontal={false} />
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#4a505c' }} width={74} />
                    <Tooltip formatter={(v: any) => [money(v), 'GMV']} contentStyle={{ borderRadius: 14, border: '1px solid #ebe5d8', boxShadow: '0 12px 30px rgba(60, 42, 12, .14)', fontSize: 13 }} cursor={{ fill: 'rgba(242, 168, 29, .06)' }} />
                    <Bar dataKey="gmv" radius={[0, 8, 8, 0]} barSize={14}>
                      {categories.map((c: any, i: number) => <Cell key={c.name} fill={['#f2a81d', '#b85c38', '#0e8fa8', '#d98e0c', '#18a87c', '#d97706', '#ffc24a', '#c62f45'][i % 8]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card pad span-4">
              <div className="side-card-head"><h4><TrendingUp size={16} /> 热销商品 TOP {topProducts.length}</h4><span className="muted-sm">销量与 GMV</span></div>
              <div className="top-prod-list">
                {topProducts.map((p: any, i: number) => (
                  <div key={p.id || p.name} className="top-prod-item">
                    <span className="top-prod-rank">{i + 1}</span>
                    <span className="top-prod-img" style={{ background: `url(${p.image || '/uploads/seed/plush.png'}) center/cover` }} />
                    <div className="top-prod-main">
                      <strong>{p.name}</strong>
                      <div className="top-prod-bar"><i style={{ width: `${Math.max(8, (p.gmv / (topProducts[0]?.gmv || 1)) * 100)}%` }} /></div>
                      <small>{p.category} · 售出 {num(p.qty)} 件</small>
                    </div>
                    <span className="top-prod-gmv">{money(p.gmv, true)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card pad span-8 insights-card">
              <div className="side-card-head">
                <h4><Sparkles size={16} /> AI 经营洞察</h4>
                <div className="insight-head-actions">
                  {insightsEngine && <Badge tone={insightsEngine === 'llm' ? 'mint' : 'violet'} dot>{insightsEngine === 'llm' ? '大模型分析' : '数据狐 · 本地引擎'}</Badge>}
                  <button className="btn btn-ai btn-sm" onClick={genInsights} disabled={insightsLoading}>
                    {insightsLoading ? <><RefreshCw size={14} className="spin" /> 数据狐正在分析…</> : <><Sparkles size={14} /> {insights ? '重新生成洞察' : '生成经营洞察'}</>}
                  </button>
                </div>
              </div>
              {insightsLoading && <div className="insight-skeleton"><i /><i /><i /><i /></div>}
              {!insightsLoading && !insights && (
                <div className="insights-empty">
                  <Lightbulb size={22} />
                  <p>点击「生成经营洞察」，数据狐会结合近 {days} 天销售、库存与客户咨询数据，给出可执行的增长机会与风险预警。</p>
                </div>
              )}
              {!insightsLoading && insights && (
                <div className="insights-list">
                  {insights.map((ins: any, i: number) => {
                    const meta = LEVEL_META[ins.level] || LEVEL_META.info;
                    const Icon = meta.icon;
                    return (
                      <div key={i} className={cls('insight-item', `lvl-${ins.level}`)}>
                        <span className={cls('insight-ico', `tone-${meta.tone}`)}><Icon size={17} /></span>
                        <div className="insight-main">
                          <div className="insight-title"><strong>{ins.title}</strong><Badge tone={meta.tone}>{meta.label}</Badge><span className="insight-metric">{ins.metric}</span></div>
                          <p>{ins.detail}</p>
                          <div className="insight-action"><ArrowRight size={13} /> <span>{ins.action}</span></div>
                        </div>
                        <button className="btn btn-soft btn-sm insight-task-btn" onClick={() => createTaskFromInsight(ins)}><ListChecks size={13} /> 生成任务</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card pad span-4">
              <div className="side-card-head"><h4><MessagesSquare size={16} /> 客户之声</h4><span className="muted-sm">{kpi.totalConversations} 个会话</span></div>
              <div className="sentiment-row">
                {(['positive', 'neutral', 'negative'] as const).map((k) => {
                  const s = SENTIMENT[k];
                  const v = sentiment[k] || 0;
                  return (
                    <div key={k} className={cls('sentiment-item', `tone-${s.tone}`)}>
                      <span className="sentiment-emoji">{s.emoji}</span>
                      <strong>{v}</strong>
                      <small>{s.label} {Math.round((v / sentimentTotal) * 100)}%</small>
                    </div>
                  );
                })}
              </div>
              <div className="intent-list">
                {intents.map((it: any) => (
                  <div key={it.name} className="intent-row">
                    <div className="intent-head"><span>{it.name}</span><b>{it.count} 个 · {it.pct}%</b></div>
                    <div className="intent-bar"><i style={{ width: `${Math.max(6, (it.count / maxIntent) * 100)}%` }} /></div>
                  </div>
                ))}
              </div>
              {lowStock.length > 0 && (
                <div className="lowstock-mini">
                  <strong><PackageX size={13} /> 低库存提醒</strong>
                  {lowStock.slice(0, 4).map((p: any) => (
                    <div key={p.id} className="lowstock-row"><span>{p.name}</span><b>{p.stock} 件</b></div>
                  ))}
                </div>
              )}
            </div>

            <div className="card pad span-8">
              <div className="side-card-head"><h4><MessagesSquare size={16} /> 客户问题清单</h4><span className="muted-sm">来自真实客服会话，可据此优化 FAQ 与详情页</span></div>
              {questions.length === 0 ? <EmptyState icon={<MessagesSquare size={24} />} title="暂无客户咨询" /> : (
                <div className="table-wrap">
                  <table className="data-table question-table">
                    <thead><tr><th>客户</th><th>问题内容</th><th>意图</th><th>情绪</th><th>渠道</th><th>时间</th></tr></thead>
                    <tbody>
                      {questions.slice(0, 10).map((q: any) => (
                        <tr key={q.id}>
                          <td><strong>{q.customer}</strong></td>
                          <td><span className="question-text">{q.text}</span></td>
                          <td><Badge tone="violet">{q.intent}</Badge></td>
                          <td><Badge tone={SENTIMENT[q.sentiment]?.tone || 'neutral'}>{SENTIMENT[q.sentiment]?.emoji} {SENTIMENT[q.sentiment]?.label || q.sentiment}</Badge></td>
                          <td><span className="channel-pill"><i style={{ background: channelColor(q.channel) }} />{q.channel}</span></td>
                          <td className="muted">{timeAgo(q.time)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card pad span-4">
              <div className="side-card-head"><h4><Database size={16} /> 知识库命中 TOP</h4><span className="muted-sm">累计命中 {num(kpi.kbTotalHits)} 次</span></div>
              <div className="kb-top-list">
                {kbTop.map((k: any, i: number) => (
                  <div key={k.id} className="kb-top-row">
                    <span className="kb-top-rank">{i + 1}</span>
                    <div className="kb-top-main"><strong>{k.question}</strong><small>{k.category}</small></div>
                    <Badge tone="mint">{num(k.hits)} 次</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* 导入 CSV */}
      <Modal
        open={importOpen} onClose={() => setImportOpen(false)} size="md" title="导入销售数据（CSV）"
        subtitle="支持中英文表头，至少包含：日期、商品、金额；可选列：数量、渠道、品类、客户、状态。"
        footer={<><button className="btn btn-ghost" onClick={() => setImportOpen(false)}>关闭</button><button className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={importing}>{importing ? <><RefreshCw size={15} className="spin" /> 导入中…</> : <><Upload size={15} /> 选择 CSV 文件</>}</button></>}
      >
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => doImport(e.target.files?.[0])} />
        <div className="import-box">
          <div className="import-cols">
            <span className="mini-chip">日期 *</span><span className="mini-chip">商品 *</span><span className="mini-chip">金额 *</span>
            <span className="mini-chip">数量</span><span className="mini-chip">渠道</span><span className="mini-chip">品类</span><span className="mini-chip">客户</span><span className="mini-chip">状态</span>
          </div>
          <p>导入的订单会进入销售分析并自动回填商品近 30 天销量。日期格式为 YYYY-MM-DD，状态支持：已支付 / 已发货 / 已完成 / 已退款。</p>
          <button className="link-btn" onClick={downloadTemplate}><Download size={13} /> 下载 CSV 模板</button>
        </div>
        {importing && <div className="import-loading"><Spinner size={18} label="正在解析并写入订单数据…" /></div>}
        {importResult && (
          <div className="import-result">
            <CheckCircle2 size={18} />
            <div>
              <strong>导入完成</strong>
              <p>共 {importResult.total} 行数据，成功导入 <b>{importResult.imported}</b> 条，跳过 <b>{importResult.skipped}</b> 条（格式不完整或金额无效）。</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
