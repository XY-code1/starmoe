import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Send, Sparkles, ChevronDown, CheckCircle2, XCircle, Clock, PartyPopper, FileText, ListChecks, Clapperboard,
  Package, ChartNoAxesCombined, MessagesSquare, Lightbulb, ArrowUpRight, RotateCcw, Loader2,
} from 'lucide-react';
import { post, get } from '../api';
import { useApp } from '../ctx';
import { MarkdownLite } from './ui';
import Mascot from './Mascot';
import { PAGE_PATHS, cls } from '../lib';

const FALLBACK_SUGGESTIONS = [
  '策划一场年货节活动，预算 8 万，并拆解任务',
  '分析近 30 天销售，给出 3 条建议并生成改进任务',
  '为银河小夜灯写 3 条小红书文案并排期',
  '把库存低于 30 的商品整理成补货任务',
  '给银河小夜灯做一条 15 秒种草视频并渲染',
  '处理未读客服消息，并总结客户最关心的问题',
];

const ART_ICON: Record<string, any> = {
  campaign: PartyPopper, content: FileText, task: ListChecks, video: Clapperboard, render: Clapperboard,
  product: Package, analysis: ChartNoAxesCombined, conversation: MessagesSquare,
};
const ART_TONE: Record<string, string> = {
  campaign: 'pink', content: 'violet', task: 'amber', video: 'sky', render: 'sky', product: 'mint', analysis: 'violet', conversation: 'rose',
};
const THINKING = ['正在理解你的目标…', '正在拆解任务步骤…', '正在调度业务工具…', '正在整理执行结果…'];

function StepTrace({ steps, engine, durationMs }: any) {
  return (
    <details className="trace" open={steps.length <= 3}>
      <summary>
        <span className="trace-summary-left"><Sparkles size={14} /> 执行轨迹 · {steps.length} 步</span>
        <span className="trace-meta">{engine} · {(Number(durationMs) / 1000).toFixed(1)}s <ChevronDown size={14} className="trace-chev" /></span>
      </summary>
      <div className="trace-list">
        {steps.map((s: any, i: number) => (
          <details key={i} className={cls('trace-step', s.status === 'failed' && 'failed')}>
            <summary>
              <span className="trace-index">{s.status === 'failed' ? <XCircle size={15} /> : <CheckCircle2 size={15} />}</span>
              <span className="trace-step-main">
                <strong>{s.label || s.tool}</strong>
                <small>{s.title}</small>
              </span>
              <span className="trace-ms"><Clock size={11} /> {s.durationMs}ms</span>
              <ChevronDown size={13} className="trace-chev" />
            </summary>
            <div className="trace-detail">
              {s.error ? <div className="trace-error">{s.error}</div> : (
                <pre>{JSON.stringify(s.result, null, 2)?.slice(0, 1400)}{JSON.stringify(s.result)?.length > 1400 ? '\n…' : ''}</pre>
              )}
            </div>
          </details>
        ))}
      </div>
    </details>
  );
}

