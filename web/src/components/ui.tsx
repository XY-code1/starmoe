import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Inbox, Search, Loader2, Sparkles } from 'lucide-react';
import { cls } from '../lib';

/* ---------------------------- Modal / Drawer ---------------------------- */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', className = '' }: any) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={`modal-card modal-${size} ${className}`} role="dialog" aria-modal="true">
        {(title || subtitle) && (
          <div className="modal-head">
            <div>
              {title && <h3>{title}</h3>}
              {subtitle && <p>{subtitle}</p>}
            </div>
            <button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={18} /></button>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Drawer({ open, onClose, title, subtitle, children, footer, width = 760, className = '' }: any) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <aside className={`drawer-panel ${className}`} style={{ width: `min(${width}px, 96vw)` }}>
        <div className="drawer-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭"><X size={18} /></button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-footer">{footer}</div>}
      </aside>
    </div>,
    document.body
  );
}

/* ---------------------------- 基础控件 ---------------------------- */
export function Badge({ tone = 'neutral', children, dot = false, className = '' }: any) {
  return <span className={cls('badge', `badge-${tone}`, className)}>{dot && <i className="badge-dot" />}{children}</span>;
}

export function Toggle({ checked, onChange, disabled = false, label }: any) {
  return (
    <button type="button" role="switch" aria-checked={!!checked} aria-label={label} disabled={disabled}
      className={cls('toggle', checked && 'is-on')} onClick={() => !disabled && onChange?.(!checked)}>
      <span className="toggle-knob" />
    </button>
  );
}

export function Segmented({ options, value, onChange, size = 'md' }: any) {
  return (
    <div className={cls('segmented', `seg-${size}`)}>
      {options.map((o: any) => (
        <button key={o.value} type="button" className={cls('seg-item', value === o.value && 'active')} onClick={() => onChange?.(o.value)}>
          {o.icon}{o.label}{o.count !== undefined && <span className="seg-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Tabs({ tabs, value, onChange, className = '' }: any) {
  return (
    <div className={cls('tabs', className)}>
      {tabs.map((t: any) => (
        <button key={t.value} type="button" className={cls('tab-item', value === t.value && 'active')} onClick={() => onChange?.(t.value)}>
          {t.icon}{t.label}{t.count !== undefined && <span className="tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = '搜索…', className = '' }: any) {
  return (
    <div className={cls('search-box', className)}>
      <Search size={16} />
      <input value={value} onChange={(e) => onChange?.(e.target.value)} placeholder={placeholder} />
      {value ? <button className="search-clear" onClick={() => onChange?.('')} aria-label="清空"><X size={13} /></button> : null}
    </div>
  );
}

export function EmptyState({ icon, title, desc, action, mascot = false, className = '' }: any) {
  return (
    <div className={cls('empty-state', className)}>
      <div className="empty-icon">{mascot ? <Sparkles size={28} /> : (icon || <Inbox size={28} />)}</div>
      <h4>{title || '这里还空空的'}</h4>
      {desc && <p>{desc}</p>}
      {action}
    </div>
  );
}

export function Spinner({ size = 18, label }: any) {
  return <span className="spinner-wrap"><Loader2 size={size} className="spin" />{label && <span>{label}</span>}</span>;
}

export function ProgressRing({ value = 0, size = 68, stroke = 7, color = '#a8680a', track = '#efeae0', children }: any) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c - (Math.max(0, Math.min(100, value)) / 100) * c;
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={off} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset .5s ease' }} />
      </svg>
      <div className="ring-center">{children ?? `${Math.round(value)}%`}</div>
    </div>
  );
}

export function Avatar({ name = '?', color = '#a8680a', size = 34, className = '' }: any) {
  return (
    <span className={cls('avatar', className)} style={{ width: size, height: size, background: color, fontSize: Math.max(11, size * 0.4) }} title={name}>
      {String(name).slice(0, 1)}
    </span>
  );
}

export function PageHeader({ title, subtitle, icon, actions, badge }: any) {
  return (
    <div className="page-header">
      <div className="page-header-left">
        {icon && <div className="page-icon">{icon}</div>}
        <div>
          <div className="page-title-row"><h1>{title}</h1>{badge}</div>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

/* ---------------------------- 轻量 Markdown 渲染 ---------------------------- */
function inline(text: string, keyPrefix: string) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter((p) => p !== '');
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={`${keyPrefix}-${i}`}>{p.slice(2, -2)}</strong>;
    if (p.startsWith('`') && p.endsWith('`')) return <code key={`${keyPrefix}-${i}`}>{p.slice(1, -1)}</code>;
    return <React.Fragment key={`${keyPrefix}-${i}`}>{p}</React.Fragment>;
  });
}

export function MarkdownLite({ text, className = '' }: { text: string; className?: string }) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^###\s+/.test(line)) { blocks.push(<h4 key={key++} className="md-h4">{inline(line.replace(/^###\s+/, ''), `h${key}`)}</h4>); i++; continue; }
    if (/^##\s+/.test(line)) { blocks.push(<h3 key={key++} className="md-h3">{inline(line.replace(/^##\s+/, ''), `h${key}`)}</h3>); i++; continue; }
    if (/^#\s+/.test(line)) { blocks.push(<h3 key={key++} className="md-h3">{inline(line.replace(/^#\s+/, ''), `h${key}`)}</h3>); i++; continue; }
    if (/^>\s?/.test(line)) {
      const arr: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { arr.push(lines[i].replace(/^>\s?/, '')); i++; }
      blocks.push(<blockquote key={key++} className="md-quote">{arr.map((a, idx) => <div key={idx}>{inline(a, `q${key}-${idx}`)}</div>)}</blockquote>);
      continue;
    }
    if (/^\s*[-•]\s+/.test(line)) {
      const arr: string[] = [];
      while (i < lines.length && /^\s*[-•]\s+/.test(lines[i])) { arr.push(lines[i].replace(/^\s*[-•]\s+/, '')); i++; }
      blocks.push(<ul key={key++} className="md-list">{arr.map((a, idx) => <li key={idx}>{inline(a, `l${key}-${idx}`)}</li>)}</ul>);
      continue;
    }
    if (/^\s*\d+[.、]\s+/.test(line)) {
      const arr: string[] = [];
      while (i < lines.length && /^\s*\d+[.、]\s+/.test(lines[i])) { arr.push(lines[i].replace(/^\s*\d+[.、]\s+/, '')); i++; }
      blocks.push(<ol key={key++} className="md-list md-ol">{arr.map((a, idx) => <li key={idx}>{inline(a, `o${key}-${idx}`)}</li>)}</ol>);
      continue;
    }
    // 普通段落（合并连续普通行）
    const arr: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|>\s?|\s*[-•]\s|\s*\d+[.、]\s)/.test(lines[i])) { arr.push(lines[i]); i++; }
    blocks.push(<p key={key++} className="md-p">{arr.map((a, idx) => <React.Fragment key={idx}>{idx > 0 && <br />}{inline(a, `p${key}-${idx}`)}</React.Fragment>)}</p>);
  }
  return <div className={cls('md', className)}>{blocks}</div>;
}
