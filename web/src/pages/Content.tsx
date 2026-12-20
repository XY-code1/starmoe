import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookHeart, ShoppingBag, Clapperboard, Radio, Newspaper, PartyPopper, Sparkles, Wand2, Save, CalendarClock,
  Send, Eye, Pencil, Trash2, FileText, ChevronLeft, ChevronRight, Plus, RefreshCw, CheckCircle2, Clock, Layers,
} from 'lucide-react';
import { get, post, put, patch, del } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, Tabs, SearchInput, EmptyState, Modal, Spinner, Avatar } from '../components/ui';
import Mascot from '../components/Mascot';
import {
  CONTENT_TYPE_LABEL, CONTENT_STATUS, CHANNEL_COLORS, channelColor, fmtDateTime, timeAgo, dateStr, addDaysStr, cls,
} from '../lib';

const TYPE_CARDS = [
  { id: 'post', label: '小红书种草', desc: '真实测评 · 种草笔记', icon: BookHeart, tone: 'pink', channel: '小红书' },
  { id: 'detail', label: '商品详情页', desc: '卖点提炼 · 转化文案', icon: ShoppingBag, tone: 'violet', channel: '天猫' },
  { id: 'script', label: '短视频脚本', desc: '分镜 · 口播 · 画面提示', icon: Clapperboard, tone: 'sky', channel: '抖音' },
  { id: 'livestream', label: '直播口播稿', desc: '留人 · 讲解 · 逼单', icon: Radio, tone: 'amber', channel: '抖音' },
  { id: 'article', label: '公众号推文', desc: '品牌长文 · 会员触达', icon: Newspaper, tone: 'mint', channel: '公众号' },
  { id: 'holiday', label: '节日文案', desc: '朋友圈 · 社群短文案', icon: PartyPopper, tone: 'rose', channel: '私域' },
];
const CHANNELS = ['小红书', '抖音', '天猫', '公众号', '私域', '拼多多', '视频号'];
const TONES = ['元气种草', '温柔治愈', '专业理性', '幽默活泼', '高级质感'];
const STATUS_TONE: Record<string, string> = { draft: 'neutral', scheduled: 'violet', published: 'mint' };

function defaultSchedule() {
  return `${addDaysStr(new Date(), 1)}T19:00`;
}
function toInputDateTime(s: any) {
  if (!s) return '';
  return String(s).slice(0, 16).replace(' ', 'T');
}