export default function AgentChat({ compact = false, initialPrompt = null, loadedRun = null, onRunDone }: any) {
  const { toast, bumpRefresh, closeAgent } = useApp();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const [examples, setExamples] = useState<string[]>(FALLBACK_SUGGESTIONS);
  const [toolCount, setToolCount] = useState(20);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastSeq = useRef(0);
  const lastRunId = useRef<any>(null);

  useEffect(() => {
    get('/agent/capabilities').then((d) => {
      if (Array.isArray(d.examples) && d.examples.length) setExamples(d.examples);
      if (Array.isArray(d.tools)) setToolCount(d.tools.length);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!loading) { setThinkingIdx(0); return; }
    const t = setInterval(() => setThinkingIdx((i) => (i + 1) % THINKING.length), 1100);
    return () => clearInterval(t);
  }, [loading]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (loadedRun && loadedRun.id && loadedRun.id !== lastRunId.current) {
      lastRunId.current = loadedRun.id;
      setMessages([
        { id: `u-${loadedRun.id}`, role: 'user', text: loadedRun.prompt || loadedRun.title },
        { id: `a-${loadedRun.id}`, role: 'assistant', run: loadedRun },
      ]);
    }
  }, [loadedRun]);

  useEffect(() => {
    if (initialPrompt?.text && initialPrompt.seq !== lastSeq.current) {
      lastSeq.current = initialPrompt.seq;
      send(initialPrompt.text);
    }
  }, [initialPrompt]);

  const goArtifact = (a: any) => {
    if (a.page && PAGE_PATHS[a.page] !== undefined) {
      navigate(PAGE_PATHS[a.page]);
      if (compact) closeAgent?.();
    }
  };

  async function send(text?: string) {
    const prompt = (text ?? input).trim();
    if (!prompt || loading) return;
    setInput('');
    setLoading(true);
    const uid = `u-${Date.now()}`;
    const aid = `a-${Date.now()}`;
    setMessages((prev) => [...prev, { id: uid, role: 'user', text: prompt }, { id: aid, role: 'assistant', loading: true }]);
    try {
      const run = await post('/agent/chat', { prompt });
      setMessages((prev) => prev.map((m) => (m.id === aid ? { id: aid, role: 'assistant', run } : m)));
      bumpRefresh?.();
      onRunDone?.(run);
      const nav = (run.uiActions || []).find((a: any) => a.type === 'navigate');
      if (nav && PAGE_PATHS[nav.page]) {
        navigate(PAGE_PATHS[nav.page]);
        if (compact) closeAgent?.();
      }
    } catch (e: any) {
      setMessages((prev) => prev.map((m) => (m.id === aid ? { id: aid, role: 'assistant', error: e.message || '执行失败' } : m)));
      toast(e.message || '小星执行失败', 'error');
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const reset = () => { setMessages([]); setInput(''); inputRef.current?.focus(); };

  return (
    <div className={cls('agent-chat', compact && 'compact')}>
      <div className="chat-scroll" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="chat-welcome">
            <div className="welcome-mascot"><Mascot size={compact ? 108 : 138} float /></div>
            <h3>嗨，我是小星 <span className="wave">👋</span></h3>
            <p className="welcome-sub">你的 AI 运营总控。告诉我目标，我会自己拆解任务、调用工具并直接执行。</p>
            <div className="welcome-chips">
              <span className="mini-chip"><Sparkles size={13} /> {toolCount} 个业务工具</span>
              <span className="mini-chip"><Lightbulb size={13} /> 自主规划</span>
              <span className="mini-chip"><CheckCircle2 size={13} /> 执行到位</span>
            </div>
            <div className="suggest-grid">
              {examples.slice(0, compact ? 4 : 6).map((s, i) => (
                <button key={i} className="suggest-card" onClick={() => send(s)}>
                  <span className="suggest-num">0{i + 1}</span>
                  <span>{s}</span>
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => {
          if (m.role === 'user') {
            return (
              <div key={m.id} className="msg-row user">
                <div className="bubble user-bubble">{m.text}</div>
                <div className="msg-avatar user-avatar">我</div>
              </div>
            );
          }
          if (m.loading) {
            return (
              <div key={m.id} className="msg-row assistant">
                <div className="msg-avatar mascot-avatar"><Mascot size={34} mood="think" /></div>
                <div className="bubble assistant-bubble thinking-bubble">
                  <div className="thinking-dots"><i /><i /><i /></div>
                  <span>{THINKING[thinkingIdx]}</span>
                </div>
              </div>
            );
          }
          if (m.error) {
            return (
              <div key={m.id} className="msg-row assistant">
                <div className="msg-avatar mascot-avatar"><Mascot size={34} mood="think" /></div>
                <div className="bubble assistant-bubble error-bubble"><XCircle size={16} /> {m.error}</div>
              </div>
            );
          }
          const run = m.run || {};
          return (
            <div key={m.id} className="msg-row assistant">
              <div className="msg-avatar mascot-avatar"><Mascot size={34} /></div>
              <div className="assistant-content">
                <div className="bubble assistant-bubble">
                  <div className="assistant-name">小星 <span className="ai-tag">AI</span><span className="engine-tag">{run.engine || '本地智能引擎'}</span></div>
                  <MarkdownLite text={run.summary || ''} />
                </div>
                {!!(run.steps || []).length && <StepTrace steps={run.steps} engine={run.engine} durationMs={run.durationMs} />}
                {!!(run.artifacts || []).length && (
                  <div className="artifact-row">
                    {run.artifacts.map((a: any, i: number) => {
                      const Icon = ART_ICON[a.type] || Sparkles;
                      return (
                        <button key={i} className={cls('artifact-chip', `tone-${ART_TONE[a.type] || 'violet'}`)} onClick={() => goArtifact(a)}>
                          <Icon size={14} /> {a.label || '查看'} <ArrowUpRight size={13} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="composer">
        <div className="composer-box">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="告诉小星你想完成什么，例如：策划年货节活动并拆解任务…"
            disabled={loading}
          />
          <button className="send-btn" onClick={() => send()} disabled={loading || !input.trim()} aria-label="发送">
            {loading ? <Loader2 size={18} className="spin" /> : <Send size={17} />}
          </button>
        </div>
        <div className="composer-hint">
          <span>Enter 发送 · Shift + Enter 换行</span>
          {messages.length > 0 && <button className="link-btn" onClick={reset}><RotateCcw size={12} /> 新对话</button>}
        </div>
      </div>
    </div>
  );
}
