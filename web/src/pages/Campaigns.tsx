import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarHeart, Sparkles, Wand2, RefreshCw, Save, Trash2, Pencil, Eye, Rocket, ListChecks, Target, Users,
  Megaphone, Wallet, ShieldAlert, CalendarDays, ChevronRight, Flag, PartyPopper, Lightbulb, CheckCircle2, Clock, Plus,
} from 'lucide-react';
import { get, post, put, patch, del } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, EmptyState, Modal, Drawer, Spinner } from '../components/ui';
import Mascot from '../components/Mascot';
import { CAMPAIGN_STATUS, PRIORITY, money, num, addDaysStr, fmtDate, dateStr, channelColor, cls, parseDate } from '../lib';

const ALL_CHANNELS = ['小红书', '抖音', '天猫', '私域', '拼多多', '视频号'];
const MODULE_TONE: Record<string, string> = { 内容: 'pink', 视频: 'sky', 商品: 'mint', 运营: 'violet', 客服: 'amber', 数据: 'rose' };

function dayOffsetLabel(offset: number) {
  if (offset === 0) return '活动当天';
  return offset > 0 ? `活动后第 ${offset} 天` : `活动前 ${Math.abs(offset)} 天`;
}

export function PlanView({ plan }: { plan: any }) {
  if (!plan || !plan.theme) return null;
  const maxBudget = Math.max(...(plan.budget || []).map((b: any) => Number(b.amount) || 0), 1);
  return (
    <div className="plan-view">
      <div className="plan-hero">
        <span className="plan-emoji">{plan.emoji || '🎉'}</span>
        <div className="plan-hero-main">
          <div className="plan-hero-tags">
            <Badge tone="pink" dot>{plan.holiday}</Badge>
            <Badge tone="violet">{fmtDate(plan.startDate)} ~ {fmtDate(plan.endDate)} · 共 {plan.totalDays} 天</Badge>
            <Badge tone="mint">预算 {money(plan.totalBudget, true)}</Badge>
            {plan.engine && <Badge tone={plan.engine === 'llm' ? 'mint' : 'sky'}>{plan.engine === 'llm' ? '大模型策划' : '小星 · 本地引擎'}</Badge>}
          </div>
          <h2>{plan.theme}</h2>
          <p className="plan-slogan">“{plan.slogan}”</p>
        </div>
      </div>

      {plan.note && <div className="plan-note"><ShieldAlert size={14} /> {plan.note}</div>}

      <div className="plan-grid-3">
        <div className="plan-box"><span className="plan-box-ico violet"><Target size={16} /></span><div><small>活动目标</small><p>{plan.goal}</p></div></div>
        <div className="plan-box"><span className="plan-box-ico pink"><Users size={16} /></span><div><small>核心人群</small><p>{plan.audience}</p></div></div>
        <div className="plan-box"><span className="plan-box-ico amber"><Lightbulb size={16} /></span><div><small>策略洞察</small><p>{plan.insight}</p></div></div>
      </div>

      <section className="plan-section">
        <h3><PartyPopper size={16} /> 主推货品组合</h3>
        <div className="plan-heroes">
          {(plan.heroProducts || []).map((h: any) => (
            <div key={h.id || h.name} className="plan-hero-prod">
              <span className="plan-hero-img" style={{ background: `url(${h.image}) center/cover` }} />
              <div>
                <div className="plan-hero-title"><strong>{h.name}</strong><Badge tone={h.role === '引流爆款' ? 'rose' : h.role === '利润主力' ? 'amber' : 'violet'}>{h.role}</Badge><span>{money(h.price)}</span></div>
                <p>{h.reason}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="plan-section">
        <h3><CalendarDays size={16} /> 三阶段作战节奏</h3>
        <div className="plan-phases">
          {(plan.phases || []).map((ph: any, i: number) => (
            <div key={i} className={cls('plan-phase', `phase-${i}`)}>
              <div className="plan-phase-head"><span className="plan-phase-no">0{i + 1}</span><div><strong>{ph.name}</strong><small>{ph.period}</small></div></div>
              <p className="plan-phase-goal">{ph.goal}</p>
              <ul>{(ph.actions || []).map((a: string, j: number) => <li key={j}>{a}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      <section className="plan-section">
        <h3><Megaphone size={16} /> 渠道打法</h3>
        <div className="plan-channels">
          {(plan.channels || []).map((c: any) => (
            <div key={c.name} className="plan-channel">
              <div className="plan-channel-head"><span className="channel-pill"><i style={{ background: channelColor(c.name) }} />{c.name}</span><strong>{c.role}</strong></div>
              <div className="plan-channel-kpi"><Target size={12} /> {c.kpi}</div>
              <ul>{(c.actions || []).map((a: string, j: number) => <li key={j}>{a}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      <section className="plan-section">
        <h3><CalendarHeart size={16} /> 内容日历</h3>
        <div className="plan-table-wrap">
          <table className="data-table plan-table">
            <thead><tr><th>节奏</th><th>渠道</th><th>内容形式</th><th>选题</th></tr></thead>
            <tbody>
              {(plan.contentPlan || []).map((c: any, i: number) => (
                <tr key={i}>
                  <td><Badge tone="violet">{c.day}</Badge></td>
                  <td><span className="channel-pill"><i style={{ background: channelColor(c.channel) }} />{c.channel}</span></td>
                  <td>{c.type}</td>
                  <td><strong>{c.title}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="plan-section">
        <h3><ListChecks size={16} /> 任务拆解（{plan.tasks?.length || 0} 项）</h3>
        <div className="plan-tasks">
          {(plan.tasks || []).map((t: any, i: number) => (
            <div key={i} className="plan-task">
              <span className="plan-task-no">{i + 1}</span>
              <div className="plan-task-main">
                <div className="plan-task-title">
                  <strong>{t.title}</strong>
                  <Badge tone={MODULE_TONE[t.module] || 'violet'}>{t.module}</Badge>
                  <Badge tone={PRIORITY[t.priority]?.tone || 'neutral'}>{PRIORITY[t.priority]?.label || t.priority}</Badge>
                </div>
                <p>{t.description}</p>
                <div className="plan-task-meta"><span><Users size={12} /> {t.assignee}</span><span><Clock size={12} /> {dayOffsetLabel(Number(t.dueOffset) || 0)}</span></div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="plan-grid-2">
        <section className="plan-section">
          <h3><Wallet size={16} /> 预算分配（{money(plan.totalBudget, true)}）</h3>
          <div className="plan-budget">
            {(plan.budget || []).map((b: any, i: number) => (
              <div key={i} className="plan-budget-row">
                <div className="plan-budget-top"><strong>{b.item}</strong><span>{money(b.amount)} <em>{Math.round((Number(b.ratio) || 0) * 100)}%</em></span></div>
                <div className="plan-budget-bar"><i style={{ width: `${Math.max(4, (Number(b.amount) / maxBudget) * 100)}%` }} /></div>
                <small>{b.note}</small>
              </div>
            ))}
          </div>
        </section>
        <section className="plan-section">
          <h3><Target size={16} /> 关键指标 KPI</h3>
          <div className="plan-kpis">
            {(plan.kpis || []).map((k: any, i: number) => (
              <div key={i} className="plan-kpi"><small>{k.label}</small><strong>{k.target}</strong><em>{k.note}</em></div>
            ))}
          </div>
          <h3 style={{ marginTop: 18 }}><ShieldAlert size={16} /> 风险与预案</h3>
          <div className="plan-risks">
            {(plan.risks || []).map((r: any, i: number) => (
              <div key={i} className="plan-risk"><strong><Flag size={12} /> {r.risk}</strong><p>{r.plan}</p></div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function daysUntil(dateStrVal: string) {
  const d = parseDate(dateStrVal);
  if (!d) return 0;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.ceil((d.getTime() - today.getTime()) / 86400000);
}

export default function Campaigns() {
  const { refreshKey, bumpRefresh, toast, confirm } = useApp();
  const [holidays, setHolidays] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [activeHoliday, setActiveHoliday] = useState<any>(null);

  // 策划表单
  const [form, setForm] = useState<any>({ holiday: '', goal: '', budget: 50000, start_date: '', end_date: '', channels: ['小红书', '抖音', '天猫', '私域'], notes: '' });
  const [plan, setPlan] = useState<any>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [planEngineNote, setPlanEngineNote] = useState('');
  const resultRef = useRef<HTMLDivElement>(null);

  // 活动详情 / 编辑
  const [viewing, setViewing] = useState<any>(null);
  const [editItem, setEditItem] = useState<any>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [savingEdit, setSavingEdit] = useState(false);

  const load = async () => {
    try {
      const [h, c] = await Promise.all([get('/holidays'), get('/campaigns')]);
      setHolidays(h.holidays || []);
      setCampaigns(c.campaigns || []);
      setSummary(c.summary || {});
    } catch (e: any) { toast(e.message || '加载失败', 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [refreshKey]);

  // 默认选中最近的节日
  useEffect(() => {
    if (!holidays.length || form.holiday) return;
    const pick = holidays[0];
    applyHoliday(pick);
  }, [holidays]);

  function applyHoliday(h: any) {
    setActiveHoliday(h);
    const start = addDaysStr(h.date, -7);
    const end = addDaysStr(h.date, 1);
    setForm((f: any) => ({ ...f, holiday: h.name, start_date: start, end_date: end }));
  }

  const pickHoliday = (h: any) => {
    applyHoliday(h);
    setPlan(null);
    setPlanEngineNote('');
  };

  const toggleChannel = (c: string) => {
    setForm((f: any) => ({ ...f, channels: f.channels.includes(c) ? f.channels.filter((x: string) => x !== c) : [...f.channels, c] }));
  };

  const generate = async () => {
    if (!form.holiday) { toast('请先选择节日', 'warning'); return; }
    if (form.start_date && form.end_date && form.end_date < form.start_date) { toast('结束日期不能早于开始日期', 'warning'); return; }
    setGenerating(true);
    setPlan(null);
    setPlanEngineNote('');
    try {
      const res = await post('/campaigns/generate', { ...form, budget: Number(form.budget) || 30000 });
      setPlan(res);
      if (res.note) { toast(res.note, 'warning'); setPlanEngineNote(res.note); }
      else toast(res.engine === 'llm' ? '大模型策划完成，方案已生成' : '小星已生成完整活动方案', 'success');
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    } catch (e: any) { toast(e.message || '策划失败', 'error'); }
    finally { setGenerating(false); }
  };

  const savePlan = async (spawn: boolean) => {
    if (!plan) return;
    setSaving(true);
    try {
      const r = await post('/campaigns', {
        holiday: plan.holiday, title: plan.theme, goal: plan.goal, budget: plan.totalBudget,
        start_date: plan.startDate, end_date: plan.endDate, channels: form.channels, plan, spawn_tasks: spawn,
      });
      toast(spawn ? `方案已保存，并派发 ${r.tasks?.length || 0} 项任务到任务中心` : '方案已保存为活动', 'success');
      setPlan(null);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSaving(false); }
  };

  const changeStatus = async (c: any, status: string) => {
    try {
      await patch(`/campaigns/${c.id}/status`, { status });
      toast(`《${c.title}》已更新为${CAMPAIGN_STATUS[status]?.label || status}`, 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '更新失败', 'error'); }
  };

  const spawnTasks = async (c: any) => {
    try {
      const r = await post(`/campaigns/${c.id}/spawn-tasks`);
      toast(r.count > 0 ? `已补充派发 ${r.count} 项任务` : '该活动的任务已全部派发，无需重复创建', r.count > 0 ? 'success' : 'info');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '派发失败', 'error'); }
  };

  const removeCampaign = async (c: any) => {
    if (!(await confirm(`确定删除活动《${c.title}》吗？关联任务会保留但不再归属该活动。`))) return;
    try {
      await del(`/campaigns/${c.id}`);
      toast('活动已删除', 'success');
      if (viewing?.id === c.id) setViewing(null);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '删除失败', 'error'); }
  };

  const openEdit = (c: any) => {
    setEditItem(c);
    setEditForm({ title: c.title, holiday: c.holiday, theme: c.theme || '', start_date: c.start_date, end_date: c.end_date, status: c.status, budget: c.budget, goal: c.goal || '' });
  };
  const saveEdit = async () => {
    if (!editForm.title?.trim()) { toast('请填写活动标题', 'warning'); return; }
    setSavingEdit(true);
    try {
      await put(`/campaigns/${editItem.id}`, { ...editForm, budget: Number(editForm.budget) || 0 });
      toast('活动已更新', 'success');
      setEditItem(null);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSavingEdit(false); }
  };

  const upcoming = useMemo(() => holidays.slice(0, 7), [holidays]);

  return (
    <div className="campaigns-page">
      <PageHeader
        title="运营策划"
        subtitle="节日活动、货品组合、内容日历、预算与任务拆解，一句话交给小星，几分钟拿到可落地的完整方案。"
        icon={<CalendarHeart size={24} />}
        actions={<button className="btn btn-ai" onClick={() => document.getElementById('planner')?.scrollIntoView({ behavior: 'smooth' })}><Wand2 size={16} /> AI 策划活动</button>}
        badge={<Badge tone="violet" dot>{summary.active || 0} 个活动进行中</Badge>}
      />

      {/* 节日日历 */}
      <div className="card holiday-card">
        <div className="side-card-head">
          <h4><CalendarDays size={16} /> 节日营销日历</h4>
          <span className="muted-sm">点击节日卡片，立刻为它生成活动方案</span>
        </div>
        <div className="holiday-strip">
          {upcoming.map((h: any) => (
            <button key={h.name} className={cls('holiday-chip', activeHoliday?.name === h.name && 'active')} onClick={() => { pickHoliday(h); document.getElementById('planner')?.scrollIntoView({ behavior: 'smooth' }); }} style={{ ['--h1' as any]: h.palette?.[0] || '#a8680a', ['--h2' as any]: h.palette?.[1] || '#b85c38' }}>
              <span className="holiday-emoji">{h.emoji}</span>
              <span className="holiday-main"><strong>{h.name}</strong><small>{h.date.slice(5).replace('-', ' 月 ')} 日 · {h.tone}</small></span>
              <span className="holiday-days">{h.daysLeft === 0 ? '就是今天' : <>还有 <b>{h.daysLeft}</b> 天</>}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 策划工作台 */}
      <div className="planner-layout" id="planner">
        <div className="card pad planner-form">
          <div className="side-card-head">
            <h4><Sparkles size={16} /> 活动策划需求</h4>
            <Badge tone="pink">{form.holiday || '未选择节日'}</Badge>
          </div>
          <div className="form-grid">
            <div className="form-row full">
              <label>选择节日 <em>*</em></label>
              <select className="select" value={form.holiday} onChange={(e) => { const h = holidays.find((x: any) => x.name === e.target.value); if (h) pickHoliday(h); }}>
                <option value="">请选择节日</option>
                {holidays.map((h: any) => <option key={h.name} value={h.name}>{h.emoji} {h.name}（{h.date} · 还有 {h.daysLeft} 天）</option>)}
              </select>
            </div>
            <div className="form-row">
              <label>活动开始日期</label>
              <input className="input" type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
            </div>
            <div className="form-row">
              <label>活动结束日期</label>
              <input className="input" type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </div>
            <div className="form-row">
              <label>活动预算（元）</label>
              <input className="input" type="number" min="1000" step="1000" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
            </div>
            <div className="form-row">
              <label>活动目标（选填）</label>
              <input className="input" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="如：GMV 30 万，新增会员 800" />
            </div>
            <div className="form-row full">
              <label>投放渠道</label>
              <div className="tone-chips">
                {ALL_CHANNELS.map((c) => <button key={c} type="button" className={cls('tone-chip', form.channels.includes(c) && 'active')} onClick={() => toggleChannel(c)}>{c}</button>)}
              </div>
            </div>
            <div className="form-row full">
              <label>补充要求（选填）</label>
              <textarea className="textarea" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="例如：主推礼盒、重点打学生党、控制达人预算在 1 万以内…" />
            </div>
          </div>
          <button className="btn btn-ai btn-lg generate-btn" onClick={generate} disabled={generating}>
            {generating ? <><RefreshCw size={18} className="spin" /> 小星正在策划方案…</> : <><Sparkles size={18} /> 生成活动策划方案</>}
          </button>
          <div className="form-tip">小星会结合节日属性、主推货品、渠道打法、内容日历、预算与风险预案，一次生成可落地的完整方案。</div>
        </div>

        <div className="card planner-result" ref={resultRef}>
          {generating && (
            <div className="studio-generating">
              <Mascot size={120} mood="think" float />
              <div className="gen-lines"><i /><i /><i /><i /></div>
              <h4>小星正在推演节日打法…</h4>
              <p>拆解人群、货品、渠道与节奏，通常只需要几秒钟</p>
            </div>
          )}
          {!generating && !plan && (
            <div className="studio-empty">
              <Mascot size={150} float />
              <h4>选一个节日，让小星替你写完整方案</h4>
              <p>左侧填好日期与预算，点击「生成活动策划方案」，即可获得主题口号、三阶段节奏、内容日历、任务拆解与预算 KPI。</p>
              <div className="studio-empty-points">
                <span><CheckCircle2 size={14} /> 货品组合自动匹配</span>
                <span><CheckCircle2 size={14} /> 7 项任务自动拆解</span>
                <span><CheckCircle2 size={14} /> 一键派发到任务中心</span>
              </div>
            </div>
          )}
          {plan && !generating && (
            <>
              <PlanView plan={plan} />
              <div className="plan-save-bar">
                <div><strong>方案确认无误？</strong><small>保存为活动并自动把 {plan.tasks?.length || 0} 项任务派发到任务中心，按负责人与截止时间跟进。</small></div>
                <div className="plan-save-btns">
                  <button className="btn btn-ghost" onClick={generate} disabled={saving}><RefreshCw size={15} /> 重新生成</button>
                  <button className="btn btn-soft" onClick={() => savePlan(false)} disabled={saving}><Save size={15} /> 仅保存方案</button>
                  <button className="btn btn-primary" onClick={() => savePlan(true)} disabled={saving}>{saving ? <><RefreshCw size={15} className="spin" /> 保存中…</> : <><Rocket size={15} /> 保存并派发任务</>}</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* 活动列表 */}
      <div className="card pad campaign-list-card">
        <div className="side-card-head">
          <h4><PartyPopper size={16} /> 我的活动 <span className="muted-sm">共 {summary.total || 0} 个 · 筹备中 {summary.planning || 0} · 进行中 {summary.active || 0} · 已结束 {summary.done || 0}</span></h4>
          <Badge tone="amber">总预算 {money(summary.totalBudget || 0, true)}</Badge>
        </div>
        {loading ? <div className="page-loading small"><Spinner size={20} label="加载活动…" /></div> : campaigns.length === 0 ? (
          <EmptyState icon={<CalendarHeart size={26} />} title="还没有活动方案" desc="在上方选择节日并生成方案，保存后就会出现在这里" />
        ) : (
          <div className="campaign-grid">
            {campaigns.map((c: any) => {
              const left = daysUntil(c.start_date);
              const status = CAMPAIGN_STATUS[c.status] || CAMPAIGN_STATUS.planning;
              return (
                <div key={c.id} className={cls('campaign-card', `status-${c.status}`)}>
                  <div className="campaign-card-inner">
                    <div className="camp-top">
                      <span className="camp-emoji">{c.plan?.emoji || '🎉'}</span>
                      <div className="camp-title">
                        <strong>{c.title}</strong>
                        <small>{c.holiday} · {fmtDate(c.start_date)} ~ {fmtDate(c.end_date)}</small>
                      </div>
                      <Badge tone={status.tone} dot>{status.label}</Badge>
                    </div>
                    <p className="camp-goal">{c.plan?.slogan ? `“${c.plan.slogan}”` : c.goal || '暂无活动口号'}</p>
                    <div className="camp-meta">
                      <span><Wallet size={13} /> 预算 {money(c.budget, true)}</span>
                      <span><ListChecks size={13} /> 任务 {c.taskDone}/{c.taskTotal}</span>
                      <span><Clock size={13} /> {c.status === 'done' ? '已结束' : left > 0 ? `还有 ${left} 天开始` : left === 0 ? '今天开始' : '进行中'}</span>
                    </div>
                    <div className="camp-progress-row">
                      <div className="progress-bar"><i style={{ width: `${c.progress || 0}%` }} /></div>
                      <span>{c.progress || 0}%</span>
                    </div>
                    <div className="camp-actions">
                      <button className="btn btn-soft btn-sm" onClick={() => setViewing(c)}><Eye size={14} /> 查看方案</button>
                      <button className="btn btn-soft btn-sm" onClick={() => spawnTasks(c)} title="为方案中尚未派发的任务创建任务"><Rocket size={14} /> 派发任务</button>
                      <select className="select select-sm camp-status-select" value={c.status} onChange={(e) => changeStatus(c, e.target.value)} aria-label="切换活动状态">
                        <option value="planning">筹备中</option><option value="active">进行中</option><option value="done">已结束</option>
                      </select>
                      <button className="icon-btn soft" title="编辑活动" onClick={() => openEdit(c)}><Pencil size={15} /></button>
                      <button className="icon-btn soft danger" title="删除活动" onClick={() => removeCampaign(c)}><Trash2 size={15} /></button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 查看方案抽屉 */}
      <Drawer open={!!viewing} onClose={() => setViewing(null)} title={viewing?.title || '活动方案'} subtitle={viewing ? `${viewing.holiday} · ${fmtDate(viewing.start_date)} ~ ${fmtDate(viewing.end_date)}` : ''} width={880}>
        {viewing && (
          <>
            {viewing.plan?.theme ? <PlanView plan={{ ...viewing.plan, startDate: viewing.start_date, endDate: viewing.end_date, holiday: viewing.holiday }} /> : <EmptyState icon={<CalendarHeart size={24} />} title="该活动没有详细方案" desc="可以编辑活动信息，或使用 AI 重新生成方案" />}
            <div className="drawer-actions">
              <button className="btn btn-soft btn-sm" onClick={() => { spawnTasks(viewing); }}><Rocket size={14} /> 一键派发任务</button>
              <button className="btn btn-soft btn-sm" onClick={() => { setViewing(null); openEdit(viewing); }}><Pencil size={14} /> 编辑活动</button>
            </div>
          </>
        )}
      </Drawer>

      {/* 编辑活动 */}
      <Modal
        open={!!editItem} onClose={() => setEditItem(null)} size="md" title="编辑活动"
        footer={<><button className="btn btn-ghost" onClick={() => setEditItem(null)}>取消</button><button className="btn btn-primary" onClick={saveEdit} disabled={savingEdit}>{savingEdit ? '保存中…' : '保存'}</button></>}
      >
        <div className="form-grid">
          <div className="form-row full"><label>活动标题 <em>*</em></label><input className="input" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} /></div>
          <div className="form-row"><label>节日</label><input className="input" value={editForm.holiday} onChange={(e) => setEditForm({ ...editForm, holiday: e.target.value })} /></div>
          <div className="form-row"><label>状态</label>
            <select className="select" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
              <option value="planning">筹备中</option><option value="active">进行中</option><option value="done">已结束</option>
            </select>
          </div>
          <div className="form-row"><label>开始日期</label><input className="input" type="date" value={editForm.start_date} onChange={(e) => setEditForm({ ...editForm, start_date: e.target.value })} /></div>
          <div className="form-row"><label>结束日期</label><input className="input" type="date" value={editForm.end_date} onChange={(e) => setEditForm({ ...editForm, end_date: e.target.value })} /></div>
          <div className="form-row"><label>预算（元）</label><input className="input" type="number" min="0" step="1000" value={editForm.budget} onChange={(e) => setEditForm({ ...editForm, budget: e.target.value })} /></div>
          <div className="form-row"><label>活动主题</label><input className="input" value={editForm.theme} onChange={(e) => setEditForm({ ...editForm, theme: e.target.value })} /></div>
          <div className="form-row full"><label>活动目标</label><textarea className="textarea" rows={2} value={editForm.goal} onChange={(e) => setEditForm({ ...editForm, goal: e.target.value })} /></div>
        </div>
      </Modal>
    </div>
  );
}
