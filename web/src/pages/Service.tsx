import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessagesSquare, Plus, Sparkles, Send, Bot, UserRound, CheckCircle2, XCircle, Trash2, RefreshCw, BookOpen,
  Pencil, Search, MessageCircle, Clock, Headphones, Database, ThumbsUp, HelpCircle, ShieldCheck, Power, Eye,
} from 'lucide-react';
import { get, post, put, patch, del } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, SearchInput, EmptyState, Modal, Tabs, Spinner, Toggle, Avatar } from '../components/ui';
import { CONV_STATUS, SENTIMENT, fmtDateTime, fmtTime, timeAgo, channelColor, cls } from '../lib';

const CHANNELS = ['小红书', '抖音', '天猫', '私域', '拼多多', '视频号'];
const KB_CATS = ['物流发货', '售后退款', '优惠活动', '商品咨询', '发票问题', '礼物包装', '会员积分', '其他'];
const KB_CAT_TONE: Record<string, string> = { 物流发货: 'sky', 售后退款: 'rose', 优惠活动: 'amber', 商品咨询: 'violet', 发票问题: 'mint', 礼物包装: 'pink', 会员积分: 'mint', 其他: 'neutral' };

export default function Service() {
  const { refreshKey, bumpRefresh, toast, confirm, openAgent } = useApp();
  const [tab, setTab] = useState<'desk' | 'kb'>('desk');
  const [data, setData] = useState<any>({ conversations: [], summary: {} });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // 会话
  const [activeId, setActiveId] = useState<number | null>(null);
  const [thread, setThread] = useState<any>({ conversation: null, messages: [], matchedKb: null, suggestions: [] });
  const [threadLoading, setThreadLoading] = useState(false);
  const [input, setInput] = useState('');
  const [identity, setIdentity] = useState<'agent' | 'customer'>('agent');
  const [sending, setSending] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // 新建会话
  const [newOpen, setNewOpen] = useState(false);
  const [newForm, setNewForm] = useState<any>({ customer_name: '', channel: '小红书', message: '' });
  const [creating, setCreating] = useState(false);

  // 知识库
  const [kbData, setKbData] = useState<any>({ kb: [], categories: [], totalHits: 0 });
  const [kbSearch, setKbSearch] = useState('');
  const [kbCat, setKbCat] = useState('');
  const [kbEdit, setKbEdit] = useState<any>(null);
  const [kbForm, setKbForm] = useState<any>({ question: '', answer: '', category: '其他', enabled: true });
  const [kbSaving, setKbSaving] = useState(false);

  const load = async () => {
    try {
      const [c, k] = await Promise.all([get('/conversations'), get('/kb')]);
      setData(c);
      setKbData(k);
    } catch (e: any) { toast(e.message || '加载失败', 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [refreshKey]);

  const filtered = useMemo(() => {
    let rows = data.conversations || [];
    if (statusFilter) rows = rows.filter((c: any) => c.status === statusFilter);
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      rows = rows.filter((c: any) => c.customer_name.toLowerCase().includes(s) || (c.last_message || '').toLowerCase().includes(s));
    }
    return rows;
  }, [data.conversations, statusFilter, search]);

  const loadThread = async (id: number, silent = false) => {
    if (!silent) setThreadLoading(true);
    try {
      const t = await get(`/conversations/${id}/messages`);
      setThread(t);
      setTimeout(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; }, 40);
    } catch (e: any) { toast(e.message || '加载会话失败', 'error'); }
    finally { setThreadLoading(false); }
  };

  const openConv = (c: any) => {
    setActiveId(c.id);
    setInput('');
    setThread({ conversation: c, messages: [], matchedKb: null, suggestions: [] });
    loadThread(c.id);
  };

  // 首次自动选中第一个会话
  useEffect(() => {
    if (activeId || loading || tab !== 'desk') return;
    if (filtered.length) openConv(filtered[0]);
  }, [loading, filtered.length, tab]);

  // 刷新后同步当前会话
  useEffect(() => {
    if (activeId && !loading) loadThread(activeId, true);
  }, [refreshKey]);

  const send = async () => {
    const content = input.trim();
    if (!content) { toast('请输入消息内容', 'warning'); return; }
    if (!activeId) { toast('请先选择一个会话', 'warning'); return; }
    setSending(true);
    try {
      const r = await post(`/conversations/${activeId}/messages`, { content, role: identity, autoReply: true });
      setInput('');
      setThread((t: any) => ({ ...t, conversation: r.conversation, messages: r.messages }));
      setTimeout(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; }, 40);
      if (identity === 'customer') toast(r.autoReply ? '客户消息已发送，AI 已自动回复' : '客户消息已发送', 'success');
      else toast('回复已发送', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '发送失败', 'error'); }
    finally { setSending(false); }
  };

  const aiReply = async () => {
    if (!activeId) return;
    setAiLoading(true);
    try {
      const r = await post(`/conversations/${activeId}/ai-reply`);
      setThread((t: any) => ({ ...t, conversation: r.conversation, messages: r.messages }));
      setTimeout(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; }, 40);
      const rep = r.replies?.[0];
      toast(rep?.engine === 'llm' ? '大模型已生成并发送回复' : rep?.matchedKb ? `已命中知识库「${rep.matchedKb.question.slice(0, 14)}…」并回复` : '客服兔已生成并发送回复', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || 'AI 回复失败', 'error'); }
    finally { setAiLoading(false); }
  };

  const setConvStatus = async (status: string) => {
    if (!activeId) return;
    try {
      await patch(`/conversations/${activeId}`, { status });
      toast(status === 'human' ? '已转接人工客服' : status === 'ai' ? '已交回 AI 自动接待' : '会话已结束', 'success');
      loadThread(activeId, true);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '操作失败', 'error'); }
  };

  const removeConv = async (c: any) => {
    if (!(await confirm(`确定删除与「${c.customer_name}」的会话及全部消息吗？`))) return;
    try {
      await del(`/conversations/${c.id}`);
      toast('会话已删除', 'success');
      if (activeId === c.id) { setActiveId(null); setThread({ conversation: null, messages: [], matchedKb: null, suggestions: [] }); }
      bumpRefresh();
    } catch (e: any) { toast(e.message || '删除失败', 'error'); }
  };

  const createConv = async () => {
    if (!newForm.customer_name.trim()) { toast('请填写客户昵称', 'warning'); return; }
    setCreating(true);
    try {
      const r = await post('/conversations', { ...newForm, customer_name: newForm.customer_name.trim(), message: newForm.message.trim() });
      toast(r.autoReply ? '会话已创建，AI 已自动接待并回复' : '会话已创建', 'success');
      setNewOpen(false);
      setNewForm({ customer_name: '', channel: '小红书', message: '' });
      bumpRefresh();
      setActiveId(r.conversation.id);
      setThread({ conversation: r.conversation, messages: [], matchedKb: null, suggestions: [] });
      loadThread(r.conversation.id);
    } catch (e: any) { toast(e.message || '创建失败', 'error'); }
    finally { setCreating(false); }
  };

  // 知识库
  const filteredKb = useMemo(() => {
    let rows = kbData.kb || [];
    if (kbCat) rows = rows.filter((k: any) => k.category === kbCat);
    if (kbSearch.trim()) {
      const s = kbSearch.trim().toLowerCase();
      rows = rows.filter((k: any) => k.question.toLowerCase().includes(s) || k.answer.toLowerCase().includes(s));
    }
    return rows;
  }, [kbData.kb, kbCat, kbSearch]);

  const openKbCreate = () => { setKbEdit({ id: null }); setKbForm({ question: '', answer: '', category: '其他', enabled: true }); };
  const openKbEdit = (k: any) => { setKbEdit(k); setKbForm({ question: k.question, answer: k.answer, category: k.category || '其他', enabled: !!k.enabled }); };
  const saveKb = async () => {
    if (!kbForm.question.trim() || !kbForm.answer.trim()) { toast('请填写问题和答案', 'warning'); return; }
    setKbSaving(true);
    try {
      if (kbEdit?.id) { await put(`/kb/${kbEdit.id}`, kbForm); toast('知识库条目已更新', 'success'); }
      else { await post('/kb', kbForm); toast('知识库条目已添加', 'success'); }
      setKbEdit(null);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setKbSaving(false); }
  };
  const toggleKb = async (k: any) => {
    try {
      await put(`/kb/${k.id}`, { question: k.question, answer: k.answer, category: k.category, enabled: !k.enabled });
      toast(!k.enabled ? '已启用该条目' : '已停用该条目', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '操作失败', 'error'); }
  };
  const removeKb = async (k: any) => {
    if (!(await confirm(`确定删除知识库条目「${k.question}」吗？`))) return;
    try {
      await del(`/kb/${k.id}`);
      toast('知识库条目已删除', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '删除失败', 'error'); }
  };

  const summary = data.summary || {};
  const conv = thread.conversation;
  const liveConv = conv ? (data.conversations || []).find((c: any) => c.id === conv.id) || conv : null;

  return (
    <div className="service-page">
      <PageHeader
        title="智能客服"
        subtitle="客服兔 7×24 小时自动接待：识别意图与情绪、命中知识库回复，负面情绪自动转人工；支持人工接管与模拟客户对话。"
        icon={<MessagesSquare size={24} />}
        actions={
          <>
            <button className="btn btn-soft" onClick={() => openAgent('处理未读客服消息，并总结客户最关心的问题')}><Sparkles size={16} /> 让小星处理未读</button>
            <button className="btn btn-primary" onClick={() => setNewOpen(true)}><Plus size={16} /> 新建会话</button>
          </>
        }
      />

      <div className="mini-stats">
        <div className="mini-stat"><span className="mini-stat-ico violet"><MessageCircle size={18} /></span><div><small>全部会话</small><strong>{summary.total ?? 0}</strong><em>未读消息 {summary.unread ?? 0} 条</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico mint"><Bot size={18} /></span><div><small>AI 自动接待</small><strong>{summary.ai ?? 0}</strong><em>自动回复 + 知识库命中</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico rose"><Headphones size={18} /></span><div><small>人工处理中</small><strong>{summary.human ?? 0}</strong><em>负面情绪或客户要求转人工</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico amber"><Database size={18} /></span><div><small>知识库</small><strong>{kbData.kb?.length ?? 0}</strong><em>累计命中 {kbData.totalHits ?? 0} 次</em></div></div>
      </div>

      <Tabs
        value={tab} onChange={setTab}
        tabs={[
          { value: 'desk', label: '客服工作台', icon: <MessagesSquare size={15} />, count: summary.total },
          { value: 'kb', label: '知识库管理', icon: <BookOpen size={15} />, count: kbData.kb?.length },
        ]}
      />

      {tab === 'desk' && (
        <div className="service-layout">
          <aside className="card conv-panel">
            <div className="conv-toolbar">
              <SearchInput value={search} onChange={setSearch} placeholder="搜索客户或消息…" />
              <div className="filter-pills">
                {[{ v: '', l: '全部', n: summary.total }, { v: 'ai', l: 'AI 接待', n: summary.ai }, { v: 'human', l: '人工', n: summary.human }, { v: 'closed', l: '已结束', n: summary.closed }].map((f) => (
                  <button key={f.v} className={cls('filter-pill', statusFilter === f.v && 'active')} onClick={() => setStatusFilter(f.v)}>{f.l}<span>{f.n ?? 0}</span></button>
                ))}
              </div>
            </div>
            <div className="conv-list">
              {loading && <div className="side-loading"><Spinner size={16} label="加载会话…" /></div>}
              {!loading && filtered.length === 0 && <EmptyState icon={<MessagesSquare size={24} />} title="没有会话" desc="调整筛选条件，或新建一个会话" />}
              {filtered.map((c: any) => {
                const st = CONV_STATUS[c.status] || CONV_STATUS.ai;
                return (
                  <button key={c.id} className={cls('conv-item', activeId === c.id && 'active')} onClick={() => openConv(c)}>
                    <Avatar name={c.customer_name} color={c.avatar_color || '#a8680a'} size={38} />
                    <div className="conv-main">
                      <div className="conv-top"><strong>{c.customer_name}</strong><small>{timeAgo(c.last_message_at)}</small></div>
                      <div className="conv-bottom">
                        <span className="conv-last">{c.last_role === 'agent' ? '客服：' : ''}{c.last_message || '暂无消息'}</span>
                        {c.unread > 0 && <span className="conv-unread">{c.unread > 99 ? '99+' : c.unread}</span>}
                      </div>
                      <div className="conv-tags">
                        <Badge tone={st.tone} dot>{st.label}</Badge>
                        <span className="conv-intent">{c.intent || '其他咨询'}</span>
                        <span className="channel-dot" style={{ background: channelColor(c.channel) }} title={c.channel} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="card chat-panel">
            {!activeId || !liveConv ? (
              <div className="chat-empty">
                <MessagesSquare size={30} />
                <h4>选择左侧会话开始接待</h4>
                <p>或点击右上角「新建会话」，输入客户消息体验 AI 自动接待。</p>
              </div>
            ) : (
              <>
                <div className="chat-head">
                  <div className="chat-head-left">
                    <Avatar name={liveConv.customer_name} color={liveConv.avatar_color || '#a8680a'} size={40} />
                    <div>
                      <div className="chat-head-name">
                        <strong>{liveConv.customer_name}</strong>
                        <Badge tone={(CONV_STATUS[liveConv.status] || CONV_STATUS.ai).tone} dot>{(CONV_STATUS[liveConv.status] || CONV_STATUS.ai).label}</Badge>
                        <Badge tone="violet">{liveConv.intent || '其他咨询'}</Badge>
                        {liveConv.sentiment && <Badge tone={SENTIMENT[liveConv.sentiment]?.tone || 'neutral'}>{SENTIMENT[liveConv.sentiment]?.emoji} {SENTIMENT[liveConv.sentiment]?.label}</Badge>}
                      </div>
                      <small><span className="channel-pill"><i style={{ background: channelColor(liveConv.channel) }} />{liveConv.channel}</span> 会话 #{liveConv.id} · 创建于 {fmtDateTime(liveConv.created_at)}</small>
                    </div>
                  </div>
                  <div className="chat-head-actions">
                    <button className="btn btn-ai btn-sm" onClick={aiReply} disabled={aiLoading}>
                      {aiLoading ? <><RefreshCw size={14} className="spin" /> 客服兔回复中…</> : <><Sparkles size={14} /> AI 回复</>}
                    </button>
                    {liveConv.status !== 'human' ? (
                      <button className="btn btn-soft btn-sm" onClick={() => setConvStatus('human')}><Headphones size={14} /> 转人工</button>
                    ) : (
                      <button className="btn btn-soft btn-sm" onClick={() => setConvStatus('ai')}><Bot size={14} /> 交回 AI</button>
                    )}
                    {liveConv.status !== 'closed' && <button className="btn btn-ghost btn-sm" onClick={() => setConvStatus('closed')}><CheckCircle2 size={14} /> 结束会话</button>}
                    <button className="icon-btn soft danger" title="删除会话" onClick={() => removeConv(liveConv)}><Trash2 size={15} /></button>
                  </div>
                </div>

                <div className="chat-scroll" ref={scrollRef}>
                  {threadLoading && <div className="page-loading small"><Spinner size={18} label="加载消息…" /></div>}
                  {!threadLoading && thread.messages.length === 0 && <div className="chat-no-msg">还没有消息，发送第一条消息开始对话吧</div>}
                  {thread.messages.map((m: any) => {
                    if (m.role === 'system') return <div key={m.id} className="msg-system"><ShieldCheck size={12} /> {m.content} · {fmtTime(m.created_at)}</div>;
                    const isCustomer = m.role === 'customer';
                    return (
                      <div key={m.id} className={cls('msg-row', isCustomer ? 'customer' : 'agent')}>
                        <span className={cls('msg-avatar', isCustomer ? 'cust' : 'bot')}>{isCustomer ? <UserRound size={16} /> : <Bot size={16} />}</span>
                        <div className="msg-bubble-wrap">
                          <div className="msg-bubble">{m.content}</div>
                          <small className="msg-time">{isCustomer ? liveConv.customer_name : '星次元客服'} · {fmtTime(m.created_at)}</small>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {(thread.matchedKb || (thread.suggestions || []).length > 0) && (
                  <div className="chat-suggest">
                    {thread.matchedKb && (
                      <div className="suggest-matched"><Sparkles size={13} /> 命中知识库：<strong>{thread.matchedKb.question}</strong><span>{thread.matchedKb.category}</span></div>
                    )}
                    <div className="suggest-chips">
                      {(thread.suggestions || []).slice(0, 3).map((s: any) => (
                        <button key={s.id} className="suggest-chip" title={s.answer} onClick={() => { setInput(s.answer); setIdentity('agent'); }}>
                          <BookOpen size={12} /> {s.question}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="composer chat-composer">
                  <div className="composer-identity">
                    <button className={cls('id-chip', identity === 'agent' && 'active')} onClick={() => setIdentity('agent')}><Headphones size={13} /> 以客服身份回复</button>
                    <button className={cls('id-chip', identity === 'customer' && 'active')} onClick={() => setIdentity('customer')}><UserRound size={13} /> 模拟客户消息</button>
                    <span className="composer-hint">{identity === 'customer' ? '发送后会触发 AI 自动接待回复' : 'Enter 发送 · Shift+Enter 换行'}</span>
                  </div>
                  <div className="composer-box">
                    <textarea
                      value={input} onChange={(e) => setInput(e.target.value)} rows={2}
                      placeholder={identity === 'customer' ? '输入一条客户消息，例如：请问双旦活动什么时候发货？' : '输入客服回复内容，或点击上方知识库建议快速填入…'}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                    />
                    <button className="btn btn-primary send-btn" onClick={send} disabled={sending || !input.trim()}>
                      {sending ? <RefreshCw size={15} className="spin" /> : <Send size={15} />} 发送
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {tab === 'kb' && (
        <div className="card library-card">
          <div className="library-toolbar">
            <SearchInput value={kbSearch} onChange={setKbSearch} placeholder="搜索知识库问题或答案…" />
            <div className="filter-pills">
              <button className={cls('filter-pill', kbCat === '' && 'active')} onClick={() => setKbCat('')}>全部<span>{kbData.kb?.length || 0}</span></button>
              {(kbData.categories || []).map((c: string) => (
                <button key={c} className={cls('filter-pill', kbCat === c && 'active')} onClick={() => setKbCat(c)}>{c}<span>{(kbData.kb || []).filter((k: any) => k.category === c).length}</span></button>
              ))}
            </div>
            <button className="btn btn-primary btn-sm" onClick={openKbCreate}><Plus size={14} /> 新增知识库条目</button>
          </div>
          {filteredKb.length === 0 ? (
            <EmptyState icon={<BookOpen size={26} />} title="没有找到知识库条目" desc="新增一条常见问题与标准答案，AI 客服会自动检索使用" action={<button className="btn btn-primary btn-sm" onClick={openKbCreate}><Plus size={14} /> 新增条目</button>} />
          ) : (
            <div className="kb-list">
              {filteredKb.map((k: any) => (
                <div key={k.id} className={cls('kb-item', !k.enabled && 'disabled')}>
                  <div className="kb-item-main">
                    <div className="kb-item-top">
                      <Badge tone={KB_CAT_TONE[k.category] || 'violet'}>{k.category}</Badge>
                      <strong>{k.question}</strong>
                      <span className="kb-hits"><Eye size={12} /> 命中 {k.hits} 次</span>
                    </div>
                    <p>{k.answer}</p>
                  </div>
                  <div className="kb-item-actions">
                    <span className="kb-toggle"><Toggle checked={!!k.enabled} onChange={() => toggleKb(k)} label="启用知识库条目" /><small>{k.enabled ? '已启用' : '已停用'}</small></span>
                    <button className="icon-btn soft" title="编辑" onClick={() => openKbEdit(k)}><Pencil size={15} /></button>
                    <button className="icon-btn soft danger" title="删除" onClick={() => removeKb(k)}><Trash2 size={15} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 新建会话 */}
      <Modal
        open={newOpen} onClose={() => setNewOpen(false)} size="md" title="新建客服会话"
        subtitle="输入客户昵称和第一条消息，AI 客服会立即自动接待（可在设置中关闭自动回复）"
        footer={<><button className="btn btn-ghost" onClick={() => setNewOpen(false)}>取消</button><button className="btn btn-primary" onClick={createConv} disabled={creating}>{creating ? <><RefreshCw size={15} className="spin" /> 创建中…</> : <><Plus size={15} /> 创建会话</>}</button></>}
      >
        <div className="form-grid">
          <div className="form-row"><label>客户昵称 <em>*</em></label><input className="input" value={newForm.customer_name} onChange={(e) => setNewForm({ ...newForm, customer_name: e.target.value })} placeholder="例如：草莓味的猫" /></div>
          <div className="form-row"><label>来源渠道</label>
            <select className="select" value={newForm.channel} onChange={(e) => setNewForm({ ...newForm, channel: e.target.value })}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <div className="form-row full"><label>客户第一条消息（选填）</label><textarea className="textarea" rows={3} value={newForm.message} onChange={(e) => setNewForm({ ...newForm, message: e.target.value })} placeholder="例如：我买的星星猫抱枕掉毛有点严重，想申请退款怎么办？" /></div>
        </div>
      </Modal>

      {/* 知识库编辑 */}
      <Modal
        open={!!kbEdit} onClose={() => setKbEdit(null)} size="md" title={kbEdit?.id ? '编辑知识库条目' : '新增知识库条目'}
        subtitle="AI 客服会根据客户问题匹配最相关的知识库答案进行回复"
        footer={<><button className="btn btn-ghost" onClick={() => setKbEdit(null)}>取消</button><button className="btn btn-primary" onClick={saveKb} disabled={kbSaving}>{kbSaving ? '保存中…' : '保存条目'}</button></>}
      >
        <div className="form-grid">
          <div className="form-row full"><label>客户问题 <em>*</em></label><input className="input" value={kbForm.question} onChange={(e) => setKbForm({ ...kbForm, question: e.target.value })} placeholder="例如：双旦活动什么时候发货？" /></div>
          <div className="form-row"><label>问题分类</label>
            <select className="select" value={kbForm.category} onChange={(e) => setKbForm({ ...kbForm, category: e.target.value })}>{KB_CATS.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <div className="form-row"><label>启用状态</label>
            <div className="toggle-row"><Toggle checked={!!kbForm.enabled} onChange={(v: boolean) => setKbForm({ ...kbForm, enabled: v })} /><span>{kbForm.enabled ? '启用（AI 可检索）' : '停用'}</span></div>
          </div>
          <div className="form-row full"><label>标准答案 <em>*</em></label><textarea className="textarea" rows={5} value={kbForm.answer} onChange={(e) => setKbForm({ ...kbForm, answer: e.target.value })} placeholder="写出客服可以直接发送给客户的完整、友好答案" /></div>
        </div>
      </Modal>
    </div>
  );
}
