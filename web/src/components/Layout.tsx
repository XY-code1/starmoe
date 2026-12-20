import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Bot, CalendarHeart, PenTool, Clapperboard, Package, FolderOpen, ChartNoAxesCombined,
  MessagesSquare, ListChecks, Settings, Smartphone, Bell, Sparkles, Menu, X, QrCode, Copy, RefreshCw,
  Wifi, WifiOff, CheckCircle2, AlertTriangle, Info, PartyPopper, Video, MessageCircle, ShieldCheck, ChevronRight,
  Radio, CircleDot,
} from 'lucide-react';
import { get, post, patch } from '../api';
import { useApp } from '../ctx';
import { PAGE_PATHS, PAGE_TITLES, cls, timeAgo, dateStr } from '../lib';
import { Drawer, Badge } from './ui';
import AgentChat from './AgentChat';
import Mascot from './Mascot';

const NAV_GROUPS = [
  { label: '总览', items: [{ to: '/', label: '驾驶舱', icon: LayoutDashboard, end: true, key: 'dashboard' }] },
  { label: 'AI 中枢', items: [{ to: '/agent', label: '智能体中心', icon: Bot, key: 'agent', ai: true }] },
  {
    label: '增长运营',
    items: [
      { to: '/campaigns', label: '运营策划', icon: CalendarHeart, key: 'campaigns' },
      { to: '/content', label: '内容中心', icon: PenTool, key: 'content' },
      { to: '/video', label: '视频工坊', icon: Clapperboard, key: 'video' },
      { to: '/products', label: '商品中心', icon: Package, key: 'products' },
      { to: '/assets', label: '素材中心', icon: FolderOpen, key: 'assets' },
    ],
  },
  {
    label: '客户与数据',
    items: [
      { to: '/analytics', label: '数据分析', icon: ChartNoAxesCombined, key: 'analytics' },
      { to: '/service', label: '智能客服', icon: MessagesSquare, key: 'service' },
      { to: '/tasks', label: '任务中心', icon: ListChecks, key: 'tasks' },
    ],
  },
  { label: '系统', items: [{ to: '/settings', label: '团队与设置', icon: Settings, key: 'settings' }] },
];

const NOTIF_ICON: Record<string, any> = { campaign: PartyPopper, warning: AlertTriangle, service: MessageCircle, asset: FolderOpen, agent: Sparkles, video: Video, info: Info };

function loadStoredPair() {
  try {
    const raw = sessionStorage.getItem('xc_pair');
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p?.sessionId && p?.hostKey && Date.parse(p.expiresAt) > Date.now()) return p;
    sessionStorage.removeItem('xc_pair');
  } catch { /* ignore */ }
  return null;
}

