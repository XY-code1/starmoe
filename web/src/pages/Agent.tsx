import React, { useEffect, useState } from 'react';
import { Sparkles, Wrench, History, Plus, ChevronDown, ChevronUp, Cpu, ShieldCheck, Clock, ArrowUpRight, Bot, Zap } from 'lucide-react';
import { get } from '../api';
import { useApp } from '../ctx';
import { PageHeader, Badge, EmptyState, Spinner } from '../components/ui';
import AgentChat from '../components/AgentChat';
import Mascot from '../components/Mascot';
import { cls, timeAgo } from '../lib';

export default function Agent() {
  const { refreshKey, openAgent } = useApp();
  const [cap, setCap] = useState<any>({ tools: [], runs: [], examples: [], engine: '本地智能引擎', llmReady: false });
  const [loading, setLoading] = useState(true);
  const [showAllTools, setShowAllTools] = useState(false);
  const [selectedRun, setSelectedRun] = useState<any>(null);
  const [chatKey, setChatKey] = useState(0);

  const load = async () => {
    try {
      const d = await get('/agent/capabilities');
      setCap(d);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [refreshKey]);

  const newChat = () => { setSelectedRun(null); setChatKey((k) => k + 1); };
  const openRun = (r: any) => { setSelectedRun(r); setChatKey((k) => k + 1); };
  const tools = cap.tools || [];
  const shownTools = showAllTools ? tools : tools.slice(0, 10);

  return (
    <div className="agent-page">
      <PageHeader
        title="智能体中心"
        subtitle="小星会自主理解目标、拆解步骤、调用业务工具并直接执行。你只需要说出目标，剩下的交给它。"
        icon={<Bot size={24} />}
        actions={<button className="btn btn-soft" onClick={newChat}><Plus size={16} /> 新对话</button>}
        badge={<Badge tone={cap.llmReady ? 'mint' : 'violet'} dot>{cap.llmReady ? `大模型 · ${cap.engine}` : '本地智能引擎'}</Badge>}
      />
      <div className="agent-layout">
        <aside className="agent-side">
          <div className="card agent-profile">
            <div className="agent-profile-bg" />
            <div className="agent-profile-top">
              <div className="agent-profile-mascot"><Mascot size={104} float /></div>
              <div className="agent-profile-info">
                <div className="agent-level">LV.8 · 运营大师</div>
                <h3>小星</h3>
                <p>星次元 AI 运营总控</p>
              </div>
            </div>
            <div className="agent-profile-stats">
              <div><strong>{tools.length || 20}</strong><small>业务工具</small></div>
              <div><strong>{(cap.runs || []).length}</strong><small>执行记录</small></div>
              <div><strong>7×24</strong><small>在线待命</small></div>
            </div>
            <div className="agent-profile-engine">
              <span className="engine-row"><Cpu size={14} /> 当前引擎 <b>{cap.llmReady ? cap.engine : '本地智能引擎'}</b></span>
              <span className="engine-note"><ShieldCheck size={13} /> 写操作直接执行并记录审计日志</span>
            </div>
          </div>

          <div className="card agent-tools">
            <div className="side-card-head"><h4><Wrench size={15} /> 可调用工具</h4><Badge tone="violet">{tools.length || 20}</Badge></div>
            <div className="tool-chips">
              {shownTools.map((t: any) => <span key={t.name} className="tool-chip" title={t.name}>{t.label}</span>)}
            </div>
            {tools.length > 10 && (
              <button className="link-btn tools-toggle" onClick={() => setShowAllTools((v) => !v)}>
                {showAllTools ? <>收起 <ChevronUp size={13} /></> : <>展开全部 {tools.length} 个工具 <ChevronDown size={13} /></>}
              </button>
            )}
          </div>

          <div className="card agent-history">
            <div className="side-card-head"><h4><History size={15} /> 执行记录</h4><span className="muted-sm">最近 {Math.min((cap.runs || []).length, 20)} 条</span></div>
            <div className="history-list">
              {loading && <div className="side-loading"><Spinner size={16} label="加载中…" /></div>}
              {!loading && !(cap.runs || []).length && <EmptyState icon={<Zap size={22} />} title="还没有执行记录" desc="在右侧告诉小星你的第一个目标吧" />}
              {(cap.runs || []).slice(0, 12).map((r: any) => (
                <button key={r.id} className={cls('history-item', selectedRun?.id === r.id && 'active')} onClick={() => openRun(r)}>
                  <span className="history-dot"><Sparkles size={13} /></span>
                  <span className="history-main">
                    <strong>{r.title}</strong>
                    <small><Clock size={11} /> {timeAgo(r.created_at)} · {r.steps?.length || 0} 步 · {r.engine}</small>
                  </span>
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </div>
          </div>
        </aside>

        <section className="card agent-main">
          <AgentChat key={chatKey} loadedRun={selectedRun} onRunDone={() => { setSelectedRun(null); load(); }} />
        </section>
      </div>
    </div>
  );
}
