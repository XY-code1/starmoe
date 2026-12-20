import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clapperboard, Plus, Play, Pause, Sparkles, Save, Film, Trash2, ChevronUp, ChevronDown, Upload, Image as ImageIcon,
  Music, Wand2, ArrowLeft, RefreshCw, Download, CheckCircle2, XCircle, Loader2, Layers, MonitorPlay, Clock,
  ChevronRight, SlidersHorizontal, FileVideo, AlertTriangle, RotateCcw, Volume2, GripVertical,
} from 'lucide-react';
import { get, post, put, del, uploadFiles } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, EmptyState, Modal, Spinner, ProgressRing } from '../components/ui';
import Mascot from '../components/Mascot';
import {
  VIDEO_STYLES, VIDEO_THEMES, VIDEO_PROVIDER_LABEL, RATIO_LABEL, RENDER_STATUS, cls, fmtDateTime, timeAgo, bytes, parseDate,
} from '../lib';

const THEME_MAP: Record<string, any> = Object.fromEntries(VIDEO_THEMES.map((t) => [t.id, t]));
const STAGE_HEIGHT: Record<string, number> = { '9:16': 440, '16:9': 300, '1:1': 360, '4:3': 320 };

function newScene(style: string, materialUrl = '') {
  return { id: `sc-${Date.now()}-${Math.floor(Math.random() * 999)}`, title: '新的场景标题', subtitle: '在右侧修改副标题与画面素材', duration: 3, materialUrl, materialId: null, theme: style, motion: 'zoom-in' };
}

