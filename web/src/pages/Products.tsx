import React, { useEffect, useMemo, useState } from 'react';
import {
  Package, Plus, Sparkles, Pencil, Trash2, ArrowUp, ArrowDown, RefreshCw, Wand2, Boxes, AlertTriangle,
  CheckCircle2, TrendingUp, Wallet, X, Eye, Tag, Check,
} from 'lucide-react';
import { get, post, put, patch, del } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, SearchInput, EmptyState, Modal, Spinner } from '../components/ui';
import { PRODUCT_STATUS, money, num, cls } from '../lib';

const EMPTY_FORM = { name: '', sku: '', category: '生活百货', price: '', cost: '', stock: 100, status: 'draft', image: '/uploads/seed/plush.png', tags: '', description: '', rating: 4.8 };
const IMAGE_OPTIONS = ['plush', 'mug', 'notebook', 'lamp', 'snack', 'tote', 'mirror', 'pens', 'squishy', 'headphones'];

export default function Products() {
  const { refreshKey, bumpRefresh, toast, confirm, openAgent } = useApp();
  const [data, setData] = useState<any>({ products: [], categories: [], summary: {} });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  // 编辑 / 新建
  const [editItem, setEditItem] = useState<any>(null);
  const [form, setForm] = useState<any>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // AI 选品
  const [aiOpen, setAiOpen] = useState(false);
  const [aiForm, setAiForm] = useState<any>({ category: '全部', budget: 60, count: 3 });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<any>(null);

  const load = async () => {
    try {
      const d = await get('/products');
      setData(d);
    } catch (e: any) { toast(e.message || '加载失败', 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [refreshKey]);

  const filtered = useMemo(() => {
    let rows = data.products || [];
    if (status) rows = rows.filter((p: any) => p.status === status);
    if (category) rows = rows.filter((p: any) => p.category === category);
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      rows = rows.filter((p: any) => p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || (p.tags || []).some((t: string) => t.toLowerCase().includes(s)));
    }
    return rows;
  }, [data.products, status, category, search]);

  const summary = data.summary || {};
  const allChecked = filtered.length > 0 && filtered.every((p: any) => selected.includes(p.id));
  const toggleAll = () => {
    if (allChecked) setSelected((prev) => prev.filter((id) => !filtered.some((p: any) => p.id === id)));
    else setSelected((prev) => [...new Set([...prev, ...filtered.map((p: any) => p.id)])]);
  };
  const toggleOne = (id: number) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleStatus = async (p: any) => {
    const next = p.status === 'on' ? 'off' : 'on';
    try {
      await patch(`/products/${p.id}/status`, { status: next });
      toast(next === 'on' ? `「${p.name}」已上架` : `「${p.name}」已下架`, 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '操作失败', 'error'); }
  };

  const bulkStatus = async (next: string) => {
    if (!selected.length) return;
    setBusy(true);
    try {
      const r = await post('/products/bulk-status', { ids: selected, status: next });
      toast(`已批量${next === 'on' ? '上架' : '下架'} ${r.updated} 个商品`, 'success');
      setSelected([]);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '批量操作失败', 'error'); }
    finally { setBusy(false); }
  };

  const bulkDelete = async () => {
    if (!selected.length) return;
    if (!(await confirm(`确定删除选中的 ${selected.length} 个商品吗？删除后无法恢复。`))) return;
    setBusy(true);
    try {
      const r = await post('/products/bulk-delete', { ids: selected });
      toast(`已删除 ${r.deleted} 个商品`, 'success');
      setSelected([]);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '批量删除失败', 'error'); }
    finally { setBusy(false); }
  };

  const removeOne = async (p: any) => {
    if (!(await confirm(`确定删除商品「${p.name}」吗？删除后无法恢复。`))) return;
    try {
      await del(`/products/${p.id}`);
      toast('商品已删除', 'success');
      setSelected((prev) => prev.filter((id) => id !== p.id));
      bumpRefresh();
    } catch (e: any) { toast(e.message || '删除失败', 'error'); }
  };

  const openCreate = () => {
    setEditItem({ id: null });
    setForm({ ...EMPTY_FORM });
  };
  const openEdit = (p: any) => {
    setEditItem(p);
    setForm({
      name: p.name, sku: p.sku, category: p.category, price: p.price, cost: p.cost, stock: p.stock,
      status: p.status, image: p.image || '/uploads/seed/plush.png', tags: (p.tags || []).join('，'), description: p.description || '', rating: p.rating || 4.8,
    });
  };

  const save = async () => {
    if (!form.name.trim()) { toast('请填写商品名称', 'warning'); return; }
    if (form.price === '' || Number(form.price) < 0 || isNaN(Number(form.price))) { toast('请填写正确的售价', 'warning'); return; }
    setSaving(true);
    try {
      const payload = {
        ...form, price: Number(form.price), cost: Number(form.cost) || 0, stock: Number(form.stock) || 0, rating: Number(form.rating) || 4.8,
        tags: String(form.tags || '').split(/[,，]/).map((s) => s.trim()).filter(Boolean),
      };
      if (editItem?.id) { await put(`/products/${editItem.id}`, payload); toast('商品已更新', 'success'); }
      else { await post('/products', payload); toast('商品已创建', 'success'); }
      setEditItem(null);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSaving(false); }
  };

  const runAiPlan = async (createDrafts: boolean) => {
    setAiLoading(true);
    try {
      const r = await post('/products/ai-plan', { ...aiForm, budget: Number(aiForm.budget) || 60, count: Number(aiForm.count) || 3, create_drafts: createDrafts });
      setAiResult(r);
      if (createDrafts) {
        toast(`已把 ${r.created?.length || 0} 个选品方案创建为商品草稿`, 'success');
        bumpRefresh();
      }
    } catch (e: any) { toast(e.message || 'AI 选品失败', 'error'); }
    finally { setAiLoading(false); }
  };

  const openAi = () => { setAiOpen(true); setAiResult(null); setAiForm({ category: '全部', budget: 60, count: 3 }); };

  return (
    <div className="products-page">
      <PageHeader
        title="商品中心"
        subtitle="商品上下架、库存与选品策划一站管理；AI 可结合销售与库存数据给出新品建议并一键生成草稿。"
        icon={<Package size={24} />}
        actions={
          <>
            <button className="btn btn-soft" onClick={() => openAgent('帮我看看哪些商品需要补货，并整理成补货任务')}><Sparkles size={16} /> 让小星补货</button>
            <button className="btn btn-ai" onClick={openAi}><Wand2 size={16} /> AI 选品策划</button>
            <button className="btn btn-primary" onClick={openCreate}><Plus size={16} /> 新建商品</button>
          </>
        }
      />

      <div className="mini-stats">
        <div className="mini-stat"><span className="mini-stat-ico violet"><Boxes size={18} /></span><div><small>商品总数</small><strong>{summary.total ?? 0}</strong><em>在售 {summary.on ?? 0} · 下架 {summary.off ?? 0} · 草稿 {summary.draft ?? 0}</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico rose"><AlertTriangle size={18} /></span><div><small>低库存预警</small><strong>{summary.lowStock ?? 0}</strong><em>在售且库存低于 30 件</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico amber"><Wallet size={18} /></span><div><small>库存货值</small><strong>{money(summary.stockValue, true)}</strong><em>按售价估算</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico mint"><TrendingUp size={18} /></span><div><small>累计销量 / GMV</small><strong>{num(summary.totalSales)}</strong><em>近 30 天 {money(summary.totalGmv, true)}</em></div></div>
      </div>

      <div className="card library-card">
        <div className="library-toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="搜索商品名称、SKU 或标签…" />
          <div className="filter-pills">
            {[{ v: '', l: '全部', n: summary.total }, { v: 'on', l: '在售', n: summary.on }, { v: 'off', l: '已下架', n: summary.off }, { v: 'draft', l: '草稿', n: summary.draft }].map((f) => (
              <button key={f.v} className={cls('filter-pill', status === f.v && 'active')} onClick={() => setStatus(f.v)}>{f.l}<span>{f.n ?? 0}</span></button>
            ))}
          </div>
          <select className="select select-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">全部品类</option>
            {(data.categories || []).map((c: string) => <option key={c}>{c}</option>)}
          </select>
        </div>

        {selected.length > 0 && (
          <div className="bulk-bar">
            <span><Check size={15} /> 已选择 <b>{selected.length}</b> 个商品</span>
            <div className="bulk-actions">
              <button className="btn btn-soft btn-sm" disabled={busy} onClick={() => bulkStatus('on')}><ArrowUp size={14} /> 批量上架</button>
              <button className="btn btn-soft btn-sm" disabled={busy} onClick={() => bulkStatus('off')}><ArrowDown size={14} /> 批量下架</button>
              <button className="btn btn-danger-soft btn-sm" disabled={busy} onClick={bulkDelete}><Trash2 size={14} /> 批量删除</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelected([])}>取消选择</button>
            </div>
          </div>
        )}

        {loading ? <div className="page-loading small"><Spinner size={20} label="加载商品…" /></div> : filtered.length === 0 ? (
          <EmptyState icon={<Package size={26} />} title="没有找到商品" desc="调整筛选条件，或点击右上角新建商品" action={<button className="btn btn-primary btn-sm" onClick={openCreate}><Plus size={14} /> 新建商品</button>} />
        ) : (
          <div className="table-wrap">
            <table className="data-table product-table">
              <thead>
                <tr>
                  <th className="col-check"><input type="checkbox" className="checkbox" checked={allChecked} onChange={toggleAll} aria-label="全选" /></th>
                  <th>商品</th><th>品类</th><th>售价 / 成本</th><th>库存</th><th>销量</th><th>状态</th><th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p: any) => (
                  <tr key={p.id} className={cls(selected.includes(p.id) && 'row-selected')}>
                    <td className="col-check"><input type="checkbox" className="checkbox" checked={selected.includes(p.id)} onChange={() => toggleOne(p.id)} aria-label={`选择 ${p.name}`} /></td>
                    <td>
                      <div className="content-cell">
                        <span className="content-thumb product-thumb" style={{ background: `url(${p.image}) center/cover` }} />
                        <div>
                          <strong>{p.name}</strong>
                          <small>{p.sku} · {(p.tags || []).slice(0, 2).map((t: string) => `#${t}`).join(' ') || '暂无标签'}</small>
                        </div>
                      </div>
                    </td>
                    <td><Badge tone="violet">{p.category}</Badge></td>
                    <td><div className="price-cell"><strong>{money(p.price)}</strong><small>成本 {money(p.cost)}</small></div></td>
                    <td>
                      <div className={cls('stock-cell', p.stock < 30 && p.status === 'on' && 'low')}>
                        <strong>{p.stock}</strong>
                        {p.stock < 30 && p.status === 'on' && <small><AlertTriangle size={11} /> 偏低</small>}
                      </div>
                    </td>
                    <td><div className="price-cell"><strong>{num(p.sales)}</strong><small>{money(p.gmv, true)}</small></div></td>
                    <td><Badge tone={PRODUCT_STATUS[p.status]?.tone || 'neutral'} dot>{PRODUCT_STATUS[p.status]?.label || p.status}</Badge></td>
                    <td>
                      <div className="row-actions">
                        {p.status !== 'draft' ? (
                          <button className={cls('btn btn-sm', p.status === 'on' ? 'btn-ghost' : 'btn-primary')} onClick={() => toggleStatus(p)} title={p.status === 'on' ? '下架商品' : '上架商品'}>
                            {p.status === 'on' ? <><ArrowDown size={13} /> 下架</> : <><ArrowUp size={13} /> 上架</>}
                          </button>
                        ) : (
                          <button className="btn btn-primary btn-sm" onClick={() => toggleStatus(p)} title="草稿直接上架"><ArrowUp size={13} /> 上架</button>
                        )}
                        <button className="icon-btn soft" title="编辑" onClick={() => openEdit(p)}><Pencil size={15} /></button>
                        <button className="icon-btn soft danger" title="删除" onClick={() => removeOne(p)}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 新建 / 编辑商品 */}
      <Modal
        open={!!editItem} onClose={() => setEditItem(null)} size="lg"
        title={editItem?.id ? '编辑商品' : '新建商品'}
        subtitle={editItem?.id ? `商品 #${editItem.id} · ${editItem.sku}` : '填写基础信息后即可保存，草稿状态可稍后一键上架'}
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setEditItem(null)}>取消</button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? <><RefreshCw size={15} className="spin" /> 保存中…</> : '保存商品'}</button>
          </>
        }
      >
        <div className="form-grid">
          <div className="form-row full"><label>商品名称 <em>*</em></label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="例如：银河小夜灯" /></div>
          <div className="form-row"><label>SKU 编码</label><input className="input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="留空自动生成，如 XCY-000123" /></div>
          <div className="form-row"><label>品类</label><input className="input" list="prod-cats" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="例如：家居氛围" /><datalist id="prod-cats">{(data.categories || []).map((c: string) => <option key={c} value={c} />)}</datalist></div>
          <div className="form-row"><label>售价（元） <em>*</em></label><input className="input" type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="0.00" /></div>
          <div className="form-row"><label>成本（元）</label><input className="input" type="number" min="0" step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="0.00" /></div>
          <div className="form-row"><label>库存数量</label><input className="input" type="number" min="0" step="1" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} /></div>
          <div className="form-row"><label>状态</label>
            <select className="select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="draft">草稿</option><option value="on">在售</option><option value="off">已下架</option>
            </select>
          </div>
          <div className="form-row"><label>评分</label><input className="input" type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} /></div>
          <div className="form-row"><label>标签（逗号分隔）</label><input className="input" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="治愈, 夜灯, 送礼" /></div>
          <div className="form-row full">
            <label>商品主图</label>
            <div className="image-picker">
              {IMAGE_OPTIONS.map((k) => {
                const url = `/uploads/seed/${k}.png`;
                return (
                  <button key={k} type="button" className={cls('image-pick', form.image === url && 'active')} onClick={() => setForm({ ...form, image: url })}>
                    <img src={url} alt={k} />{form.image === url && <span className="image-pick-check"><CheckCircle2 size={14} /></span>}
                  </button>
                );
              })}
            </div>
            <div className="field-hint">选择一张商品插画作为主图，内容中心与视频工坊会自动引用。</div>
          </div>
          <div className="form-row full"><label>商品卖点 / 描述</label><textarea className="textarea" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="描述商品的核心卖点、使用场景与目标人群" /></div>
        </div>
      </Modal>

      {/* AI 选品策划 */}
      <Modal open={aiOpen} onClose={() => setAiOpen(false)} size="lg" title="AI 选品策划" subtitle="数据狐会结合品类趋势、客单价与库存结构，为你推荐值得上新的商品。">
        <div className="form-grid">
          <div className="form-row"><label>目标品类</label>
            <select className="select" value={aiForm.category} onChange={(e) => setAiForm({ ...aiForm, category: e.target.value })}>
              <option value="全部">全部品类（智能推荐）</option>
              {['家居氛围', '潮玩手办', '文具手账', '美妆个护', '服饰包袋', '数码配件', '生活百货', '零食盲盒'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="form-row"><label>预算上限（元）</label><input className="input" type="number" min="10" step="10" value={aiForm.budget} onChange={(e) => setAiForm({ ...aiForm, budget: e.target.value })} /></div>
          <div className="form-row"><label>推荐数量</label>
            <select className="select" value={aiForm.count} onChange={(e) => setAiForm({ ...aiForm, count: e.target.value })}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} 个</option>)}
            </select>
          </div>
          <div className="form-row form-row-btn">
            <label>&nbsp;</label>
            <button className="btn btn-ai" onClick={() => runAiPlan(false)} disabled={aiLoading}>
              {aiLoading ? <><RefreshCw size={15} className="spin" /> 数据狐正在选品…</> : <><Sparkles size={15} /> 生成选品方案</>}
            </button>
          </div>
        </div>

        {aiResult && (
          <div className="ai-ideas">
            <div className="ai-ideas-head">
              <div><h4><Wand2 size={16} /> 选品建议</h4><p>{aiResult.summary || aiResult.note || `共 ${aiResult.ideas?.length || 0} 个候选新品，可直接创建为商品草稿`}</p></div>
              <Badge tone={aiResult.engine === 'llm' ? 'mint' : 'violet'} dot>{aiResult.engine === 'llm' ? '大模型策划' : '数据狐 · 本地引擎'}</Badge>
            </div>
            <div className="ai-idea-list">
              {(aiResult.ideas || []).map((idea: any, i: number) => (
                <div key={i} className="ai-idea">
                  <span className="ai-idea-img" style={{ background: `url(${idea.image}) center/cover` }} />
                  <div className="ai-idea-main">
                    <div className="ai-idea-title"><strong>{idea.name}</strong><Badge tone="pink">{idea.category}</Badge><span className="ai-idea-price">{money(idea.price)}</span></div>
                    <p>{idea.reason}</p>
                    <div className="ai-idea-tags">
                      <span className="ai-tag"><Tag size={11} /> {idea.highlight}</span>
                      {(idea.tags || []).map((t: string) => <span key={t} className="mini-chip">#{t}</span>)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {aiResult.created?.length ? (
              <div className="ai-created">
                <CheckCircle2 size={16} /> 已创建 {aiResult.created.length} 个商品草稿：{aiResult.created.map((c: any) => c.name).join('、')}
                <button className="link-btn" onClick={() => { setAiOpen(false); setStatus('draft'); }}>查看草稿 <Eye size={13} /></button>
              </div>
            ) : (
              <div className="modal-footer-inline">
                <button className="btn btn-ghost btn-sm" onClick={() => setAiOpen(false)}>先不创建</button>
                <button className="btn btn-primary" onClick={() => runAiPlan(true)} disabled={aiLoading}>
                  {aiLoading ? <><RefreshCw size={15} className="spin" /> 创建中…</> : <><Plus size={15} /> 全部创建为商品草稿</>}
                </button>
              </div>
            )}
          </div>
        )}
        {!aiResult && !aiLoading && (
          <div className="ai-ideas-empty">
            <Sparkles size={22} />
            <p>选择品类和预算后点击「生成选品方案」，数据狐会给出新品名称、定价、成本、卖点与推荐理由。</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