export default function Content() {
  const { refreshKey, bumpRefresh, toast, confirm } = useApp();
  const [tab, setTab] = useState('studio');
  const [data, setData] = useState<any>({ contents: [], channels: [], summary: {} });
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // 创作台
  const [form, setForm] = useState<any>({ type: 'post', topic: '', product_id: '', channel: '小红书', tone: '元气种草', extra: '' });
  const [generating, setGenerating] = useState(false);
  const [draft, setDraft] = useState<any>(null);
  const [scheduleAt, setScheduleAt] = useState(defaultSchedule());
  const [saving, setSaving] = useState(false);

  // 内容库
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [editItem, setEditItem] = useState<any>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [savingEdit, setSavingEdit] = useState(false);

  // 日历
  const [monthOffset, setMonthOffset] = useState(0);

  const load = async () => {
    try {
      const [c, p] = await Promise.all([get('/contents'), get('/products')]);
      setData(c);
      setProducts(p.products || []);
    } catch (e: any) { toast(e.message || '加载失败', 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [refreshKey]);

  const product = products.find((p) => String(p.id) === String(form.product_id));

  const chooseType = (id: string) => {
    const t = TYPE_CARDS.find((x) => x.id === id)!;
    setForm((f: any) => ({ ...f, type: id, channel: t.channel }));
  };

  const generate = async () => {
    if (!form.topic.trim() && !form.product_id) { toast('请填写内容主题或选择关联商品', 'warning'); return; }
    setGenerating(true);
    try {
      const topic = form.topic.trim() || product?.name || '';
      const res = await post('/contents/generate', { ...form, topic, product_id: form.product_id ? Number(form.product_id) : null });
      setDraft({ ...res, type: form.type, channel: form.channel || res.channel, saved: false });
      if (res.note) toast(res.note, 'warning');
      else toast(res.engine === 'llm' ? '大模型创作完成，可以继续编辑润色' : '文案喵创作完成，可以继续编辑润色', 'success');
    } catch (e: any) { toast(e.message || '生成失败', 'error'); }
    finally { setGenerating(false); }
  };

  const saveDraft = async (status: string) => {
    if (!draft) return;
    if (!draft.title?.trim()) { toast('请填写标题', 'warning'); return; }
    if (status === 'scheduled' && !scheduleAt) { toast('请选择排期时间', 'warning'); return; }
    setSaving(true);
    try {
      await post('/contents', {
        title: draft.title, type: draft.type, channel: draft.channel || form.channel, status, body: draft.body, excerpt: draft.excerpt,
        tags: draft.tags || [], product_id: form.product_id ? Number(form.product_id) : null,
        scheduled_at: status === 'scheduled' ? scheduleAt.replace('T', ' ') : '',
        cover: product?.image || '',
      });
      toast(status === 'scheduled' ? '内容已保存并加入排期' : status === 'published' ? '内容已发布' : '已保存为草稿', 'success');
      bumpRefresh();
      setDraft(null);
      setTab('library');
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSaving(false); }
  };

  const filtered = useMemo(() => {
    let rows = data.contents || [];
    if (statusFilter) rows = rows.filter((c: any) => c.status === statusFilter);
    if (channelFilter) rows = rows.filter((c: any) => c.channel === channelFilter);
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      rows = rows.filter((c: any) => c.title.toLowerCase().includes(s) || (c.body || '').toLowerCase().includes(s));
    }
    return rows;
  }, [data.contents, statusFilter, channelFilter, search]);

  const openEdit = (c: any) => {
    setEditItem(c);
    setEditForm({ title: c.title, type: c.type, channel: c.channel, status: c.status, scheduled_at: toInputDateTime(c.scheduled_at), excerpt: c.excerpt || '', body: c.body || '', tags: (c.tags || []).join('，'), product_id: c.product_id || '' });
  };
  const saveEdit = async () => {
    if (!editForm.title?.trim()) { toast('请填写标题', 'warning'); return; }
    setSavingEdit(true);
    try {
      await put(`/contents/${editItem.id}`, { ...editForm, scheduled_at: editForm.scheduled_at ? editForm.scheduled_at.replace('T', ' ') : '', tags: String(editForm.tags || '').split(/[,，]/).map((s: string) => s.trim()).filter(Boolean), product_id: editForm.product_id ? Number(editForm.product_id) : null });
      toast('内容已更新', 'success'); setEditItem(null); bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); } finally { setSavingEdit(false); }
  };
  const togglePublish = async (c: any) => {
    const status = c.status === 'published' ? 'draft' : 'published';
    try { await patch(`/contents/${c.id}/status`, { status }); toast(status === 'published' ? '内容已发布' : '内容已下线为草稿', 'success'); bumpRefresh(); }
    catch (e: any) { toast(e.message || '操作失败', 'error'); }
  };
  const removeContent = async (c: any) => {
    if (!(await confirm(`确定删除内容《${c.title}》吗？删除后无法恢复。`))) return;
    try { await del(`/contents/${c.id}`); toast('内容已删除', 'success'); bumpRefresh(); setPreview(null); }
    catch (e: any) { toast(e.message || '删除失败', 'error'); }
  };
  const openManual = () => {
    setEditItem({ id: null });
    setEditForm({ title: '', type: 'post', channel: '小红书', status: 'draft', scheduled_at: '', excerpt: '', body: '', tags: '种草，好物', product_id: '' });
  };
  const createManual = async () => {
    if (!editForm.title?.trim()) { toast('请填写标题', 'warning'); return; }
    setSavingEdit(true);
    try {
      await post('/contents', { ...editForm, scheduled_at: editForm.scheduled_at ? editForm.scheduled_at.replace('T', ' ') : '', tags: String(editForm.tags || '').split(/[,，]/).map((s: string) => s.trim()).filter(Boolean), product_id: editForm.product_id ? Number(editForm.product_id) : null });
      toast('内容已创建', 'success'); setEditItem(null); bumpRefresh(); setTab('library');
    } catch (e: any) { toast(e.message || '创建失败', 'error'); } finally { setSavingEdit(false); }
  };

  // 日历数据
  const cal = useMemo(() => {
    const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + monthOffset);
    const year = base.getFullYear(), month = base.getMonth();
    const firstDow = (new Date(year, month, 1).getDay() + 6) % 7; // 周一为首列
    const days = new Date(year, month + 1, 0).getDate();
    const cells: any[] = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= days; d++) {
      const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, date: ds, items: (data.contents || []).filter((c: any) => c.scheduled_at && String(c.scheduled_at).slice(0, 10) === ds) });
    }
    return { year, month, cells, label: `${year} 年 ${month + 1} 月`, isCurrent: monthOffset === 0 };
  }, [data.contents, monthOffset]);

  const summary = data.summary || {};

  return (
    <div className="content-page">
      <PageHeader
        title="内容中心"
        subtitle="从灵感到发布：AI 创作、内容资产管理与排期日历一体化，让好内容稳定产出。"
        icon={<FileText size={24} />}
        actions={<button className="btn btn-primary" onClick={openManual}><Plus size={16} /> 新建内容</button>}
      />
      <Tabs
        value={tab} onChange={setTab}
        tabs={[
          { value: 'studio', label: 'AI 创作台', icon: <Wand2 size={15} /> },
          { value: 'library', label: '内容管理', icon: <Layers size={15} />, count: summary.total },
          { value: 'calendar', label: '发布日历', icon: <CalendarClock size={15} />, count: summary.scheduled },
        ]}
      />

      {tab === 'studio' && (
        <div className="content-studio">
          <div className="card pad studio-form">
            <div className="studio-step"><span>01</span><div><h3>选择内容类型</h3><p>不同渠道的内容结构，交给文案喵自动适配</p></div></div>
            <div className="type-grid">
              {TYPE_CARDS.map((t) => {
                const Icon = t.icon;
                return (
                  <button key={t.id} className={cls('type-card', `tone-${t.tone}`, form.type === t.id && 'active')} onClick={() => chooseType(t.id)}>
                    <span className="type-icon"><Icon size={20} /></span>
                    <strong>{t.label}</strong>
                    <small>{t.desc}</small>
                    {form.type === t.id && <CheckCircle2 size={16} className="type-check" />}
                  </button>
                );
              })}
            </div>

            <div className="studio-step"><span>02</span><div><h3>告诉文案喵写什么</h3><p>描述越具体，生成的内容越贴近你的预期</p></div></div>
            <div className="form-grid">
              <div className="form-row full">
                <label>内容主题 <em>*</em></label>
                <input className="input" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="例如：双旦送礼不踩雷、银河小夜灯晚安仪式感、开学季手账攻略" />
              </div>
              <div className="form-row">
                <label>关联商品</label>
                <select className="select" value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value, topic: form.topic || products.find((p) => String(p.id) === e.target.value)?.name || '' })}>
                  <option value="">不关联商品</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} · ¥{p.price}</option>)}
                </select>
              </div>
              <div className="form-row">
                <label>发布渠道</label>
                <select className="select" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                  {CHANNELS.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-row">
                <label>语气风格</label>
                <div className="tone-chips">
                  {TONES.map((t) => <button key={t} className={cls('tone-chip', form.tone === t && 'active')} onClick={() => setForm({ ...form, tone: t })}>{t}</button>)}
                </div>
              </div>
              <div className="form-row">
                <label>补充要求（选填）</label>
                <input className="input" value={form.extra} onChange={(e) => setForm({ ...form, extra: e.target.value })} placeholder="例如：突出学生党、加入价格利益点、结尾引导评论" />
              </div>
            </div>
            <button className="btn btn-ai btn-lg generate-btn" onClick={generate} disabled={generating}>
              {generating ? <><RefreshCw size={18} className="spin" /> 文案喵正在创作…</> : <><Sparkles size={18} /> 开始 AI 创作</>}
            </button>
            <div className="form-tip">小星会结合商品卖点、渠道语境与当前节日热点生成，结果可自由编辑。</div>
          </div>

          <div className="card studio-result">
            <div className="studio-result-head">
              <div><h3><Wand2 size={17} /> 创作结果</h3><p>可在线编辑标题、正文与标签，再保存或排期</p></div>
              {draft && <Badge tone={draft.engine === 'llm' ? 'mint' : 'violet'} dot>{draft.engine === 'llm' ? '大模型创作' : '文案喵 · 本地引擎'}</Badge>}
            </div>
            {!draft && !generating && (
              <div className="studio-empty">
                <Mascot size={150} float />
                <h4>你的下一款爆款内容，从这里开始</h4>
                <p>选择左侧的内容类型，填入主题，文案喵会为你生成一条完整可用的内容。</p>
                <div className="studio-empty-points">
                  <span><CheckCircle2 size={14} /> 贴合渠道语境</span>
                  <span><CheckCircle2 size={14} /> 自动关联商品卖点</span>
                  <span><CheckCircle2 size={14} /> 支持一键排期发布</span>
                </div>
              </div>
            )}
            {generating && (
              <div className="studio-generating">
                <Mascot size={110} mood="think" float />
                <div className="gen-lines"><i /><i /><i /><i /></div>
                <h4>文案喵正在奋笔疾书…</h4>
                <p>正在分析主题、组织卖点与渠道表达，通常只需要 2-5 秒</p>
              </div>
            )}
            {draft && !generating && (
              <div className="draft-editor">
                <div className="draft-meta">
                  <Badge tone="pink">{CONTENT_TYPE_LABEL[draft.type]}</Badge>
                  <span className="channel-pill"><i style={{ background: channelColor(draft.channel) }} />{draft.channel}</span>
                  {product && <span className="linked-prod"><img src={product.image} alt="" />{product.name}</span>}
                </div>
                <input className="draft-title-input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="内容标题" />
                <div className="draft-excerpt">{draft.excerpt}</div>
                <textarea className="draft-body" rows={16} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                <div className="draft-tags">{(draft.tags || []).map((t: string, i: number) => <span key={i}>#{t}</span>)}</div>
                <div className="draft-actions">
                  <div className="schedule-input"><CalendarClock size={15} /><input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} /></div>
                  <div className="draft-btns">
                    <button className="btn btn-ghost btn-sm" onClick={generate} disabled={saving}><RefreshCw size={14} /> 换一版</button>
                    <button className="btn btn-soft btn-sm" onClick={() => saveDraft('draft')} disabled={saving}><Save size={14} /> 保存草稿</button>
                    <button className="btn btn-soft btn-sm" onClick={() => saveDraft('published')} disabled={saving}><Send size={14} /> 直接发布</button>
                    <button className="btn btn-primary btn-sm" onClick={() => saveDraft('scheduled')} disabled={saving}><CalendarClock size={14} /> 保存并排期</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'library' && (
        <div className="card library-card">
          <div className="library-toolbar">
            <SearchInput value={search} onChange={setSearch} placeholder="搜索标题或正文内容…" />
            <div className="filter-pills">
              {[{ v: '', l: '全部', n: summary.total }, { v: 'draft', l: '草稿', n: summary.draft }, { v: 'scheduled', l: '已排期', n: summary.scheduled }, { v: 'published', l: '已发布', n: summary.published }].map((f) => (
                <button key={f.v} className={cls('filter-pill', statusFilter === f.v && 'active')} onClick={() => setStatusFilter(f.v)}>{f.l}<span>{f.n ?? 0}</span></button>
              ))}
            </div>
            <select className="select select-sm" value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)}>
              <option value="">全部渠道</option>
              {(data.channels || []).map((c: string) => <option key={c}>{c}</option>)}
            </select>
          </div>
          {loading ? <div className="page-loading small"><Spinner size={20} label="加载内容库…" /></div> : filtered.length === 0 ? (
            <EmptyState icon={<FileText size={26} />} title="没有找到内容" desc="调整筛选条件，或去 AI 创作台生成一条新内容" action={<button className="btn btn-primary btn-sm" onClick={() => setTab('studio')}><Sparkles size={14} /> 去创作</button>} />
          ) : (
            <div className="table-wrap">
              <table className="data-table content-table">
                <thead><tr><th>内容</th><th>类型</th><th>渠道</th><th>状态</th><th>排期时间</th><th>操作</th></tr></thead>
                <tbody>
                  {filtered.map((c: any) => (
                    <tr key={c.id} onClick={() => setPreview(c)}>
                      <td>
                        <div className="content-cell">
                          <span className="content-thumb" style={{ background: c.cover ? `url(${c.cover}) center/cover` : 'linear-gradient(135deg,#f2a81d,#b85c38)' }}>{!c.cover && <FileText size={16} />}</span>
                          <div><strong>{c.title}</strong><small>{c.excerpt || c.body?.slice(0, 42)}</small></div>
                        </div>
                      </td>
                      <td><Badge tone="violet">{CONTENT_TYPE_LABEL[c.type] || c.type}</Badge></td>
                      <td><span className="channel-pill"><i style={{ background: channelColor(c.channel) }} />{c.channel}</span></td>
                      <td><Badge tone={STATUS_TONE[c.status]} dot>{CONTENT_STATUS[c.status]?.label || c.status}</Badge></td>
                      <td className="muted">{c.scheduled_at ? fmtDateTime(c.scheduled_at) : '—'}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="row-actions">
                          <button className="icon-btn soft" title="预览" onClick={() => setPreview(c)}><Eye size={15} /></button>
                          <button className="icon-btn soft" title="编辑" onClick={() => openEdit(c)}><Pencil size={15} /></button>
                          <button className="icon-btn soft" title={c.status === 'published' ? '下线为草稿' : '立即发布'} onClick={() => togglePublish(c)}>{c.status === 'published' ? <RefreshCw size={15} /> : <Send size={15} />}</button>
                          <button className="icon-btn soft danger" title="删除" onClick={() => removeContent(c)}><Trash2 size={15} /></button>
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

      {tab === 'calendar' && (
        <div className="card calendar-card">
          <div className="calendar-head">
            <div className="calendar-title">
              <button className="icon-btn soft" onClick={() => setMonthOffset((m) => m - 1)}><ChevronLeft size={17} /></button>
              <h3>{cal.label}</h3>
              <button className="icon-btn soft" onClick={() => setMonthOffset((m) => m + 1)}><ChevronRight size={17} /></button>
              {!cal.isCurrent && <button className="btn btn-ghost btn-sm" onClick={() => setMonthOffset(0)}>回到本月</button>}
            </div>
            <div className="calendar-legend">
              {Object.entries(CHANNEL_COLORS).slice(0, 6).map(([name, color]) => <span key={name}><i style={{ background: color }} />{name}</span>)}
            </div>
          </div>
          <div className="calendar-grid">
            {['周一', '周二', '周三', '周四', '周五', '周六', '周日'].map((d) => <div key={d} className="cal-dow">{d}</div>)}
            {cal.cells.map((cell, i) => {
              const isToday = cell?.date === dateStr(new Date());
              return cell ? (
                <div key={i} className={cls('cal-cell', isToday && 'today')}>
                  <div className="cal-day"><span>{cell.day}</span>{isToday && <em>今天</em>}</div>
                  <div className="cal-items">
                    {cell.items.slice(0, 3).map((c: any) => (
                      <button key={c.id} className={cls('cal-item', `st-${c.status}`)} style={{ background: `${channelColor(c.channel)}14`, borderColor: `${channelColor(c.channel)}44`, color: '#1b1d22' }} onClick={() => setPreview(c)} title={c.title}>
                        <i style={{ background: channelColor(c.channel) }} /><span>{c.title}</span>
                      </button>
                    ))}
                    {cell.items.length > 3 && <small className="cal-more">还有 {cell.items.length - 3} 条…</small>}
                  </div>
                </div>
              ) : <div key={i} className="cal-cell empty" />;
            })}
          </div>
        </div>
      )}

      {/* 预览弹窗 */}
      <Modal open={!!preview} onClose={() => setPreview(null)} title="内容预览" subtitle={preview ? `${CONTENT_TYPE_LABEL[preview.type] || preview.type} · ${preview.channel}` : ''} size="lg"
        footer={preview && (
          <>
            <button className="btn btn-ghost" onClick={() => setPreview(null)}>关闭</button>
            <button className="btn btn-soft" onClick={() => { openEdit(preview); setPreview(null); }}><Pencil size={15} /> 编辑内容</button>
            <button className="btn btn-primary" onClick={() => { togglePublish(preview); setPreview(null); }}>{preview.status === 'published' ? '下线为草稿' : '立即发布'}</button>
          </>
        )}>
        {preview && (
          <div className="content-preview">
            {preview.cover && <div className="preview-cover" style={{ backgroundImage: `url(${preview.cover})` }} />}
            <div className="preview-meta">
              <Badge tone={STATUS_TONE[preview.status]} dot>{CONTENT_STATUS[preview.status]?.label}</Badge>
              <span className="channel-pill"><i style={{ background: channelColor(preview.channel) }} />{preview.channel}</span>
              {preview.scheduled_at && <span className="muted"><Clock size={13} /> 排期 {fmtDateTime(preview.scheduled_at)}</span>}
              {preview.product_name && <span className="muted">关联商品：{preview.product_name}</span>}
            </div>
            <h2>{preview.title}</h2>
            {preview.excerpt && <p className="preview-excerpt">{preview.excerpt}</p>}
            <div className="preview-body">{preview.body}</div>
            <div className="preview-tags">{(preview.tags || []).map((t: string, i: number) => <span key={i}>#{t}</span>)}</div>
            <div className="preview-foot">最后更新：{fmtDateTime(preview.updated_at)} · 创建于 {timeAgo(preview.created_at)}</div>
          </div>
        )}
      </Modal>

      {/* 新建 / 编辑弹窗 */}
      <Modal open={!!editItem} onClose={() => setEditItem(null)} title={editItem?.id ? '编辑内容' : '新建内容'} subtitle={editItem?.id ? '修改后将同步到内容库与发布日历' : '手动创建一条内容草稿'} size="lg"
        footer={<><button className="btn btn-ghost" onClick={() => setEditItem(null)}>取消</button><button className="btn btn-primary" onClick={editItem?.id ? saveEdit : createManual} disabled={savingEdit}>{savingEdit ? <Spinner size={15} label="保存中…" /> : <><Save size={15} /> 保存</>}</button></>}>
        <div className="form-grid">
          <div className="form-row full"><label>标题 <em>*</em></label><input className="input" value={editForm.title || ''} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} placeholder="输入内容标题" /></div>
          <div className="form-row"><label>内容类型</label><select className="select" value={editForm.type} onChange={(e) => setEditForm({ ...editForm, type: e.target.value })}>{Object.entries(CONTENT_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="form-row"><label>发布渠道</label><select className="select" value={editForm.channel} onChange={(e) => setEditForm({ ...editForm, channel: e.target.value })}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="form-row"><label>状态</label><select className="select" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}><option value="draft">草稿</option><option value="scheduled">已排期</option><option value="published">已发布</option></select></div>
          <div className="form-row"><label>排期时间</label><input className="input" type="datetime-local" value={editForm.scheduled_at || ''} onChange={(e) => setEditForm({ ...editForm, scheduled_at: e.target.value })} /></div>
          <div className="form-row"><label>关联商品</label><select className="select" value={editForm.product_id || ''} onChange={(e) => setEditForm({ ...editForm, product_id: e.target.value })}><option value="">不关联</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="form-row"><label>标签（逗号分隔）</label><input className="input" value={editForm.tags || ''} onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })} placeholder="种草，双旦，送礼" /></div>
          <div className="form-row full"><label>摘要</label><input className="input" value={editForm.excerpt || ''} onChange={(e) => setEditForm({ ...editForm, excerpt: e.target.value })} placeholder="一句话摘要" /></div>
          <div className="form-row full"><label>正文</label><textarea className="textarea" rows={12} value={editForm.body || ''} onChange={(e) => setEditForm({ ...editForm, body: e.target.value })} placeholder="支持换行与 emoji…" /></div>
        </div>
      </Modal>
    </div>
  );
}
