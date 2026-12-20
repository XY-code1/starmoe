import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import { Modal } from './components/ui';

type ToastType = 'success' | 'error' | 'info' | 'warning';
type Toast = { id: number; message: string; type: ToastType };

const AppCtx = createContext<any>(null);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<any>(null);
  const resolverRef = useRef<((v: boolean) => void) | null>(null);
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentPrompt, setAgentPrompt] = useState<{ text: string; seq: number } | null>(null);

  const bumpRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const toast = useCallback((message: string, type: ToastType = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);

  const confirm = useCallback((message: string, opts: any = {}) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setConfirmState({ message, title: opts.title || '请确认操作', confirmText: opts.confirmText || '确定', danger: opts.danger !== false });
    });
  }, []);

  const finishConfirm = (v: boolean) => {
    resolverRef.current?.(v);
    resolverRef.current = null;
    setConfirmState(null);
  };

  const openAgent = useCallback((prompt?: string) => {
    setAgentOpen(true);
    if (prompt) setAgentPrompt({ text: prompt, seq: Date.now() });
  }, []);
  const closeAgent = useCallback(() => { setAgentOpen(false); setAgentPrompt(null); }, []);

  useEffect(() => {
    const handler = (e: any) => openAgent(e.detail?.prompt);
    window.addEventListener('open-agent', handler as any);
    return () => window.removeEventListener('open-agent', handler as any);
  }, [openAgent]);

  return (
    <AppCtx.Provider value={{ refreshKey, bumpRefresh, toast, confirm, openAgent, closeAgent, agentOpen, agentPrompt }}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => {
          const Icon = t.type === 'success' ? CheckCircle2 : t.type === 'error' ? XCircle : t.type === 'warning' ? AlertTriangle : Info;
          return (
            <div key={t.id} className={`toast toast-${t.type}`}>
              <Icon size={18} />
              <span>{t.message}</span>
              <button className="toast-close" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} aria-label="关闭"><X size={14} /></button>
            </div>
          );
        })}
      </div>
      <Modal open={!!confirmState} onClose={() => finishConfirm(false)} title={confirmState?.title} size="sm" className="confirm-modal">
        {confirmState && (
          <>
            <div className={`confirm-body ${confirmState.danger ? 'danger' : ''}`}>
              <div className="confirm-icon"><AlertTriangle size={24} /></div>
              <p>{confirmState.message}</p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => finishConfirm(false)}>取消</button>
              <button className={`btn ${confirmState.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => finishConfirm(true)} autoFocus>{confirmState.confirmText}</button>
            </div>
          </>
        )}
      </Modal>
    </AppCtx.Provider>
  );
}