export default function Layout() {
  const { refreshKey, bumpRefresh, toast, openAgent, agentOpen, closeAgent, agentPrompt } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [meta, setMeta] = useState<any>({ counts: {}, store: { name: '星次元杂货铺' }, unreadNotifications: 0, engine: '本地智能引擎', llmReady: false });
  const [navOpen, setNavOpen] = useState(false);
  const [pairOpen, setPairOpen] = useState(false);
  const [pair, setPair] = useState<any>(() => loadStoredPair());
  const [creating, setCreating] = useState(false);
  const [mobileOnline, setMobileOnline] = useState(false);
  const [wsState, setWsState] = useState<'closed' | 'connecting' | 'open'>('closed');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const pageKey = Object.entries(PAGE_PATHS).find(([, p]) => p === location.pathname)?.[0] || 'dashboard';
  const pageTitle = PAGE_TITLES[pageKey] || '驾驶舱';

  useEffect(() => {
    get('/meta').then(setMeta).catch(() => {});
  }, [refreshKey, location.pathname]);

  useEffect(() => { setNavOpen(false); setNotifOpen(false); }, [location.pathname]);

  const connectWs = useCallback((p: any) => {
    try { wsRef.current?.close(); } catch { /* ignore */ }
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/ws?session=${encodeURIComponent(p.sessionId)}&role=desktop&hostKey=${encodeURIComponent(p.hostKey)}`);
    wsRef.current = ws;
    setWsState('connecting');
    ws.onopen = () => setWsState('open');
    ws.onmessage = (ev) => {
      let m: any;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.type === 'presence') { setMobileOnline(Number(m.mobile) > 0); return; }
      if (m.type === 'remote:navigate') {
        navigate(PAGE_PATHS[m.page] || '/');
        toast(m.message || '手机遥控已切换页面', 'info');
        bumpRefresh();
        return;
      }
      if (m.type === 'remote:refresh') {
        bumpRefresh();
        toast(m.message || '手机端已更新数据', 'info');
        return;
      }
      if (m.type === 'remote:agent') {
        bumpRefresh();
        toast(m.message || '手机端指令已执行完成', 'success');
      }
    };
    ws.onclose = () => { setWsState('closed'); setMobileOnline(false); };
    ws.onerror = () => { setWsState('closed'); };
  }, [navigate, toast, bumpRefresh]);

  useEffect(() => {
    const stored = loadStoredPair();
    if (stored) connectWs(stored);
    return () => { try { wsRef.current?.close(); } catch { /* ignore */ } };
  }, [connectWs]);

  const createPair = useCallback(async () => {
    setCreating(true);
    try {
      const data = await post('/pair/create', { deviceName: '手机遥控器' });
      const p = { sessionId: data.sessionId, hostKey: data.hostKey, token: data.token, mobileUrl: data.mobileUrl, qrDataUrl: data.qrDataUrl, expiresAt: data.expiresAt, lanIp: data.lanIp };
      sessionStorage.setItem('xc_pair', JSON.stringify(p));
      setPair(p);
      connectWs(p);
      return p;
    } catch (e: any) {
      toast(e.message || '生成二维码失败', 'error');
      return null;
    } finally {
      setCreating(false);
    }
  }, [connectWs, toast]);

  const openPairModal = () => {
    setPairOpen(true);
    const cur = loadStoredPair();
    if (!cur) createPair();
    else if (!pair || pair.sessionId !== cur.sessionId) { setPair(cur); connectWs(cur); }
  };

  const stopPair = () => {
    try { wsRef.current?.close(); } catch { /* ignore */ }
    wsRef.current = null;
    sessionStorage.removeItem('xc_pair');
    setPair(null);
    setMobileOnline(false);
    setWsState('closed');
    toast('已断开手机遥控连接', 'info');
  };

  const refreshPair = async () => {
    try { wsRef.current?.close(); } catch { /* ignore */ }
    const p = await createPair();
    if (p) toast('二维码已刷新', 'success');
  };

  const copyUrl = async () => {
    if (!pair?.mobileUrl) return;
    try { await navigator.clipboard.writeText(pair.mobileUrl); toast('遥控链接已复制', 'success'); }
    catch { toast('复制失败，请手动选择链接复制', 'warning'); }
  };

  const loadNotifs = async () => {
    try { const d = await get('/notifications'); setNotifs(d.notifications || []); } catch { /* ignore */ }
  };
  const toggleNotifs = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) loadNotifs();
  };
  const markRead = async (n: any) => {
    if (!n.read) { await patch(`/notifications/${n.id}/read`); loadNotifs(); bumpRefresh(); }
  };
  const markAllRead = async () => {
    await post('/notifications/read-all');
    loadNotifs(); bumpRefresh(); toast('全部消息已标为已读', 'success');
  };

  useEffect(() => {
    if (!notifOpen) return;
    const onDoc = (e: MouseEvent) => { if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [notifOpen]);

  const badgeFor = (key: string) => {
    if (key === 'products') return meta.counts?.products;
    if (key === 'assets') return meta.counts?.assets;
    if (key === 'tasks') return meta.counts?.tasks;
    if (key === 'service') return meta.counts?.conversations;
    return undefined;
  };
  const now = new Date();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateLabel = `${now.getMonth() + 1}月${now.getDate()}日 · ${weekdays[now.getDay()]}`;

  return (
    <div className="app-shell">
      {navOpen && <div className="sidebar-overlay" onClick={() => setNavOpen(false)} />}
      <aside className={cls('sidebar', navOpen && 'open')}>
        <div className="sidebar-stars" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        <div className="brand" onClick={() => navigate('/')}>
          <div className="brand-logo"><Mascot size={46} /></div>
          <div>
            <div className="brand-name">星次元<span>STARMOE</span></div>
            <div className="brand-sub">AI 电商智能体驾驶舱</div>
          </div>
          <button className="sidebar-close" onClick={() => setNavOpen(false)} aria-label="关闭导航"><X size={18} /></button>
        </div>

        <nav className="nav">
          {NAV_GROUPS.map((g) => (
            <div className="nav-group" key={g.label}>
              <div className="nav-label">{g.label}</div>
              {g.items.map((it: any) => {
                const Icon = it.icon;
                const count = badgeFor(it.key);
                return (
                  <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cls('nav-item', isActive && 'active')}>
                    <span className="nav-icon"><Icon size={18} /></span>
                    <span className="nav-text">{it.label}</span>
                    {it.ai && <span className="nav-ai">AI</span>}
                    {count !== undefined && count > 0 && <span className={cls('nav-count', it.key === 'service' && 'alert')}>{count}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className="side-remote-btn" onClick={openPairModal}>
            <span className="side-remote-icon"><Smartphone size={18} /></span>
            <span><strong>手机扫码遥控</strong><small>{mobileOnline ? '手机已连接 · 点击查看' : '扫码用手机操控整个应用'}</small></span>
            <ChevronRight size={15} />
          </button>
          <div className="side-mascot-card">
            <div className="side-mascot-avatar"><Mascot size={52} mood="wink" /></div>
            <div className="side-mascot-info">
              <strong>小星 <span className="online-dot" /> 在线</strong>
              <small>{meta.llmReady ? `${meta.engine} 已接入` : '本地智能引擎 · 20 个工具'}</small>
            </div>
          </div>
          <div className="sidebar-foot">STARMOE COCKPIT · v1.0</div>
        </div>
      </aside>

      <div className="main-wrap">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setNavOpen(true)} aria-label="打开导航"><Menu size={20} /></button>
          <div className="topbar-title">
            <span className="topbar-crumb">驾驶舱导航 <ChevronRight size={12} /> {pageTitle}</span>
            <strong>{pageTitle}</strong>
          </div>
          <div className="topbar-right">
            <span className="date-chip">{dateLabel}</span>
            <button className="engine-pill" onClick={() => navigate('/settings')} title="查看 AI 引擎配置">
              <span className="pulse-dot" /> {meta.llmReady ? `大模型 · ${meta.engine}` : 'AI 在线 · 本地引擎'}
            </button>
            <button className="btn btn-ai btn-sm" onClick={() => openAgent()}><Sparkles size={15} /> 唤醒小星</button>
            <button className="btn btn-soft btn-sm remote-top-btn" onClick={openPairModal}>
              <Smartphone size={15} /> 手机遥控 {mobileOnline && <i className="online-dot" />}
            </button>
            <div className="notif-wrap" ref={notifRef}>
              <button className={cls('icon-btn bell-btn', notifOpen && 'active')} onClick={toggleNotifs} aria-label="通知">
                <Bell size={19} />
                {meta.unreadNotifications > 0 && <span className="bell-badge">{meta.unreadNotifications > 9 ? '9+' : meta.unreadNotifications}</span>}
              </button>
              {notifOpen && (
                <div className="notif-pop">
                  <div className="notif-head">
                    <strong>消息通知</strong>
                    <button className="link-btn" onClick={markAllRead}>全部已读</button>
                  </div>
                  <div className="notif-list">
                    {notifs.length === 0 && <div className="notif-empty">暂时没有新消息</div>}
                    {notifs.map((n) => {
                      const Icon = NOTIF_ICON[n.type] || Info;
                      return (
                        <button key={n.id} className={cls('notif-item', !n.read && 'unread')} onClick={() => markRead(n)}>
                          <span className={`notif-icon type-${n.type}`}><Icon size={15} /></span>
                          <span className="notif-main"><strong>{n.title}</strong><small>{n.body}</small><em>{timeAgo(n.created_at)}</em></span>
                          {!n.read && <i className="unread-dot" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <button className="user-chip" onClick={() => navigate('/settings')}>
              <span className="user-avatar">林</span>
              <span className="user-meta"><strong>林小星</strong><small>超级管理员</small></span>
            </button>
          </div>
        </header>
        <main className="page" key={location.pathname}>
          <Outlet />
        </main>
      </div>

      {/* 全局小星抽屉 */}
      <Drawer open={agentOpen} onClose={closeAgent} title="小星 · AI 运营总控" subtitle="随时待命，直接告诉我目标" width={540} className="agent-drawer">
        <AgentChat compact initialPrompt={agentPrompt} />
      </Drawer>

      {/* 手机遥控二维码弹窗 */}
      {pairOpen && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setPairOpen(false); }}>
          <div className="modal-card pair-modal" role="dialog" aria-modal="true">
            <div className="modal-head">
              <div>
                <h3><Smartphone size={19} /> 手机扫码遥控</h3>
                <p>手机与电脑连接同一 Wi-Fi，扫码即可实时操控整个驾驶舱</p>
              </div>
              <button className="icon-btn" onClick={() => setPairOpen(false)} aria-label="关闭"><X size={18} /></button>
            </div>
            <div className="modal-body pair-body">
              <div className="qr-panel">
                {creating || !pair ? (
                  <div className="qr-loading"><RefreshCw size={26} className="spin" /><span>正在生成专属二维码…</span></div>
                ) : (
                  <>
                    <div className="qr-frame"><img src={pair.qrDataUrl} alt="手机遥控二维码" /></div>
                    <div className={cls('pair-status', mobileOnline && 'online')}>
                      {mobileOnline ? <><Wifi size={14} /> 手机已连接 · 实时同步中</> : <><QrCode size={14} /> 等待手机扫码…</>}
                    </div>
                    <div className="qr-expire">有效期至 {new Date(pair.expiresAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} · 手机每次操作自动续期</div>
                  </>
                )}
              </div>
              <div className="pair-info">
                <div className="pair-steps">
                  <div className="pair-step"><span>1</span><div><strong>打开手机相机或微信扫一扫</strong><small>扫描左侧二维码，在浏览器中打开遥控器</small></div></div>
                  <div className="pair-step"><span>2</span><div><strong>手机与电脑保持同一 Wi-Fi</strong><small>若无法访问，请检查电脑防火墙是否允许 {new URL(pair?.mobileUrl || 'http://localhost').port || '11217'} 端口</small></div></div>
                  <div className="pair-step"><span>3</span><div><strong>开始遥控整个应用</strong><small>切换页面、下达 AI 指令、商品上下架、任务流转、客服回复、内容创作、视频渲染</small></div></div>
                </div>
                <div className="pair-link-box">
                  <label>手机访问链接</label>
                  <div className="pair-link-row">
                    <code>{pair?.mobileUrl || '生成中…'}</code>
                    <button className="icon-btn" onClick={copyUrl} title="复制链接"><Copy size={15} /></button>
                  </div>
                  {pair?.mobileUrl?.includes('127.0.0.1') && <small className="pair-warn">未检测到局域网 IP，请确认电脑已连接 Wi-Fi 或热点。</small>}
                </div>
                <div className="pair-actions">
                  <button className="btn btn-ghost btn-sm" onClick={refreshPair} disabled={creating}><RefreshCw size={14} className={creating ? 'spin' : ''} /> 刷新二维码</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => { if (pair?.mobileUrl) window.open(pair.mobileUrl, '_blank'); }} disabled={!pair}><Smartphone size={14} /> 本机预览手机端</button>
                  {pair && <button className="btn btn-danger-soft btn-sm" onClick={stopPair}><WifiOff size={14} /> 断开连接</button>}
                </div>
                <div className={cls('pair-ws-state', wsState === 'open' && 'ok')}>
                  <CircleDot size={13} /> 实时通道：{wsState === 'open' ? '已连接' : wsState === 'connecting' ? '连接中…' : '未连接'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