export default function Video() {
  const { refreshKey, bumpRefresh, toast, confirm } = useApp();
  const [projects, setProjects] = useState<any[]>([]);
  const [renders, setRenders] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [project, setProject] = useState<any>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeScene, setActiveScene] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [assetTab, setAssetTab] = useState<'image' | 'audio'>('image');
  const [assetSearch, setAssetSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [newOpen, setNewOpen] = useState(false);
  const [newForm, setNewForm] = useState<any>({ title: '', topic: '', ratio: '9:16', style: 'sakura', provider: 'local', product_id: '' });
  const [creating, setCreating] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [renderJob, setRenderJob] = useState<any>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const load = async () => {
    try {
      const d = await get('/videos');
      setProjects(d.projects || []);
      setRenders(d.renders || []);
      setProviders(d.providers || []);
    } catch (e: any) { toast(e.message || '加载失败', 'error'); }
    finally { setLoading(false); }
  };
  const loadAssets = async () => {
    try { const d = await get('/assets'); setAssets(d.assets || []); } catch { /* ignore */ }
  };
  useEffect(() => { load(); loadAssets(); get('/products').then((d) => setProducts(d.products || [])).catch(() => {}); }, [refreshKey]);

  const images = useMemo(() => assets.filter((a) => a.type === 'image'), [assets]);
  const audios = useMemo(() => assets.filter((a) => a.type === 'audio'), [assets]);
  const filteredImages = useMemo(() => images.filter((a) => !assetSearch || a.name.toLowerCase().includes(assetSearch.toLowerCase())), [images, assetSearch]);
  const filteredAudios = useMemo(() => audios.filter((a) => !assetSearch || a.name.toLowerCase().includes(assetSearch.toLowerCase())), [audios, assetSearch]);

  const openProject = async (id: number, silent = false) => {
    try {
      const d = await get(`/videos/${id}`);
      setSelectedId(id);
      setProject({ ...d.project, storyboard: (d.project.storyboard || []).map((s: any) => ({ ...s })) });
      setDirty(false);
      setActiveScene(0);
      setElapsed(0);
      setPlaying(false);
      loadAssets();
      if (!silent) window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) { toast(e.message || '打开项目失败', 'error'); }
  };

  const closeEditor = () => { setSelectedId(null); setProject(null); setDirty(false); setPlaying(false); };

  const updateProject = (patch: any) => { setProject((p: any) => ({ ...p, ...patch })); setDirty(true); };
  const updateScene = (patch: any) => {
    setProject((p: any) => {
      const sb = [...p.storyboard];
      sb[activeScene] = { ...sb[activeScene], ...patch };
      return { ...p, storyboard: sb };
    });
    setDirty(true);
  };

  const durations = useMemo(() => (project?.storyboard || []).map((s: any) => Math.max(1.5, Math.min(8, Number(s.duration) || 3))), [project]);
  const totalDuration = durations.reduce((a: number, b: number) => a + b, 0);
  const starts = useMemo(() => { const arr: number[] = []; let acc = 0; durations.forEach((d: number) => { arr.push(acc); acc += d; }); return arr; }, [durations]);
  const playIndex = useMemo(() => {
    let idx = 0;
    for (let i = 0; i < starts.length; i++) if (elapsed >= starts[i]) idx = i;
    return Math.min(idx, Math.max(0, starts.length - 1));
  }, [elapsed, starts]);

  const playingRef = useRef(false);
  useEffect(() => { playingRef.current = playing; }, [playing]);
  useEffect(() => { if (project && !playingRef.current) setElapsed(starts[activeScene] || 0); }, [activeScene]);
  useEffect(() => { if (playing && project) setActiveScene(playIndex); }, [playIndex, playing, project]);
  useEffect(() => {
    if (!playing || !project) return;
    const t = setInterval(() => setElapsed((e) => (e + 0.1 >= totalDuration ? 0 : e + 0.1)), 100);
    return () => clearInterval(t);
  }, [playing, totalDuration, project]);

  const togglePlay = () => {
    if (!project) return;
    if (playing) { setPlaying(false); return; }
    setElapsed(starts[activeScene] || 0);
    setPlaying(true);
  };

  const addScene = () => {
    if (!project) return;
    const sc = newScene(project.style, images[0]?.url || '');
    const sb = [...project.storyboard, sc];
    updateProject({ storyboard: sb });
    setActiveScene(sb.length - 1);
    toast('已添加新场景', 'success');
  };
  const deleteScene = (i: number) => {
    if (project.storyboard.length <= 1) { toast('至少保留一个场景', 'warning'); return; }
    const sb = project.storyboard.filter((_: any, idx: number) => idx !== i);
    updateProject({ storyboard: sb });
    setActiveScene(Math.max(0, Math.min(activeScene, sb.length - 1)));
  };
  const moveScene = (i: number, dir: number) => {
    const j = i + dir;
    if (j < 0 || j >= project.storyboard.length) return;
    const sb = [...project.storyboard];
    [sb[i], sb[j]] = [sb[j], sb[i]];
    updateProject({ storyboard: sb });
    setActiveScene(j);
  };

  const saveProject = async (silent = false) => {
    if (!project) return null;
    setSaving(true);
    try {
      const payload = { title: project.title, ratio: project.ratio, provider: project.provider, style: project.style, bgm_asset_id: project.bgm_asset_id, storyboard: project.storyboard, cover: project.storyboard[0]?.materialUrl || '', topic: project.topic || project.title };
      const updated = await put(`/videos/${project.id}`, payload);
      setProject((p: any) => ({ ...p, ...updated }));
      setDirty(false);
      if (!silent) { toast('项目已保存', 'success'); bumpRefresh(); load(); }
      return updated;
    } catch (e: any) { toast(e.message || '保存失败', 'error'); return null; }
    finally { setSaving(false); }
  };

  const startRenderFlow = async (providerOverride?: string) => {
    if (!project) return;
    if (dirty) { const saved = await saveProject(true); if (!saved) return; }
    const provider = providerOverride || project.provider;
    try {
      const r = await post(`/videos/${project.id}/render`, { provider });
      setRenderJob({ ...r, title: project.title, projectId: project.id });
      setPlaying(false);
      toast('已提交渲染任务，正在生成成片…', 'info');
      load();
    } catch (e: any) { toast(e.message || '启动渲染失败', 'error'); }
  };

  // 轮询当前渲染任务
  useEffect(() => {
    if (!renderJob || renderJob.status === 'completed' || renderJob.status === 'failed') return;
    let stop = false;
    const poll = async () => {
      try {
        const r = await get(`/renders/${renderJob.id}`);
        if (stop) return;
        setRenderJob((prev: any) => ({ ...prev, ...r, title: prev.title, projectId: prev.projectId }));
        if (r.status === 'completed') {
          toast('视频成片已生成，可以预览和下载啦！', 'success');
          bumpRefresh(); load();
          if (selectedId) openProject(selectedId, true);
        } else if (r.status === 'failed') {
          toast('渲染失败，请查看失败原因', 'error');
          load();
        }
      } catch { /* ignore */ }
    };
    const t = setInterval(poll, 1000);
    return () => { stop = true; clearInterval(t); };
  }, [renderJob?.id, renderJob?.status]);

  const retryLocal = async () => {
    if (!renderJob?.projectId) return;
    try {
      const r = await post(`/videos/${renderJob.projectId}/render`, { provider: 'local' });
      setRenderJob({ ...r, title: renderJob.title, projectId: renderJob.projectId });
    } catch (e: any) { toast(e.message || '重试失败', 'error'); }
  };

  const createProject = async () => {
    if (!newForm.title.trim()) { toast('请填写项目名称', 'warning'); return; }
    setCreating(true);
    try {
      const res = await post('/videos', { ...newForm, title: newForm.title.trim(), topic: newForm.topic.trim() || newForm.title.trim(), product_id: newForm.product_id ? Number(newForm.product_id) : null });
      toast(res.storyboardEngine === 'llm' ? 'AI 已生成分镜并创建项目' : '项目已创建，AI 分镜已就绪', 'success');
      setNewOpen(false);
      await load();
      bumpRefresh();
      await openProject(res.project.id);
    } catch (e: any) { toast(e.message || '创建失败', 'error'); }
    finally { setCreating(false); }
  };

  const regenerateStoryboard = async () => {
    if (!project) return;
    if (dirty && !(await confirm('重新生成分镜会覆盖当前未保存的分镜，确定继续吗？', { title: 'AI 重新分镜' }))) return;
    setAiBusy(true);
    try {
      const res = await post(`/videos/${project.id}/ai-storyboard`, { topic: project.topic || project.title, style: project.style });
      setProject((p: any) => ({ ...p, storyboard: res.storyboard, cover: res.storyboard[0]?.materialUrl || p.cover, topic: project.topic || project.title }));
      setDirty(true); setActiveScene(0); setElapsed(0); setPlaying(false);
      toast(res.engine === 'llm' ? '大模型已重新生成分镜' : '剪辑鸟已重新生成 4 镜头分镜', 'success');
    } catch (e: any) { toast(e.message || '生成失败', 'error'); }
    finally { setAiBusy(false); }
  };

  const removeProject = async (p: any) => {
    if (!(await confirm(`确定删除视频项目《${p.title}》及其渲染记录吗？`))) return;
    try { await del(`/videos/${p.id}`); toast('项目已删除', 'success'); if (selectedId === p.id) closeEditor(); bumpRefresh(); load(); }
    catch (e: any) { toast(e.message || '删除失败', 'error'); }
  };

  const quickRender = async (p: any) => {
    try {
      const r = await post(`/videos/${p.id}/render`, { provider: p.provider || 'local' });
      setRenderJob({ ...r, title: p.title, projectId: p.id });
      toast('已提交渲染任务', 'info');
    } catch (e: any) { toast(e.message || '启动渲染失败', 'error'); }
  };

  const uploadInEditor = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const res = await uploadFiles(Array.from(files), ['视频工坊', '剪辑素材']);
      toast(`已上传 ${res.assets.length} 个素材`, 'success');
      await loadAssets(); bumpRefresh();
      const firstImage = (res.assets || []).find((a: any) => a.type === 'image');
      if (firstImage && project && assetTab === 'image') { /* 不自动替换，避免误操作 */ }
    } catch (e: any) { toast(e.message || '上传失败', 'error'); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const providerOf = (id: string) => providers.find((p) => p.id === id) || { id, name: VIDEO_PROVIDER_LABEL[id] || id, ready: id === 'local' };

  /* ============================ 列表视图 ============================ */
  if (!selectedId || !project) {
    return (
      <div className="video-page">
        <PageHeader
          title="视频工坊"
          subtitle="AI 策划分镜 → 自动匹配素材 → 本地 / 即梦 / Vidu 云端渲染，让每条种草视频都像量身定制。"
          icon={<Clapperboard size={24} />}
          actions={<button className="btn btn-primary" onClick={() => setNewOpen(true)}><Plus size={16} /> 新建视频项目</button>}
        />
        {loading ? <div className="page-loading"><Spinner size={22} label="加载视频工坊…" /></div> : (
          <>
            <div className="video-projects-grid">
              {projects.map((p: any) => {
                const latest = p.latest_render;
                const st = latest ? RENDER_STATUS[latest.status] : null;
                const total = (p.storyboard || []).reduce((s: number, x: any) => s + (Number(x.duration) || 3), 0);
                return (
                  <div key={p.id} className="card hoverable video-card">
                    <div className="video-card-cover" onClick={() => openProject(p.id)}>
                      {p.cover ? <img src={p.cover} alt={p.title} /> : <div className="video-cover-fallback"><Film size={36} /></div>}
                      <div className="video-cover-shade" />
                      <span className="ratio-chip">{RATIO_LABEL[p.ratio] || p.ratio}</span>
                      <span className="provider-chip">{VIDEO_PROVIDER_LABEL[p.provider] || p.provider}</span>
                      <button className="cover-play" onClick={(e) => { e.stopPropagation(); openProject(p.id); }}><Play size={22} fill="currentColor" /></button>
                      {latest?.status === 'completed' && <span className="ready-chip"><CheckCircle2 size={13} /> 已有成片</span>}
                    </div>
                    <div className="video-card-body">
                      <div className="video-card-title"><h3>{p.title}</h3><Badge tone={p.status === 'ready' ? 'mint' : p.status === 'rendering' ? 'violet' : 'neutral'} dot>{p.status === 'ready' ? '成片就绪' : p.status === 'rendering' ? '渲染中' : '剪辑中'}</Badge></div>
                      <div className="video-card-meta"><span><Layers size={13} /> {(p.storyboard || []).length} 个分镜</span><span><Clock size={13} /> {total.toFixed(1)}s</span><span>{timeAgo(p.updated_at)}更新</span></div>
                      {latest && st && (
                        <div className={`video-latest-render st-${latest.status}`}>
                          {latest.status === 'completed' ? <CheckCircle2 size={14} /> : latest.status === 'failed' ? <XCircle size={14} /> : <Loader2 size={14} className="spin" />}
                          <span>渲染 #{latest.id} · {st.label}</span>
                          {latest.status === 'completed' && <button className="link-btn" onClick={() => setRenderJob({ ...latest, title: p.title, projectId: p.id })}>看成片 <ChevronRight size={13} /></button>}
                          {latest.status === 'failed' && <em title={latest.error}>{String(latest.error || '').slice(0, 22)}…</em>}
                        </div>
                      )}
                      <div className="video-card-actions">
                        <button className="btn btn-primary btn-sm" onClick={() => openProject(p.id)}><SlidersHorizontal size={14} /> 继续剪辑</button>
                        <button className="btn btn-soft btn-sm" onClick={() => quickRender(p)}><Film size={14} /> 渲染成片</button>
                        <button className="icon-btn soft danger" onClick={() => removeProject(p)} title="删除项目"><Trash2 size={15} /></button>
                      </div>
                    </div>
                  </div>
                );
              })}
              <button className="video-new-card" onClick={() => setNewOpen(true)}>
                <span className="video-new-icon"><Plus size={26} /></span>
                <strong>新建视频项目</strong>
                <small>输入主题，AI 自动生成分镜与剪辑方案</small>
              </button>
            </div>

            <div className="card pad render-queue-card">
              <div className="card-head">
                <div><h3>渲染队列与成片</h3><p>本地引擎与云端模型的最新渲染记录，点击即可预览或下载</p></div>
                <button className="btn btn-ghost btn-sm" onClick={() => { load(); loadAssets(); }}><RefreshCw size={14} /> 刷新</button>
              </div>
              {renders.length === 0 ? <EmptyState icon={<MonitorPlay size={26} />} title="还没有渲染记录" desc="打开任意项目，点击「生成成片」即可开始渲染" /> : (
                <div className="render-list">
                  {renders.slice(0, 8).map((r: any) => {
                    const st = RENDER_STATUS[r.status] || { label: r.status, tone: 'neutral' };
                    return (
                      <div key={r.id} className="render-row">
                        <span className={`render-ico st-${r.status}`}>{r.status === 'completed' ? <CheckCircle2 size={18} /> : r.status === 'failed' ? <XCircle size={18} /> : <Loader2 size={18} className="spin" />}</span>
                        <div className="render-main">
                          <strong>{r.project_title || `项目 #${r.project_id}`} <small>#{r.id}</small></strong>
                          <div className="render-meta"><Badge tone="violet">{VIDEO_PROVIDER_LABEL[r.provider] || r.provider}</Badge><span>{fmtDateTime(r.created_at)}</span>{r.duration ? <span>时长 {r.duration}s</span> : null}</div>
                          {(r.status === 'rendering' || r.status === 'queued') && <div className="progress-bar"><i style={{ width: `${r.progress || 4}%` }} /></div>}
                          {r.status === 'failed' && <div className="render-error">{r.error}</div>}
                        </div>
                        <div className="render-actions">
                          {r.status === 'completed' && r.output_url && (
                            <>
                              <button className="btn btn-soft btn-sm" onClick={() => setRenderJob({ ...r, title: r.project_title, projectId: r.project_id })}><Play size={14} /> 预览</button>
                              <a className="icon-btn soft" href={r.output_url} download={`starmoe-video-${r.id}.mp4`} title="下载成片"><Download size={15} /></a>
                            </>
                          )}
                          {r.status === 'failed' && <button className="btn btn-soft btn-sm" onClick={() => quickRender({ id: r.project_id, title: r.project_title, provider: 'local' })}><RotateCcw size={14} /> 本地重试</button>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* 新建项目 */}
        <Modal open={newOpen} onClose={() => setNewOpen(false)} title="新建视频项目" subtitle="填写主题，剪辑鸟会自动策划 4 镜头分镜并匹配素材库图片" size="md"
          footer={<><button className="btn btn-ghost" onClick={() => setNewOpen(false)}>取消</button><button className="btn btn-ai" onClick={createProject} disabled={creating}>{creating ? <Spinner size={15} label="AI 正在策划分镜…" /> : <><Sparkles size={15} /> 创建并生成 AI 分镜</>}</button></>}>
          <div className="form-grid">
            <div className="form-row full"><label>项目名称 <em>*</em></label><input className="input" value={newForm.title} onChange={(e) => setNewForm({ ...newForm, title: e.target.value })} placeholder="例如：银河小夜灯 · 晚安种草原生" /></div>
            <div className="form-row full"><label>视频主题 / 内容方向</label><input className="input" value={newForm.topic} onChange={(e) => setNewForm({ ...newForm, topic: e.target.value })} placeholder="例如：双旦送礼不踩雷、熬夜党的晚安仪式感" /></div>
            <div className="form-row"><label>关联商品（可选）</label><select className="select" value={newForm.product_id} onChange={(e) => setNewForm({ ...newForm, product_id: e.target.value })}><option value="">不指定商品</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} · ¥{p.price}</option>)}</select></div>
            <div className="form-row"><label>画幅比例</label><select className="select" value={newForm.ratio} onChange={(e) => setNewForm({ ...newForm, ratio: e.target.value })}>{Object.entries(RATIO_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            <div className="form-row"><label>视觉风格</label><div className="style-picker">{VIDEO_STYLES.map((s) => <button key={s.id} className={cls('style-dot', newForm.style === s.id && 'active')} onClick={() => setNewForm({ ...newForm, style: s.id })}><i style={{ background: `linear-gradient(135deg, ${s.colors[0]}, ${s.colors[1]})` }} />{s.name}</button>)}</div></div>
            <div className="form-row"><label>渲染引擎</label><select className="select" value={newForm.provider} onChange={(e) => setNewForm({ ...newForm, provider: e.target.value })}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}{p.ready ? '' : '（未配置密钥）'}</option>)}</select></div>
          </div>
        </Modal>

        {/* 成片预览 / 渲染进度 */}
        <RenderModal job={renderJob} onClose={() => setRenderJob(null)} onRetryLocal={retryLocal} onOpenProject={(id) => { setRenderJob(null); openProject(id); }} />
      </div>
    );
  }

  /* ============================ 剪辑编辑器 ============================ */
  const storyboard = project.storyboard || [];
  const scene = storyboard[activeScene] || storyboard[0] || newScene(project.style);
  const theme = THEME_MAP[scene.theme] || THEME_MAP[project.style] || VIDEO_THEMES[0];
  const bgmAsset = assets.find((a) => a.id === project.bgm_asset_id);
  const currentProvider = providerOf(project.provider);
  const stageH = STAGE_HEIGHT[project.ratio] || 420;

  return (
    <div className="video-page editor-page">
      <div className="editor-topbar card">
        <div className="editor-top-left">
          <button className="btn btn-ghost btn-sm" onClick={closeEditor}><ArrowLeft size={15} /> 全部项目</button>
          <div className="editor-title-wrap">
            <input className="editor-title-input" value={project.title} onChange={(e) => updateProject({ title: e.target.value })} placeholder="项目名称" />
            <span className="editor-save-state">{dirty ? <><i className="dirty-dot" /> 有未保存修改</> : <><CheckCircle2 size={13} /> 已保存</>}</span>
          </div>
        </div>
        <div className="editor-top-actions">
          <button className="btn btn-soft btn-sm" onClick={regenerateStoryboard} disabled={aiBusy}>{aiBusy ? <Loader2 size={15} className="spin" /> : <Wand2 size={15} />} AI 重新分镜</button>
          <button className="btn btn-ghost btn-sm" onClick={() => saveProject()} disabled={saving}>{saving ? <Loader2 size={15} className="spin" /> : <Save size={15} />} 保存</button>
          <button className="btn btn-primary btn-sm" onClick={() => startRenderFlow()}><Film size={15} /> 生成成片</button>
        </div>
      </div>

      <div className="video-editor">
        {/* 左：素材库 */}
        <aside className="card editor-assets">
          <div className="editor-panel-head"><h4><ImageIcon size={15} /> 素材库</h4><button className="icon-btn soft" title="上传素材" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}</button></div>
          <input ref={fileRef} type="file" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.md,.txt" style={{ display: 'none' }} onChange={(e) => uploadInEditor(e.target.files)} />
          <div className="editor-tabs">
            <button className={cls(assetTab === 'image' && 'active')} onClick={() => setAssetTab('image')}><ImageIcon size={13} /> 图片 <span>{images.length}</span></button>
            <button className={cls(assetTab === 'audio' && 'active')} onClick={() => setAssetTab('audio')}><Music size={13} /> 音频 <span>{audios.length}</span></button>
          </div>
          <div className="editor-search"><input value={assetSearch} onChange={(e) => setAssetSearch(e.target.value)} placeholder="搜索素材…" /></div>
          <div className="editor-asset-list">
            {assetTab === 'image' ? filteredImages.map((a) => (
              <button key={a.id} className={cls('editor-asset-item', scene.materialUrl === a.url && 'active')} onClick={() => updateScene({ materialUrl: a.url, materialId: a.id })} title={`设为当前场景画面：${a.name}`}>
                <img src={a.thumb_url || a.url} alt={a.name} />
                <span>{a.name}</span>
                {scene.materialUrl === a.url && <i className="asset-used"><CheckCircle2 size={13} /></i>}
              </button>
            )) : filteredAudios.map((a) => (
              <button key={a.id} className={cls('editor-audio-item', project.bgm_asset_id === a.id && 'active')} onClick={() => updateProject({ bgm_asset_id: a.id })}>
                <span className="audio-ico"><Music size={15} /></span>
                <span className="audio-main"><strong>{a.name}</strong><small>{bytes(a.size)} · 点击设为配乐</small></span>
                {project.bgm_asset_id === a.id && <CheckCircle2 size={15} />}
              </button>
            ))}
            {assetTab === 'image' && filteredImages.length === 0 && <div className="editor-asset-empty">没有找到图片素材，点击右上角上传</div>}
            {assetTab === 'audio' && filteredAudios.length === 0 && <div className="editor-asset-empty">还没有音频素材，上传一段 BGM 吧</div>}
          </div>
          <div className="editor-asset-tip"><Sparkles size={13} /> 点击图片即可替换当前场景画面；音频可设为整片 BGM。</div>
        </aside>

        {/* 中：预览与时间线 */}
        <section className="editor-center">
          <div className="card preview-card">
            <div className="preview-toolbar">
              <div className="preview-title"><MonitorPlay size={16} /><strong>成片预览</strong><Badge tone="violet">{RATIO_LABEL[project.ratio]}</Badge></div>
              <span className="preview-time">{elapsed.toFixed(1)}s / {totalDuration.toFixed(1)}s</span>
            </div>
            <div className="stage-wrap">
              <div className={`video-stage r-${project.ratio.replace(':', '-')} ${playing ? 'playing' : ''}`} style={{ ['--ar' as any]: project.ratio.replace(':', ' / '), ['--h' as any]: `${stageH}px`, background: `linear-gradient(135deg, ${theme.c1}, ${theme.c2})` }}>
                {scene.materialUrl && <img key={scene.materialUrl + activeScene} className={cls('stage-bg', `motion-${scene.motion || 'zoom-in'}`, playing && 'animate')} src={scene.materialUrl} alt="" />}
                <div className="stage-shade" />
                <div className="stage-dots" />
                <div className="stage-brand"><span>★ 星次元 · 小星种草</span><em>0{playIndex + 1} / 0{storyboard.length}</em></div>
                <div className="stage-content">
                  <h2>{scene.title}</h2>
                  {scene.subtitle && <div className="stage-sub">{scene.subtitle}</div>}
                  <div className="stage-cta">星次元杂货铺 · 立即种草 →</div>
                </div>
                <div className="stage-mascot"><Mascot size={project.ratio === '16:9' ? 74 : 86} /></div>
                <div className="stage-progress"><i style={{ width: `${totalDuration ? ((starts[activeScene] + Math.min(durations[activeScene] || 0, Math.max(0, elapsed - (starts[activeScene] || 0)))) / totalDuration) * 100 : 0}%` }} /></div>
              </div>
            </div>
            <div className="transport">
              <button className="play-btn" onClick={togglePlay}>{playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}</button>
              <div className="transport-info"><strong>场景 {playIndex + 1} · {scene.title}</strong><small>{playing ? '正在播放预览，点击暂停' : '点击播放预览整条视频，或在下方选择场景'}</small></div>
              <div className="transport-bgm"><Volume2 size={15} /><span>{bgmAsset ? bgmAsset.name.split('·')[0].trim() : '未选择配乐'}</span></div>
            </div>
          </div>

          <div className="card timeline-card">
            <div className="timeline-head"><h4><Layers size={15} /> 分镜时间线 <span>{storyboard.length} 个场景 · {totalDuration.toFixed(1)}s</span></h4><button className="btn btn-soft btn-sm" onClick={addScene}><Plus size={14} /> 添加场景</button></div>
            <div className="timeline-list">
              {storyboard.map((s: any, i: number) => (
                <div key={s.id || i} className={cls('timeline-item', activeScene === i && 'active')} onClick={() => { setPlaying(false); setActiveScene(i); }}>
                  <div className="timeline-thumb" style={{ backgroundImage: s.materialUrl ? `url(${s.materialUrl})` : undefined }}>
                    <span className="tl-index">{i + 1}</span><span className="tl-dur">{Number(s.duration) || 3}s</span>
                  </div>
                  <div className="timeline-main"><strong>{s.title || '未命名场景'}</strong><small>{s.subtitle || '暂无副标题'}</small></div>
                  <div className="timeline-actions" onClick={(e) => e.stopPropagation()}>
                    <button className="icon-btn tiny" onClick={() => moveScene(i, -1)} disabled={i === 0} title="上移"><ChevronUp size={14} /></button>
                    <button className="icon-btn tiny" onClick={() => moveScene(i, 1)} disabled={i === storyboard.length - 1} title="下移"><ChevronDown size={14} /></button>
                    <button className="icon-btn tiny danger" onClick={() => deleteScene(i)} title="删除"><Trash2 size={14} /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 右：场景与项目设置 */}
        <aside className="card editor-settings">
          <div className="editor-panel-head"><h4><SlidersHorizontal size={15} /> 场景设置 <Badge tone="violet">场景 {activeScene + 1}</Badge></h4></div>
          <div className="settings-block">
            <div className="form-row"><label>主标题</label><input className="input" value={scene.title || ''} onChange={(e) => updateScene({ title: e.target.value })} placeholder="画面主标题" maxLength={24} /></div>
            <div className="form-row"><label>副标题</label><textarea className="textarea" rows={2} value={scene.subtitle || ''} onChange={(e) => updateScene({ subtitle: e.target.value })} placeholder="画面副标题 / 卖点" maxLength={46} /></div>
            <div className="form-row"><label>画面素材</label><select className="select" value={scene.materialUrl || ''} onChange={(e) => updateScene({ materialUrl: e.target.value })}><option value="">纯色背景 + 吉祥物</option>{images.map((a) => <option key={a.id} value={a.url}>{a.name}</option>)}</select></div>
            <div className="form-row">
              <label>场景时长 <b className="range-val">{Number(scene.duration) || 3}s</b></label>
              <input className="range" type="range" min={1.5} max={8} step={0.5} value={Number(scene.duration) || 3} onChange={(e) => updateScene({ duration: Number(e.target.value) })} />
            </div>
            <div className="form-row"><label>画面主题色</label><div className="theme-swatches">{VIDEO_THEMES.map((t) => <button key={t.id} title={t.name} className={cls('theme-swatch', (scene.theme || project.style) === t.id && 'active')} style={{ background: `linear-gradient(135deg, ${t.c1}, ${t.c2})` }} onClick={() => updateScene({ theme: t.id })} />)}</div></div>
            <div className="form-row"><label>运镜效果</label><select className="select" value={scene.motion || 'zoom-in'} onChange={(e) => updateScene({ motion: e.target.value })}><option value="zoom-in">缓慢推近</option><option value="zoom-out">缓慢拉远</option><option value="pan-left">向左平移</option><option value="pan-right">向右平移</option></select></div>
          </div>

          <div className="editor-panel-head second"><h4><Clapperboard size={15} /> 项目设置</h4></div>
          <div className="settings-block">
            <div className="form-row"><label>主题 / 内容方向</label><input className="input" value={project.topic || ''} onChange={(e) => updateProject({ topic: e.target.value })} placeholder="用于 AI 重新分镜" /></div>
            <div className="form-grid two">
              <div className="form-row"><label>画幅</label><select className="select" value={project.ratio} onChange={(e) => updateProject({ ratio: e.target.value })}>{Object.entries(RATIO_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
              <div className="form-row"><label>整体风格</label><select className="select" value={project.style} onChange={(e) => updateProject({ style: e.target.value })}>{VIDEO_STYLES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            </div>
            <div className="form-row"><label>背景音乐</label><select className="select" value={project.bgm_asset_id || ''} onChange={(e) => updateProject({ bgm_asset_id: e.target.value ? Number(e.target.value) : null })}><option value="">无配乐</option>{audios.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div className="form-row">
              <label>渲染引擎 {!currentProvider.ready && <span className="warn-text">未配置密钥</span>}</label>
              <select className="select" value={project.provider} onChange={(e) => updateProject({ provider: e.target.value })}>
                {providers.map((p) => <option key={p.id} value={p.id}>{p.name}{p.ready ? '' : '（未配置，将无法使用）'}</option>)}
              </select>
              <small className="field-hint">{currentProvider.id === 'local' ? 'FFmpeg 本地合成，约 10-20 秒出片，离线可用。' : '云端模型将根据分镜文案生成 5 秒短片；需在系统设置中配置 API Key。'}</small>
            </div>
          </div>
        </aside>
      </div>

      <RenderModal job={renderJob} onClose={() => setRenderJob(null)} onRetryLocal={retryLocal} onOpenProject={(id) => { setRenderJob(null); openProject(id); }} />
    </div>
  );
}

/* ============================ 成片预览 / 渲染进度弹窗 ============================ */
function RenderModal({ job, onClose, onRetryLocal, onOpenProject }: any) {
  if (!job) return null;
  const st = RENDER_STATUS[job.status] || { label: job.status, tone: 'neutral' };
  const running = job.status === 'queued' || job.status === 'rendering';
  return (
    <Modal open={!!job} onClose={() => { if (!running) onClose(); }} title={running ? '正在渲染成片' : job.status === 'completed' ? '成片已生成' : '渲染失败'} subtitle={`${job.title || '视频项目'} · 渲染 #${job.id} · ${VIDEO_PROVIDER_LABEL[job.provider] || job.provider}`} size="md"
      footer={job.status === 'completed' ? (
        <>
          <button className="btn btn-ghost" onClick={onClose}>关闭</button>
          <a className="btn btn-soft" href={job.output_url} download={`starmoe-video-${job.id}.mp4`}><Download size={15} /> 下载成片 MP4</a>
          <button className="btn btn-primary" onClick={() => onOpenProject?.(job.projectId || job.project_id)}><SlidersHorizontal size={15} /> 返回剪辑</button>
        </>
      ) : job.status === 'failed' ? (
        <><button className="btn btn-ghost" onClick={onClose}>关闭</button><button className="btn btn-primary" onClick={onRetryLocal}><RotateCcw size={15} /> 用本地引擎重试</button></>
      ) : <button className="btn btn-ghost" onClick={onClose}>后台运行，稍后查看</button>}>
      {running && (
        <div className="render-progress-panel">
          <div className="render-anim"><Mascot size={112} mood="think" float /></div>
          <div className="render-progress-ring"><ProgressRing value={job.progress || 0} size={86} stroke={8} color="#a8680a"><strong>{job.progress || 0}%</strong></ProgressRing></div>
          <h4>{job.status === 'queued' ? '任务排队中…' : '剪辑鸟正在合成画面、字幕与配乐…'}</h4>
          <div className="progress-bar big"><i style={{ width: `${Math.max(4, job.progress || 4)}%` }} /></div>
          <p>{job.provider === 'local' ? '本地引擎：逐帧绘制分镜画面 → FFmpeg 编码 → 混入 BGM，约 10-20 秒完成。' : '云端模型：提交分镜提示词 → 等待生成 → 下载成片，通常需要 1-5 分钟。'}</p>
        </div>
      )}
      {job.status === 'completed' && (
        <div className="render-result-panel">
          <video key={job.output_url} className="result-video" src={job.output_url} controls autoPlay playsInline />
          <div className="result-meta"><Badge tone="mint" dot>渲染完成</Badge><span>时长 {job.duration || '—'}s</span><span>引擎 {VIDEO_PROVIDER_LABEL[job.provider] || job.provider}</span><span>完成于 {fmtDateTime(job.completed_at)}</span></div>
        </div>
      )}
      {job.status === 'failed' && (
        <div className="render-failed-panel">
          <div className="failed-icon"><AlertTriangle size={30} /></div>
          <h4>这次渲染没有成功</h4>
          <p className="failed-reason">{job.error || '未知错误'}</p>
          <div className="failed-tip"><Sparkles size={14} /> 可以点击下方「用本地引擎重试」，本地引擎开箱即用，不依赖云端密钥。</div>
        </div>
      )}
    </Modal>
  );
}
