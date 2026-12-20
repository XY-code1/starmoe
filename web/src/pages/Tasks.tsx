import React, { useEffect, useMemo, useState } from 'react';
import {
  ListChecks, Plus, Sparkles, RefreshCw, Pencil, Trash2, Clock, Flag, User, LayoutGrid, List, CheckCircle2,
  Circle, PlayCircle, RotateCcw, CalendarClock, AlertTriangle, ChevronLeft, ChevronRight, Target, PartyPopper,
} from 'lucide-react';
import { get, post, put, patch, del } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, SearchInput, EmptyState, Modal, Segmented, Spinner, Avatar } from '../components/ui';
import { TASK_STATUS, PRIORITY, AVATAR_COLORS, fmtDate, todayStr, addDaysStr, cls } from '../lib';

const MODULES = ['内容', '视频', '商品', '运营', '客服', '数据'];
const MODULE_TONE: Record<string, string> = { 内容: 'pink', 视频: 'sky', 商品: 'mint', 运营: 'violet', 客服: 'amber', 数据: 'rose' };
const MODULE_EMOJI: Record<string, string> = { 内容: '✍️', 视频: '🎬', 商品: '📦', 运营: '🚀', 客服: '💬', 数据: '📊' };
const COLUMNS = [
  { key: 'todo', label: '待办', icon: Circle, hint: '等待开始' },
  { key: 'doing', label: '进行中', icon: PlayCircle, hint: '正在推进' },
  { key: 'done', label: '已完成', icon: CheckCircle2, hint: '已交付' },
];
const EMPTY = { title: '', description: '', module: '运营', priority: 'medium', status: 'todo', assignee: '小星', due_date: '', campaign_id: '' };

