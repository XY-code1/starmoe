import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderOpen, Upload, Image as ImageIcon, Film, Music, FileText, FileDown, Trash2, Pencil, Play, X,
  RefreshCw, HardDrive, Layers, Eye, CloudUpload, CheckCircle2, Tag, ExternalLink,
} from 'lucide-react';
import { get, put, del, uploadFiles } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, SearchInput, EmptyState, Modal, Spinner } from '../components/ui';
import { ASSET_TYPE, bytes, timeAgo, cls } from '../lib';

const TYPE_ICON: Record<string, any> = { image: ImageIcon, video: Film, audio: Music, pdf: FileText, doc: FileText };
const TYPE_TABS = [
  { v: '', l: '全部' },
  { v: 'image', l: '图片' },
  { v: 'video', l: '视频' },
  { v: 'audio', l: '音频' },
  { v: 'pdf', l: 'PDF' },
  { v: 'doc', l: '文档' },
];

export default function Assets() {
  const { refreshKey, bumpRefresh, toast, confirm } = useApp();
  const [data, setData] = useState<any>({ assets: [], stats: { count: 0, totalSize: 0, byType: {} } });
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [uploadTags, setUploadTags] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [editItem, setEditItem] = useState<any>(null);
  const [editForm, setEditForm] = useState<any>({ name: '', tags: '' });
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const load = async () => {
    try {
      const d = await get('/assets');
      setData(d);
    } catch (e: any) { toast(e.message || '加载失败', 'error'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [refreshKey]);

  const filtered = useMemo(() => {
    let rows = data.assets || [];
    if (type) rows = rows.filter((a: any) => a.type === type);
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      rows = rows.filter((a: any) => a.name.toLowerCase().includes(s) || (a.tags || []).some((t: string) => t.toLowerCase().includes(s)));
    }
    return rows;
  }, [data.assets, type, search]);

  const doUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (files.length > 10) { toast('单次最多上传 10 个文件，请分批上传', 'warning'); return; }
    setUploading(true);
    try {
      const r = await uploadFiles(files, uploadTags.trim());
      toast(`成功上传 ${r.assets?.length || 0} 个素材，已加入素材库与视频剪辑素材池`, 'success');
      setUploadTags('');
      bumpRefresh();
    } catch (e: any) { toast(e.message || '上传失败', 'error'); }
    finally { setUploading(false); if (inputRef.current) inputRef.current.value = ''; }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (e.dataTransfer?.files?.length) doUpload(e.dataTransfer.files);
  };

  const openEdit = (a: any) => {
    setEditItem(a);
    setEditForm({ name: a.name, tags: (a.tags || []).join('，') });
  };
  const saveEdit = async () => {
    if (!editForm.name.trim()) { toast('请填写素材名称', 'warning'); return; }
    setSaving(true);
    try {
      await put(`/assets/${editItem.id}`, { name: editForm.name.trim(), tags: String(editForm.tags || '').split(/[,，]/).map((s: string) => s.trim()).filter(Boolean) });
      toast('素材信息已更新', 'success');
      setEditItem(null);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '保存失败', 'error'); }
    finally { setSaving(false); }
  };

  const remove = async (a: any) => {
    if (!(await confirm(`确定删除素材「${a.name}」吗？被视频项目引用的分镜不会自动替换素材。`))) return;
    try {
      await del(`/assets/${a.id}`);
      toast('素材已删除', 'success');
      if (preview?.id === a.id) setPreview(null);
      bumpRefresh();
    } catch (e: any) { toast(e.message || '删除失败', 'error'); }
  };

  const stats = data.stats || { count: 0, totalSize: 0, byType: {} };
  const typeCount = (v: string) => (v ? stats.byType?.[v] || 0 : stats.count || 0);

  return (
    <div className="assets-page">
      <PageHeader
        title="素材中心"
        subtitle="图片、视频、音频、PDF 与文档统一入库，自动进入视频工坊与内容中心的素材池，支持拖拽批量上传。"
        icon={<FolderOpen size={24} />}
        actions={
          <>
            <input ref={inputRef} type="file" multiple hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.md,.csv" onChange={(e) => e.target.files && doUpload(e.target.files)} />
            <button className="btn btn-primary" onClick={() => inputRef.current?.click()} disabled={uploading}>
              {uploading ? <><RefreshCw size={16} className="spin" /> 上传中…</> : <><Upload size={16} /> 上传素材</>}
            </button>
          </>
        }
      />

      <div className="mini-stats">
        <div className="mini-stat"><span className="mini-stat-ico violet"><Layers size={18} /></span><div><small>素材总数</small><strong>{stats.count || 0}</strong><em>覆盖 {Object.keys(stats.byType || {}).length} 种类型</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico sky"><HardDrive size={18} /></span><div><small>占用空间</small><strong>{bytes(stats.totalSize)}</strong><em>单文件上限 300MB</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico pink"><ImageIcon size={18} /></span><div><small>图片 / 视频</small><strong>{stats.byType?.image || 0} / {stats.byType?.video || 0}</strong><em>可直接用于视频分镜</em></div></div>
        <div className="mini-stat"><span className="mini-stat-ico amber"><Music size={18} /></span><div><small>音频 / PDF / 文档</small><strong>{stats.byType?.audio || 0} / {stats.byType?.pdf || 0} / {stats.byType?.doc || 0}</strong><em>音频可设为视频 BGM</em></div></div>
      </div>

      <div
        className={cls('dropzone', dragging && 'dragging', uploading && 'uploading')}
        onClick={() => !uploading && inputRef.current?.click()}
        onDragEnter={(e) => { e.preventDefault(); dragDepth.current++; setDragging(true); }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={(e) => { e.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setDragging(false); }}
        onDrop={onDrop}
      >
        <span className="dropzone-icon">{uploading ? <RefreshCw size={26} className="spin" /> : <CloudUpload size={26} />}</span>
        <div className="dropzone-main">
          <strong>{uploading ? '正在上传素材，请稍候…' : dragging ? '松开鼠标即可上传' : '把文件拖到这里，或点击选择文件'}</strong>
          <small>支持图片（JPG/PNG/WEBP/GIF/SVG）、视频（MP4/MOV/WEBM）、音频（MP3/WAV/M4A）、PDF 与文档，单次最多 10 个文件</small>
        </div>
        <div className="dropzone-tags" onClick={(e) => e.stopPropagation()}>
          <Tag size={14} />
          <input value={uploadTags} onChange={(e) => setUploadTags(e.target.value)} placeholder="上传标签（逗号分隔），如：双旦、主图、BGM" />
        </div>
      </div>

      <div className="card library-card">
        <div className="library-toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="搜索素材名称或标签…" />
          <div className="filter-pills">
            {TYPE_TABS.map((t) => (
              <button key={t.v} className={cls('filter-pill', type === t.v && 'active')} onClick={() => setType(t.v)}>{t.l}<span>{typeCount(t.v)}</span></button>
            ))}
          </div>
        </div>

        {loading ? <div className="page-loading small"><Spinner size={20} label="加载素材库…" /></div> : filtered.length === 0 ? (
          <EmptyState icon={<FolderOpen size={26} />} title="还没有找到素材" desc="上传第一批图片、视频或 PDF，开始搭建你的素材库" action={<button className="btn btn-primary btn-sm" onClick={() => inputRef.current?.click()}><Upload size={14} /> 上传素材</button>} />
        ) : (
          <div className="asset-grid">
            {filtered.map((a: any) => {
              const Icon = TYPE_ICON[a.type] || FileText;
              return (
                <div key={a.id} className={cls('asset-card', `asset-${a.type}`)}>
                  <button className="asset-preview" onClick={() => setPreview(a)} title="点击预览">
                    {a.type === 'image' ? (
                      <img src={a.thumb_url || a.url} alt={a.name} loading="lazy" />
                    ) : a.type === 'video' ? (
                      <><video src={a.url} muted preload="metadata" /><span className="asset-play"><Play size={20} /></span></>
                    ) : (
                      <span className={`asset-file-ico asset-ico-${a.type}`}><Icon size={34} /></span>
                    )}
                    <span className="asset-type-chip"><Badge tone={ASSET_TYPE[a.type]?.tone || 'neutral'}>{ASSET_TYPE[a.type]?.label || a.type}</Badge></span>
                  </button>
                  <div className="asset-info">
                    <strong title={a.name}>{a.name}</strong>
                    <small>{bytes(a.size)} · {timeAgo(a.created_at)}</small>
                    <div className="asset-tags">{(a.tags || []).slice(0, 3).map((t: string) => <span key={t} className="mini-chip">#{t}</span>)}</div>
                  </div>
                  <div className="asset-actions">
                    <button className="icon-btn soft" title="预览" onClick={() => setPreview(a)}><Eye size={15} /></button>
                    <button className="icon-btn soft" title="重命名 / 改标签" onClick={() => openEdit(a)}><Pencil size={15} /></button>
                    <button className="icon-btn soft danger" title="删除" onClick={() => remove(a)}><Trash2 size={15} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 预览 */}
      <Modal open={!!preview} onClose={() => setPreview(null)} size="lg" title={preview?.name} subtitle={preview ? `${ASSET_TYPE[preview.type]?.label || preview.type} · ${bytes(preview.size)} · ${preview.mime || '未知格式'} · ${timeAgo(preview.created_at)}` : ''}>
        {preview && (
          <div className="asset-viewer">
            {preview.type === 'image' && <img src={preview.url} alt={preview.name} className="viewer-image" />}
            {preview.type === 'video' && <video src={preview.url} controls autoPlay className="viewer-video" />}
            {preview.type === 'audio' && (
              <div className="viewer-audio">
                <span className="asset-file-ico asset-ico-audio"><Music size={46} /></span>
                <strong>{preview.name}</strong>
                <audio src={preview.url} controls autoPlay />
              </div>
            )}
            {preview.type === 'pdf' && <iframe src={preview.url} title={preview.name} className="viewer-pdf" />}
            {preview.type === 'doc' && (
              <div className="viewer-doc">
                <span className="asset-file-ico asset-ico-doc"><FileText size={46} /></span>
                <strong>{preview.name}</strong>
                <p>该文档无法在浏览器内直接渲染，可下载后查看，或将其作为素材引用。</p>
              </div>
            )}
            <div className="viewer-meta">
              <div className="viewer-tags">{(preview.tags || []).map((t: string) => <span key={t} className="mini-chip">#{t}</span>)}</div>
              <div className="viewer-actions">
                <button className="btn btn-soft btn-sm" onClick={() => { setPreview(null); openEdit(preview); }}><Pencil size={14} /> 编辑信息</button>
                <a className="btn btn-primary btn-sm" href={preview.url} download={preview.name} target="_blank" rel="noreferrer"><FileDown size={14} /> 下载原文件</a>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* 重命名 */}
      <Modal
        open={!!editItem} onClose={() => setEditItem(null)} size="sm" title="编辑素材信息"
        footer={<><button className="btn btn-ghost" onClick={() => setEditItem(null)}>取消</button><button className="btn btn-primary" onClick={saveEdit} disabled={saving}>{saving ? '保存中…' : '保存'}</button></>}
      >
        <div className="form-grid">
          <div className="form-row full"><label>素材名称 <em>*</em></label><input className="input" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></div>
          <div className="form-row full"><label>标签（逗号分隔）</label><input className="input" value={editForm.tags} onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })} placeholder="双旦, 主图, 种草" /></div>
        </div>
        {editItem && (
          <div className="edit-asset-hint">
            <CheckCircle2 size={14} /> 素材类型：{ASSET_TYPE[editItem.type]?.label || editItem.type} · 来源：{editItem.source === 'upload' ? '手动上传' : editItem.source === 'render' ? '视频渲染成片' : 'AI 生成'}
            <a className="link-btn" href={editItem.url} target="_blank" rel="noreferrer"><ExternalLink size={12} /> 打开原文件</a>
          </div>
        )}
      </Modal>
    </div>
  );
}
