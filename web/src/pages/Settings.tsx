import React, { useEffect, useMemo, useState } from 'react';
import {
  Settings as SettingsIcon, Cpu, Clapperboard, Users, ScrollText, Sparkles, Save, RefreshCw, CheckCircle2,
  XCircle, KeyRound, Eye, EyeOff, Trash2, Pencil, Plus, ShieldCheck, Zap, Store, Bot, Film, Cloud, Server,
  AlertTriangle, Clock, ExternalLink, Info,
} from 'lucide-react';
import { get, post, put, del } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, Tabs, Modal, Spinner, Toggle, Avatar, EmptyState } from '../components/ui';
import { timeAgo, fmtDateTime, AVATAR_COLORS, cls } from '../lib';

const PRESETS = [
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { name: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  { name: 'Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  { name: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
  { name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'deepseek-ai/DeepSeek-V3' },
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
];
const ROLES = ['超级管理员', '运营主管', '运营专员', '内容编辑', '视频剪辑', '客服专员', '仓储专员', '数据分析师'];
const DEPTS = ['运营部', '内容部', '视频部', '客服部', '商品部', '数据部'];

export default function Settings() {
  const { refreshKey, bumpRefresh, toast, confirm } = useApp();
  const [tab, setTab] = useState<'ai' | 'video' | 'store' | 'logs'>('ai');
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showKey, setShowKey] = useState(false);

  const [aiForm, setAiForm] = useState<any>({ provider: 'local', baseUrl: '', apiKey: '', model: '', temperature: 0.6, systemPrompt: '' });
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTest, setAiTest] = useState<any>(null);

  const [videoForm, setVideoForm] = useState<any>({ provider: 'local', jimeng: { apiKey: '', baseUrl: '', model: '' }, vidu: { apiKey: '', baseUrl: '', model: '' } });
  const [savingVideo, setSavingVideo] = useState(false);
  const [testingVideo, setTestingVideo] = useState<string>('');
  const [videoTest, setVideoTest] = useState<Record<string, any>>({});
  const [showVideoKey, setShowVideoKey] = useState<Record<string, boolean>>({});

  const [storeForm, setStoreForm] = useState<any>({ name: '', slogan: '', serviceAutoReply: true });
  const [savingStore, setSavingStore] = useState(false);

  const [members, setMembers] = useState<any[]>([]);
  const [memberEdit, setMemberEdit] = useState<any>(null);
  const [memberForm, setMemberForm] = useState<any>({ name: '', role: '运营专员', department: '运营部', email: '', status: 'active' });
  const [savingMember, setSavingMember] = useState(false);

  const [logs, setLogs] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const applySettings = (s: any) => {
    setSettings(s);
    setAiForm({ provider: s.ai?.provider || 'local', baseUrl: s.ai?.baseUrl || '', apiKey: '', model: s.ai?.model || '', temperature: s.ai?.temperature ?? 0.6, systemPrompt: s.ai?.systemPrompt || '' });
    setVideoForm({
      provider: s.video?.provider || 'local',
      jimeng: { apiKey: '', baseUrl: s.video?.jimeng?.baseUrl || '', model: s.video?.jimeng?.model || '' },
      vidu: { apiKey: '', baseUrl: s.video?.vidu?.baseUrl || '', model: s.video?.vidu?.model || '' },
    });
    setStoreForm({ name: s.store?.name || '', slogan: s.store?.slogan || '', serviceAutoReply: s.store?.serviceAutoReply !== false });
  };

  const load = async () => {
    try {
      const [s, t] = await Promise.all([get('/settings'), get('/team')]);
      applySettings(s);
      setMembers(t.members || []);
    } catch (e: any) { toast(e.message || '加载设置失败', 'error'); }
    finally { setLoading(false); }
  };
  const loadLogs = async () => {
    setLogsLoading(true);
    try { const d = await get('/audit-logs?limit=80'); setLogs(d.logs || []); }
    catch (e: any) { toast(e.message || '加载日志失败', 'error'); }
    finally { setLogsLoading(false); }
  };
  useEffect(() => { load(); }, [refreshKey]);
  useEffect(() => { if (tab === 'logs') loadLogs(); }, [tab, refreshKey]);

  /* ---------------- AI ---------------- */
  const saveAi = async () => {
    if (aiForm.provider === 'openai' && !aiForm.baseUrl.trim()) { toast('请填写大模型接口地址（Base URL）', 'warning'); return; }
    if (aiForm.provider === 'openai' && !aiForm.model.trim()) { toast('请填写模型名称', 'warning'); return; }
    setSavingAi(true);
    try {
      const payload: any = { provider: aiForm.provider, baseUrl: aiForm.baseUrl.trim(), model: aiForm.model.trim(), temperature: Number(aiForm.temperature), systemPrompt: aiForm.systemPrompt };
      if (aiForm.apiKey.trim()) payload.apiKey = aiForm.apiKey.trim();
      const r = await put('/settings', { ai: payload });
      applySettings({ ...settings, ...r });
      setAiTest(null);
      toast(r.llmReady ? `大模型已接入：${r.engine}` : '配置已保存，当前使用本地智能引擎', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSavingAi(false); }
  };

  const testAi = async () => {
    setTestingAi(true);
    setAiTest(null);
    try {
      const r = await post('/settings/test-ai', { provider: aiForm.provider, baseUrl: aiForm.baseUrl.trim(), model: aiForm.model.trim(), apiKey: aiForm.apiKey.trim() });
      setAiTest(r);
      toast(r.ok ? '连接测试成功' : (r.message || '连接测试未通过'), r.ok ? 'success' : 'warning');
    } catch (e: any) { setAiTest({ ok: false, message: e.message || '测试失败' }); toast(e.message || '测试失败', 'error'); }
    finally { setTestingAi(false); }
  };

  const clearAiKey = async () => {
    if (!(await confirm('确定清除已保存的大模型 API Key 吗？清除后将自动使用本地智能引擎。'))) return;
    try {
      const r = await put('/settings', { ai: { clearKey: true, provider: 'local' } });
      applySettings({ ...settings, ...r });
      toast('API Key 已清除，已切换回本地智能引擎', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '操作失败', 'error'); }
  };

  const useLocal = async () => {
    try {
      const r = await put('/settings', { ai: { provider: 'local' } });
      applySettings({ ...settings, ...r });
      toast('已切换为本地智能引擎（无需 API Key，全部功能可用）', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '切换失败', 'error'); }
  };

  /* ---------------- 视频渲染 ---------------- */
  const saveVideo = async () => {
    setSavingVideo(true);
    try {
      const payload: any = { provider: videoForm.provider, jimeng: { baseUrl: videoForm.jimeng.baseUrl.trim(), model: videoForm.jimeng.model.trim() }, vidu: { baseUrl: videoForm.vidu.baseUrl.trim(), model: videoForm.vidu.model.trim() } };
      if (videoForm.jimeng.apiKey.trim()) payload.jimeng.apiKey = videoForm.jimeng.apiKey.trim();
      if (videoForm.vidu.apiKey.trim()) payload.vidu.apiKey = videoForm.vidu.apiKey.trim();
      const r = await put('/settings', { video: payload });
      applySettings({ ...settings, ...r });
      toast('视频渲染配置已保存', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSavingVideo(false); }
  };

  const testVideo = async (provider: string) => {
    setTestingVideo(provider);
    try {
      const r = await post('/video-providers/test', { provider });
      setVideoTest((t) => ({ ...t, [provider]: r }));
      toast(r.ok ? `${provider === 'local' ? '本地引擎' : provider === 'jimeng' ? '即梦 AI' : 'Vidu'} 检查通过` : (r.message || '检查未通过'), r.ok ? 'success' : 'warning');
    } catch (e: any) { setVideoTest((t) => ({ ...t, [provider]: { ok: false, message: e.message || '测试失败' } })); toast(e.message || '测试失败', 'error'); }
    finally { setTestingVideo(''); }
  };

  const clearVideoKey = async (provider: 'jimeng' | 'vidu') => {
    if (!(await confirm(`确定清除 ${provider === 'jimeng' ? '即梦 AI' : 'Vidu'} 的 API Key 吗？`))) return;
    try {
      const r = await put('/settings', { video: { [provider]: { clearKey: true } } });
      applySettings({ ...settings, ...r });
      toast('API Key 已清除', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '操作失败', 'error'); }
  };

  /* ---------------- 店铺与团队 ---------------- */
  const saveStore = async () => {
    if (!storeForm.name.trim()) { toast('请填写店铺名称', 'warning'); return; }
    setSavingStore(true);
    try {
      const r = await put('/settings', { store: { name: storeForm.name.trim(), slogan: storeForm.slogan.trim(), serviceAutoReply: !!storeForm.serviceAutoReply } });
      applySettings({ ...settings, ...r });
      toast('店铺设置已保存', 'success');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSavingStore(false); }
  };

  const openMemberCreate = () => { setMemberEdit({ id: null }); setMemberForm({ name: '', role: '运营专员', department: '运营部', email: '', status: 'active' }); };
  const openMemberEdit = (m: any) => { setMemberEdit(m); setMemberForm({ name: m.name, role: m.role, department: m.department, email: m.email || '', status: m.status || 'active' }); };
  const saveMember = async () => {
    if (!memberForm.name.trim()) { toast('请填写成员姓名', 'warning'); return; }
    setSavingMember(true);
    try {
      if (memberEdit?.id) { await put(`/team/${memberEdit.id}`, memberForm); toast('成员信息已更新', 'success'); }
      else { await post('/team', memberForm); toast('成员已添加', 'success'); }
      setMemberEdit(null);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSavingMember(false); }
  };
  const removeMember = async (m: any) => {
    if (!(await confirm(`确定将「${m.name}」移出团队吗？`))) return;
    try { await del(`/team/${m.id}`); toast('成员已移除', 'success'); bumpRefresh(); }
    catch (e: any) { toast(e.message || '操作失败', 'error'); }
  };

  const providers = settings?.videoProviders || [];
  const engineLabel = settings?.llmReady ? settings?.engine : '本地智能引擎';
  const logActors = useMemo(() => [...new Set(logs.map((l) => l.actor).filter(Boolean))], [logs]);

  if (loading && !settings) return <div className="page-loading"><Spinner size={22} label="加载系统设置…" /></div>;

  return (
    <div className="settings-page">
      <PageHeader
        title="团队与设置"
        subtitle="配置大模型与视频渲染引擎、店铺信息与团队成员，所有关键操作都会记录在审计日志中。"
        icon={<SettingsIcon size={24} />}
        badge={<Badge tone={settings?.llmReady ? 'mint' : 'violet'} dot>{settings?.llmReady ? `大模型已接入 · ${engineLabel}` : '本地智能引擎运行中'}</Badge>}
      />

      <Tabs
        value={tab} onChange={setTab}
        tabs={[
          { value: 'ai', label: 'AI 引擎', icon: <Cpu size={15} /> },
          { value: 'video', label: '视频渲染', icon: <Clapperboard size={15} /> },
          { value: 'store', label: '店铺与团队', icon: <Store size={15} />, count: members.length },
          { value: 'logs', label: '审计日志', icon: <ScrollText size={15} /> },
        ]}
      />

      {tab === 'ai' && (
        <div className="settings-layout">
          <div className="card pad settings-block">
            <div className="side-card-head">
              <h4><Bot size={17} /> 当前 AI 引擎</h4>
              <Badge tone={settings?.llmReady ? 'mint' : 'violet'} dot>{settings?.llmReady ? '大模型 Function Calling' : '本地智能引擎'}</Badge>
            </div>
            <div className="engine-cards">
              <button className={cls('engine-card', aiForm.provider === 'local' && 'active')} onClick={() => setAiForm({ ...aiForm, provider: 'local' })}>
                <span className="engine-card-ico violet"><Server size={20} /></span>
                <div><strong>本地智能引擎</strong><small>开箱即用 · 无需 API Key</small><p>内置规则规划器与模板生成，支持 20 个业务工具的自主调用，所有功能离线可用、零成本。</p></div>
                {aiForm.provider === 'local' && <CheckCircle2 size={18} className="engine-check" />}
              </button>
              <button className={cls('engine-card', aiForm.provider === 'openai' && 'active')} onClick={() => setAiForm({ ...aiForm, provider: 'openai' })}>
                <span className="engine-card-ico mint"><Sparkles size={20} /></span>
                <div><strong>OpenAI 兼容大模型</strong><small>Function Calling · 自主决策</small><p>接入 DeepSeek、通义千问、Kimi、智谱、硅基流动、OpenAI 等任意兼容接口，小星将用大模型自主规划并调用全部业务工具；失败自动降级本地引擎。</p></div>
                {aiForm.provider === 'openai' && <CheckCircle2 size={18} className="engine-check" />}
              </button>
            </div>
            <div className="settings-note"><Info size={14} /> 当前生效引擎：<b>{engineLabel}</b>{settings?.llmReady ? '（大模型已配置，正在使用）' : '（未配置大模型 Key，或已手动选择本地引擎）'}。保存后立即生效，无需重启服务。</div>
          </div>

          {aiForm.provider === 'openai' && (
            <div className="card pad settings-block">
              <div className="side-card-head">
                <h4><KeyRound size={17} /> 大模型接口配置</h4>
                <div className="preset-chips">
                  {PRESETS.map((p) => (
                    <button key={p.name} className={cls('preset-chip', aiForm.baseUrl === p.baseUrl && 'active')} onClick={() => setAiForm({ ...aiForm, provider: 'openai', baseUrl: p.baseUrl, model: p.model })}>{p.name}</button>
                  ))}
                </div>
              </div>
              <div className="form-grid">
                <div className="form-row full"><label>接口地址 Base URL <em>*</em></label><input className="input" value={aiForm.baseUrl} onChange={(e) => setAiForm({ ...aiForm, baseUrl: e.target.value })} placeholder="https://api.deepseek.com/v1" /></div>
                <div className="form-row"><label>模型名称 Model <em>*</em></label><input className="input" value={aiForm.model} onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })} placeholder="deepseek-chat" /></div>
                <div className="form-row">
                  <label>API Key {settings?.ai?.hasKey && <Badge tone="mint">已保存</Badge>}</label>
                  <div className="key-input">
                    <input className="input" type={showKey ? 'text' : 'password'} value={aiForm.apiKey} onChange={(e) => setAiForm({ ...aiForm, apiKey: e.target.value })} placeholder={settings?.ai?.hasKey ? '已保存密钥，留空表示不修改' : 'sk-…'} autoComplete="off" />
                    <button type="button" className="icon-btn" onClick={() => setShowKey((v) => !v)} title={showKey ? '隐藏' : '显示'}>{showKey ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                  </div>
                  <div className="field-hint">密钥仅保存在本机数据库，接口返回时会自动脱敏。</div>
                </div>
                <div className="form-row full">
                  <label>创意温度 <b className="range-val">{Number(aiForm.temperature).toFixed(1)}</b></label>
                  <input className="range" type="range" min="0" max="1.5" step="0.1" value={aiForm.temperature} onChange={(e) => setAiForm({ ...aiForm, temperature: e.target.value })} />
                  <div className="field-hint">越低越稳定严谨，越高越有创意；推荐 0.6 左右。</div>
                </div>
                <div className="form-row full"><label>系统提示词 System Prompt</label><textarea className="textarea" rows={3} value={aiForm.systemPrompt} onChange={(e) => setAiForm({ ...aiForm, systemPrompt: e.target.value })} placeholder="定义小星的角色、语气与工作准则" /></div>
              </div>
              {aiTest && (
                <div className={cls('test-result', aiTest.ok ? 'ok' : 'fail')}>
                  {aiTest.ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <div><strong>{aiTest.ok ? '连接测试成功' : '连接测试未通过'}</strong><p>{aiTest.message}{aiTest.model ? ` · 模型 ${aiTest.model}` : ''}</p></div>
                </div>
              )}
              <div className="settings-actions">
                {settings?.ai?.hasKey && <button className="btn btn-danger-soft" onClick={clearAiKey}><Trash2 size={15} /> 清除已保存 Key</button>}
                <span className="spacer" />
                <button className="btn btn-soft" onClick={testAi} disabled={testingAi || !aiForm.baseUrl.trim()}>
                  {testingAi ? <><RefreshCw size={15} className="spin" /> 测试中…</> : <><Zap size={15} /> 测试连接</>}
                </button>
                <button className="btn btn-primary" onClick={saveAi} disabled={savingAi}>{savingAi ? <><RefreshCw size={15} className="spin" /> 保存中…</> : <><Save size={15} /> 保存并启用大模型</>}</button>
              </div>
            </div>
          )}

          {aiForm.provider === 'local' && (
            <div className="card pad settings-block">
              <div className="side-card-head"><h4><Server size={17} /> 本地智能引擎说明</h4><Badge tone="violet">零配置可用</Badge></div>
              <div className="engine-about">
                <div className="engine-about-item"><span><Sparkles size={16} /></span><div><strong>自主规划与工具调用</strong><p>理解你的自然语言目标，自动拆解步骤并依次调用 20 个业务工具：活动策划、内容生成、视频分镜与渲染、商品上下架、补货任务、客服回复、数据洞察、页面跳转等。</p></div></div>
                <div className="engine-about-item"><span><ShieldCheck size={16} /></span><div><strong>写操作真实执行</strong><p>所有创建、修改、删除操作都会真实写入数据库并记录审计日志，和配置大模型后的行为一致。</p></div></div>
                <div className="engine-about-item"><span><Cloud size={16} /></span><div><strong>随时升级为大模型</strong><p>在上方选择「OpenAI 兼容大模型」并填入 API Key，即可切换为真实大模型自主决策；若调用失败会自动降级到本地引擎，不中断业务。</p></div></div>
              </div>
              {settings?.ai?.hasKey && (
                <div className="settings-actions">
                  <span className="spacer" />
                  <button className="btn btn-soft" onClick={() => setAiForm({ ...aiForm, provider: 'openai' })}><Sparkles size={15} /> 已保存 Key，切换到已配置的大模型</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'video' && (
        <div className="settings-layout">
          <div className="card pad settings-block">
            <div className="side-card-head">
              <h4><Clapperboard size={17} /> 默认渲染引擎</h4>
              <Badge tone={settings?.ffmpeg ? 'mint' : 'rose'} dot>{settings?.ffmpeg ? 'FFmpeg 可用' : '未检测到 FFmpeg'}</Badge>
            </div>
            <div className="provider-cards">
              {providers.map((p: any) => (
                <button key={p.id} className={cls('provider-card', videoForm.provider === p.id && 'active')} onClick={() => setVideoForm({ ...videoForm, provider: p.id })}>
                  <div className="provider-card-top">
                    <span className={cls('provider-ico', p.id === 'local' ? 'violet' : p.id === 'jimeng' ? 'pink' : 'sky')}>{p.id === 'local' ? <Film size={20} /> : <Cloud size={20} />}</span>
                    <div className="provider-name"><strong>{p.name}</strong><Badge tone={p.ready ? 'mint' : 'amber'}>{p.ready ? '就绪' : '待配置'}</Badge></div>
                    {videoForm.provider === p.id && <CheckCircle2 size={18} className="engine-check" />}
                  </div>
                  <p>{p.desc}</p>
                  <div className="provider-meta"><span className="mini-chip">{p.badge}</span>{(p.models || []).map((m: string) => <span key={m} className="mini-chip">{m}</span>)}</div>
                  <small>{p.note}</small>
                </button>
              ))}
            </div>
            <div className="settings-actions">
              <button className="btn btn-soft" onClick={() => testVideo(videoForm.provider)} disabled={testingVideo === videoForm.provider}>
                {testingVideo === videoForm.provider ? <><RefreshCw size={15} className="spin" /> 检查中…</> : <><Zap size={15} /> 检查当前引擎</>}
              </button>
              <button className="btn btn-primary" onClick={saveVideo} disabled={savingVideo}>{savingVideo ? <><RefreshCw size={15} className="spin" /> 保存中…</> : <><Save size={15} /> 保存视频配置</>}</button>
            </div>
            {videoTest[videoForm.provider] && (
              <div className={cls('test-result', videoTest[videoForm.provider].ok ? 'ok' : 'fail')}>
                {videoTest[videoForm.provider].ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                <div><strong>{videoTest[videoForm.provider].ok ? '检查通过' : '检查未通过'}</strong><p>{videoTest[videoForm.provider].message}</p></div>
              </div>
            )}
          </div>

          {(['jimeng', 'vidu'] as const).map((key) => {
            const meta = key === 'jimeng' ? { name: '即梦 AI（火山方舟）', hint: '在火山引擎方舟控制台创建推理接入点或使用官方模型 ID，填入 API Key 即可调用 Seedance 视频生成。', url: 'https://console.volcengine.com/ark' } : { name: 'Vidu（生数科技）', hint: '在 Vidu 开放平台申请 API Key，支持文生视频与任务查询，生成结果会自动下载并入库素材中心。', url: 'https://platform.vidu.cn' };
            const cfg = videoForm[key];
            const pub = settings?.video?.[key] || {};
            return (
              <div key={key} className="card pad settings-block">
                <div className="side-card-head">
                  <h4><Cloud size={17} /> {meta.name} 配置</h4>
                  <Badge tone={pub.hasKey ? 'mint' : 'amber'} dot>{pub.hasKey ? 'API Key 已保存' : '未配置 API Key'}</Badge>
                </div>
                <div className="form-grid">
                  <div className="form-row full"><label>API Key {pub.hasKey && <Badge tone="mint">已保存</Badge>}</label>
                    <div className="key-input">
                      <input className="input" type={showVideoKey[key] ? 'text' : 'password'} value={cfg.apiKey} onChange={(e) => setVideoForm({ ...videoForm, [key]: { ...cfg, apiKey: e.target.value } })} placeholder={pub.hasKey ? '已保存密钥，留空表示不修改' : '请输入 API Key'} autoComplete="off" />
                      <button type="button" className="icon-btn" onClick={() => setShowVideoKey((s) => ({ ...s, [key]: !s[key] }))} title={showVideoKey[key] ? '隐藏' : '显示'}>{showVideoKey[key] ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                    </div>
                  </div>
                  <div className="form-row"><label>接口地址 Base URL</label><input className="input" value={cfg.baseUrl} onChange={(e) => setVideoForm({ ...videoForm, [key]: { ...cfg, baseUrl: e.target.value } })} /></div>
                  <div className="form-row"><label>模型 Model</label><input className="input" value={cfg.model} onChange={(e) => setVideoForm({ ...videoForm, [key]: { ...cfg, model: e.target.value } })} /></div>
                </div>
                <div className="settings-note"><Info size={14} /> {meta.hint} <a className="link-btn" href={meta.url} target="_blank" rel="noreferrer">前往控制台 <ExternalLink size={12} /></a></div>
                {videoTest[key] && (
                  <div className={cls('test-result', videoTest[key].ok ? 'ok' : 'fail')}>
                    {videoTest[key].ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                    <div><strong>{videoTest[key].ok ? '检查通过' : '检查未通过'}</strong><p>{videoTest[key].message}</p></div>
                  </div>
                )}
                <div className="settings-actions">
                  {pub.hasKey && <button className="btn btn-danger-soft" onClick={() => clearVideoKey(key)}><Trash2 size={15} /> 清除 Key</button>}
                  <span className="spacer" />
                  <button className="btn btn-soft" onClick={() => testVideo(key)} disabled={testingVideo === key}>
                    {testingVideo === key ? <><RefreshCw size={15} className="spin" /> 检查中…</> : <><Zap size={15} /> 测试 {key === 'jimeng' ? '即梦' : 'Vidu'}</>}
                  </button>
                  <button className="btn btn-primary" onClick={saveVideo} disabled={savingVideo}><Save size={15} /> 保存视频配置</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'store' && (
        <div className="settings-layout">
          <div className="card pad settings-block">
            <div className="side-card-head"><h4><Store size={17} /> 店铺信息</h4><Badge tone="pink">展示在驾驶舱与手机遥控端</Badge></div>
            <div className="form-grid">
              <div className="form-row"><label>店铺名称 <em>*</em></label><input className="input" value={storeForm.name} onChange={(e) => setStoreForm({ ...storeForm, name: e.target.value })} /></div>
              <div className="form-row"><label>品牌口号</label><input className="input" value={storeForm.slogan} onChange={(e) => setStoreForm({ ...storeForm, slogan: e.target.value })} /></div>
              <div className="form-row full">
                <label>智能客服自动回复</label>
                <div className="toggle-row">
                  <Toggle checked={!!storeForm.serviceAutoReply} onChange={(v: boolean) => setStoreForm({ ...storeForm, serviceAutoReply: v })} label="智能客服自动回复" />
                  <span>{storeForm.serviceAutoReply ? '开启：客户发来消息后，客服兔会自动生成并发送回复（负面情绪自动转人工）' : '关闭：客户消息仅记录，等待人工回复'}</span>
                </div>
              </div>
            </div>
            <div className="settings-actions">
              <span className="spacer" />
              <button className="btn btn-primary" onClick={saveStore} disabled={savingStore}>{savingStore ? <><RefreshCw size={15} className="spin" /> 保存中…</> : <><Save size={15} /> 保存店铺设置</>}</button>
            </div>
          </div>

          <div className="card pad settings-block">
            <div className="side-card-head">
              <h4><Users size={17} /> 团队成员 <span className="muted-sm">共 {members.length} 人</span></h4>
              <button className="btn btn-primary btn-sm" onClick={openMemberCreate}><Plus size={14} /> 添加成员</button>
            </div>
            {members.length === 0 ? <EmptyState icon={<Users size={24} />} title="还没有团队成员" action={<button className="btn btn-primary btn-sm" onClick={openMemberCreate}><Plus size={14} /> 添加成员</button>} /> : (
              <div className="member-grid">
                {members.map((m: any) => (
                  <div key={m.id} className="member-card">
                    <Avatar name={m.name} color={m.avatar_color || '#a8680a'} size={42} />
                    <div className="member-main">
                      <div className="member-name"><strong>{m.name}</strong><Badge tone={m.status === 'active' ? 'mint' : 'amber'} dot>{m.status === 'active' ? '在线' : '请假'}</Badge></div>
                      <small>{m.role} · {m.department}</small>
                      <em>{m.email || '未填写邮箱'}</em>
                    </div>
                    <div className="member-actions">
                      <button className="icon-btn soft" title="编辑" onClick={() => openMemberEdit(m)}><Pencil size={15} /></button>
                      <button className="icon-btn soft danger" title="移除" onClick={() => removeMember(m)}><Trash2 size={15} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="card pad settings-block">
          <div className="side-card-head">
            <h4><ScrollText size={17} /> 审计日志 <span className="muted-sm">最近 {logs.length} 条 · 记录所有人工与 AI / 手机遥控操作</span></h4>
            <button className="btn btn-soft btn-sm" onClick={loadLogs} disabled={logsLoading}><RefreshCw size={14} className={logsLoading ? 'spin' : ''} /> 刷新日志</button>
          </div>
          {logsLoading && logs.length === 0 ? <div className="page-loading small"><Spinner size={18} label="加载日志…" /></div> : logs.length === 0 ? <EmptyState icon={<ScrollText size={24} />} title="暂无审计日志" /> : (
            <div className="table-wrap">
              <table className="data-table log-table">
                <thead><tr><th>时间</th><th>操作人</th><th>动作</th><th>对象</th><th>详情</th></tr></thead>
                <tbody>
                  {logs.map((l: any) => (
                    <tr key={l.id}>
                      <td className="muted nowrap">{fmtDateTime(l.created_at)}</td>
                      <td><span className={cls('log-actor', l.actor === '小星' ? 'ai' : l.actor === '手机遥控' ? 'mobile' : '')}>{l.actor === '小星' ? <Sparkles size={12} /> : l.actor === '手机遥控' ? <Zap size={12} /> : null}{l.actor}</span></td>
                      <td><Badge tone={/删除|清除|移除/.test(l.action) ? 'rose' : /AI|智能|自动|手机|渲染/.test(l.action) ? 'violet' : 'sky'}>{l.action}</Badge></td>
                      <td><strong>{l.target || '—'}</strong></td>
                      <td className="muted log-detail">{l.detail || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="settings-note"><Info size={14} /> 操作人包括当前管理员「林小星」、AI 总控「小星」与「手机遥控」，共 {logActors.length} 个来源。</div>
        </div>
      )}

      {/* 团队成员编辑 */}
      <Modal
        open={!!memberEdit} onClose={() => setMemberEdit(null)} size="md" title={memberEdit?.id ? '编辑团队成员' : '添加团队成员'}
        footer={<><button className="btn btn-ghost" onClick={() => setMemberEdit(null)}>取消</button><button className="btn btn-primary" onClick={saveMember} disabled={savingMember}>{savingMember ? '保存中…' : '保存成员'}</button></>}
      >
        <div className="form-grid">
          <div className="form-row"><label>姓名 <em>*</em></label><input className="input" value={memberForm.name} onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })} placeholder="例如：桃桃" /></div>
          <div className="form-row"><label>角色</label>
            <select className="select" value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
          </div>
          <div className="form-row"><label>部门</label>
            <select className="select" value={memberForm.department} onChange={(e) => setMemberForm({ ...memberForm, department: e.target.value })}>{DEPTS.map((d) => <option key={d}>{d}</option>)}</select>
          </div>
          <div className="form-row"><label>状态</label>
            <select className="select" value={memberForm.status} onChange={(e) => setMemberForm({ ...memberForm, status: e.target.value })}>
              <option value="active">在线</option><option value="away">请假 / 离开</option>
            </select>
          </div>
          <div className="form-row full"><label>邮箱</label><input className="input" type="email" value={memberForm.email} onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })} placeholder="name@starmoe.com" /></div>
        </div>
      </Modal>
    </div>
  );
}