function isOverdue(t: any) {
  return t.status !== 'done' && t.due_date && t.due_date < todayStr();
}
function isToday(t: any) {
  return t.status !== 'done' && t.due_date === todayStr();
}
function memberColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export default function Tasks() {
  const { refreshKey, bumpRefresh, toast, confirm, openAgent } = useApp();
  const [data, setData] = useState<any>({ tasks: [], members: [], summary: {} });
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'board' | 'list'>('board');
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [editItem, setEditItem] = useState<any>(null);
  const [form, setForm] = useState<any>(EMPTY);
  const [saving, setSaving] = useState(false);

  const [autoOpen, setAutoOpen] = useState(false);
  const [autoFocus, setAutoFocus] = useState('');
  const [autoLoading, setAutoLoading] = useState(false);
  const [autoResult, setAutoResult] = useState<any>(null);

  const [dragId, setDragId] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const load = async () => {
    try {
      const [t, c] = await Promise.all([get('/tasks'), get('/campaigns')]);
      setData(t);
      setCampaigns(c.campaigns || []);
    } catch (e: any) { toast(e.message || '加载失败', 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [refreshKey]);

  const filtered = useMemo(() => {
    let rows = data.tasks || [];
    if (moduleFilter) rows = rows.filter((t: any) => t.module === moduleFilter);
    if (assigneeFilter) rows = rows.filter((t: any) => t.assignee === assigneeFilter);
    if (statusFilter) rows = rows.filter((t: any) => t.status === statusFilter);
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      rows = rows.filter((t: any) => t.title.toLowerCase().includes(s) || (t.description || '').toLowerCase().includes(s));
    }
    return rows;
  }, [data.tasks, moduleFilter, assigneeFilter, statusFilter, search]);

  const byStatus = (st: string) => filtered.filter((t: any) => t.status === st);

  const moveTask = async (t: any, status: string) => {
    if (t.status === status) return;
    try {
      await patch(`/tasks/${t.id}/status`, { status });
      toast(status === 'done' ? `已完成「${t.title.slice(0, 18)}」` : status === 'doing' ? '任务已开始推进' : '任务已移回待办', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '更新失败', 'error'); }
  };

  const removeTask = async (t: any) => {
    if (!(await confirm(`确定删除任务「${t.title}」吗？`))) return;
    try {
      await del(`/tasks/${t.id}`);
      toast('任务已删除', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '删除失败', 'error'); }
  };

  const openCreate = () => {
    setEditItem({ id: null });
    setForm({ ...EMPTY, due_date: addDaysStr(new Date(), 2), assignee: data.members?.[0] || '小星' });
  };
  const openEdit = (t: any) => {
    setEditItem(t);
    setForm({ title: t.title, description: t.description || '', module: t.module || '运营', priority: t.priority || 'medium', status: t.status || 'todo', assignee: t.assignee || '小星', due_date: t.due_date || '', campaign_id: t.campaign_id || '' });
  };
  const save = async () => {
    if (!form.title.trim()) { toast('请填写任务标题', 'warning'); return; }
    setSaving(true);
    try {
      const payload = { ...form, campaign_id: form.campaign_id ? Number(form.campaign_id) : null, due_date: form.due_date || addDaysStr(new Date(), 2) };
      if (editItem?.id) { await put(`/tasks/${editItem.id}`, payload); toast('任务已更新', 'success'); }
      else { await post('/tasks', payload); toast('任务已创建', 'success'); }
      setEditItem(null);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSaving(false); }
  };

  const runAutoPlan = async () => {
    setAutoLoading(true);
    setAutoResult(null);
    try {
      const r = await post('/tasks/auto-plan', { focus: autoFocus.trim() });
      setAutoResult(r);
      toast(r.count > 0 ? `小星已自动排期 ${r.count} 项任务` : (r.note || '暂时没有需要排期的任务'), r.count > 0 ? 'success' : 'info');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '自动排期失败', 'error'); }
    finally { setAutoLoading(false); }
  };

  const summary = data.summary || {};

  const TaskCard = ({ t }: { t: any }) => {
    const overdue = isOverdue(t);
    const today = isToday(t);
    const idx = COLUMNS.findIndex((c) => c.key === t.status);
    return (
      <div
        className={cls('task-card', overdue && 'overdue', today && 'today')}
        draggable
        onDragStart={(e) => { setDragId(t.id); e.dataTransfer.effectAllowed = 'move'; }}
        onDragEnd={() => { setDragId(null); setDragOver(null); }}
      >
        <div className="task-card-top">
          <span className="task-module">{MODULE_EMOJI[t.module] || '📌'} {t.module}</span>
          <Badge tone={PRIORITY[t.priority]?.tone || 'neutral'}>{PRIORITY[t.priority]?.label || t.priority}</Badge>
        </div>
        <strong className="task-title">{t.title}</strong>
        {t.description && <p className="task-desc">{t.description}</p>}
        {t.campaign_title && <div className="task-campaign"><PartyPopper size={12} /> {t.campaign_title}</div>}
        <div className="task-meta">
          <span className="task-assignee"><Avatar name={t.assignee} color={memberColor(t.assignee || '小')} size={22} /> {t.assignee}</span>
          <span className={cls('task-due', overdue && 'overdue', today && 'today')}>
            {overdue ? <AlertTriangle size={12} /> : <CalendarClock size={12} />} {fmtDate(t.due_date)}{overdue ? ' · 已逾期' : today ? ' · 今天' : ''}
          </span>
        </div>
        <div className="task-card-actions">
          {idx > 0 && <button className="icon-btn soft" title="移到上一阶段" onClick={() => moveTask(t, COLUMNS[idx - 1].key)}><ChevronLeft size={15} /></button>}
          {idx < COLUMNS.length - 1 && <button className="btn btn-soft btn-sm task-next-btn" onClick={() => moveTask(t, COLUMNS[idx + 1].key)}>{idx === 0 ? <><PlayCircle size={13} /> 开始</> : <><CheckCircle2 size={13} /> 完成</>}</button>}
          {t.status === 'done' && <button className="btn btn-ghost btn-sm task-next-btn" onClick={() => moveTask(t, 'todo')}><RotateCcw size={13} /> 重新打开</button>}
          <span className="task-spacer" />
          <button className="icon-btn soft" title="编辑" onClick={() => openEdit(t)}><Pencil size={15} /></button>
          <button className="icon-btn soft danger" title="删除" onClick={() => removeTask(t)}><Trash2 size={15} /></button>
        </div>
      </div>
    );
  };

  return (
    <div className="tasks-page">
      <PageHeader
        title="任务中心"
        subtitle="活动任务、补货任务与日常运营待办统一看板，拖拽或一键流转状态；小星可自动排期并分派负责人。"
        icon={<ListChecks size={24} />}
        actions={
          <>
            <button className="btn btn-soft" onClick={() => openAgent('帮我自动规划一下接下来一周的运营任务')}><Sparkles size={16} /> 让小星规划</button>
            <button className="btn btn-ai" onClick={() => { setAutoOpen(true); setAutoResult(null); setAutoFocus(''); }}><Target size={16} /> AI 自动排期</button>
            <button className="btn btn-primary" onClick={openCreate}><Plus size={16} /> 新建任务</button>
          </>
        }
      />

      <div className="mini-stats">
        <div className="mini-stat"><span className="mini-stat-ico violet"><ListChecks size={18} /></span><div><small>全部任务</small><strong>{summary.total ?? 0}</strong><em>待办 {summary.todo ?? 0} · 进行中 {summary.doing ?? 0} · 已完成 {summary.done ?? 0}</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico rose"><Flag size={18} /></span><div><small>高优待办</small><strong>{summary.high ?? 0}</strong><em>需要优先处理</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico amber"><Clock size={18} /></span><div><small>今日到期 / 逾期</small><strong>{summary.todayDue ?? 0}</strong><em>建议今天内完成</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico mint"><CheckCircle2 size={18} /></span><div><small>整体完成率</small><strong>{summary.completion ?? 0}%</strong><em>已完成 {summary.done ?? 0} / {summary.total ?? 0}</em></div></div>
      </div>

      <div className="card pad tasks-toolbar">
        <div className="tasks-toolbar-left">
          <SearchInput value={search} onChange={setSearch} placeholder="搜索任务标题或描述…" />
          <select className="select select-sm" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
            <option value="">全部模块</option>
            {MODULES.map((m) => <option key={m}>{m}</option>)}
          </select>
          <select className="select select-sm" value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)}>
            <option value="">全部负责人</option>
            {(data.members || []).map((m: string) => <option key={m}>{m}</option>)}
          </select>
          {view === 'list' && (
            <select className="select select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">全部状态</option>
              <option value="todo">待办</option><option value="doing">进行中</option><option value="done">已完成</option>
            </select>
          )}
        </div>
        <Segmented
          value={view} onChange={setView}
          options={[
            { value: 'board', label: '看板', icon: <LayoutGrid size={14} /> },
            { value: 'list', label: '列表', icon: <List size={14} /> },
          ]}
        />
      </div>

      {loading ? <div className="page-loading"><Spinner size={22} label="加载任务…" /></div> : view === 'board' ? (
        <div className="kanban">
          {COLUMNS.map((col) => {
            const Icon = col.icon;
            const items = byStatus(col.key);
            return (
              <div
                key={col.key}
                className={cls('kanban-col', `col-${col.key}`, dragOver === col.key && 'drag-over')}
                onDragOver={(e) => { e.preventDefault(); if (dragOver !== col.key) setDragOver(col.key); }}
                onDragLeave={() => { if (dragOver === col.key) setDragOver(null); }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(null);
                  const id = dragId ?? Number(e.dataTransfer.getData('text/plain'));
                  const t = (data.tasks || []).find((x: any) => x.id === id);
                  if (t) moveTask(t, col.key);
                  setDragId(null);
                }}
              >
                <div className="kanban-head">
                  <span className={cls('kanban-title', `st-${col.key}`)}><Icon size={16} /> {col.label}<b>{items.length}</b></span>
                  <small>{col.hint}</small>
                </div>
                <div className="kanban-body">
                  {items.length === 0 && <div className="kanban-empty">{dragId ? '拖到这里即可更改状态' : '暂无任务'}</div>}
                  {items.map((t: any) => <TaskCard key={t.id} t={t} />)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card library-card">
          {filtered.length === 0 ? (
            <EmptyState icon={<ListChecks size={26} />} title="没有找到任务" desc="调整筛选条件，或新建一个任务" action={<button className="btn btn-primary btn-sm" onClick={openCreate}><Plus size={14} /> 新建任务</button>} />
          ) : (
            <div className="table-wrap">
              <table className="data-table task-table">
                <thead><tr><th>任务</th><th>模块</th><th>优先级</th><th>负责人</th><th>截止日期</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                  {filtered.map((t: any) => (
                    <tr key={t.id} className={cls(t.status === 'done' && 'row-done')}>
                      <td>
                        <div className="task-cell">
                          <button className={cls('task-check', t.status === 'done' && 'checked')} title={t.status === 'done' ? '标记为待办' : '标记为完成'} onClick={() => moveTask(t, t.status === 'done' ? 'todo' : 'done')}>
                            {t.status === 'done' ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                          </button>
                          <div>
                            <strong>{t.title}</strong>
                            <small>{t.campaign_title ? `${t.campaign_title} · ` : ''}{t.description || '暂无描述'}</small>
                          </div>
                        </div>
                      </td>
                      <td><Badge tone={MODULE_TONE[t.module] || 'violet'}>{t.module}</Badge></td>
                      <td><Badge tone={PRIORITY[t.priority]?.tone || 'neutral'}>{PRIORITY[t.priority]?.label || t.priority}</Badge></td>
                      <td><span className="task-assignee"><Avatar name={t.assignee} color={memberColor(t.assignee || '小')} size={24} /> {t.assignee}</span></td>
                      <td><span className={cls('task-due', isOverdue(t) && 'overdue', isToday(t) && 'today')}>{fmtDate(t.due_date)}{isOverdue(t) ? ' · 逾期' : ''}</span></td>
                      <td>
                        <select className={cls('select select-sm st-select', `st-${t.status}`)} value={t.status} onChange={(e) => moveTask(t, e.target.value)} aria-label="任务状态">
                          <option value="todo">待办</option><option value="doing">进行中</option><option value="done">已完成</option>
                        </select>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button className="icon-btn soft" title="编辑" onClick={() => openEdit(t)}><Pencil size={15} /></button>
                          <button className="icon-btn soft danger" title="删除" onClick={() => removeTask(t)}><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 新建 / 编辑任务 */}
      <Modal
        open={!!editItem} onClose={() => setEditItem(null)} size="md"
        title={editItem?.id ? '编辑任务' : '新建任务'}
        subtitle={editItem?.id ? `任务 #${editItem.id}` : '任务会自动出现在对应状态列，可随时拖拽流转'}
        footer={<><button className="btn btn-ghost" onClick={() => setEditItem(null)}>取消</button><button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? <><RefreshCw size={15} className="spin" /> 保存中…</> : '保存任务'}</button></>}
      >
        <div className="form-grid">
          <div className="form-row full"><label>任务标题 <em>*</em></label><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="例如：双旦活动主视觉设计" /></div>
          <div className="form-row full"><label>任务描述</label><textarea className="textarea" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="补充交付标准、注意事项或参考素材" /></div>
          <div className="form-row"><label>所属模块</label>
            <select className="select" value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })}>{MODULES.map((m) => <option key={m}>{m}</option>)}</select>
          </div>
          <div className="form-row"><label>优先级</label>
            <select className="select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <option value="high">高优</option><option value="medium">中优</option><option value="low">低优</option>
            </select>
          </div>
          <div className="form-row"><label>负责人</label>
            <input className="input" list="task-members" value={form.assignee} onChange={(e) => setForm({ ...form, assignee: e.target.value })} placeholder="输入或选择负责人" />
            <datalist id="task-members">{(data.members || []).map((m: string) => <option key={m} value={m} />)}</datalist>
          </div>
          <div className="form-row"><label>截止日期</label><input className="input" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
          <div className="form-row"><label>状态</label>
            <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="todo">待办</option><option value="doing">进行中</option><option value="done">已完成</option>
            </select>
          </div>
          <div className="form-row"><label>关联活动</label>
            <select className="select" value={form.campaign_id} onChange={(e) => setForm({ ...form, campaign_id: e.target.value })}>
              <option value="">不关联活动</option>
              {campaigns.map((c: any) => <option key={c.id} value={c.id}>{c.holiday} · {c.title}</option>)}
            </select>
          </div>
        </div>
      </Modal>

      {/* AI 自动排期 */}
      <Modal open={autoOpen} onClose={() => setAutoOpen(false)} size="md" title="AI 自动排期" subtitle="小星会扫描低库存商品、未排期内容、待跟进活动与客户问题，自动生成并分派任务。">
        <div className="auto-plan-form">
          <label>排期重点（选填）</label>
          <input className="input" value={autoFocus} onChange={(e) => setAutoFocus(e.target.value)} placeholder="例如：重点准备双旦活动、优先处理低库存商品、加快内容产出…" />
          <button className="btn btn-ai btn-lg generate-btn" onClick={runAutoPlan} disabled={autoLoading}>
            {autoLoading ? <><RefreshCw size={18} className="spin" /> 小星正在排期…</> : <><Sparkles size={18} /> 开始自动排期</>}
          </button>
        </div>
        {autoResult && (
          <div className="auto-plan-result">
            <div className="auto-plan-head">
              <CheckCircle2 size={17} />
              <div><strong>{autoResult.count > 0 ? `已创建 ${autoResult.count} 项任务` : '暂无新增任务'}</strong><p>{autoResult.summary || autoResult.note || '所有关键事项都已有任务跟进，继续保持～'}</p></div>
            </div>
            {autoResult.count > 0 && (
              <div className="auto-plan-list">
                {(autoResult.created || []).map((t: any) => (
                  <div key={t.id} className="auto-plan-item">
                    <Badge tone={MODULE_TONE[t.module] || 'violet'}>{t.module}</Badge>
                    <div><strong>{t.title}</strong><small>{t.assignee} · 截止 {fmtDate(t.due_date)} · {PRIORITY[t.priority]?.label || t.priority}</small></div>
                  </div>
                ))}
              </div>
            )}
            <div className="modal-footer-inline">
              <button className="btn btn-ghost btn-sm" onClick={() => { setAutoOpen(false); bumpRefresh(); }}>关闭</button>
              <button className="btn btn-primary btn-sm" onClick={() => { setAutoOpen(false); bumpRefresh(); }}><ListChecks size={14} /> 去看板查看</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
