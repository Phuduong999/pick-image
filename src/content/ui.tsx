import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';

// Simple Mantine-like notifications inside Shadow DOM
// Expose global functions to trigger notifications from picker/content

type Toast = {
  id: string;
  title?: string;
  message: string;
  color?: 'teal' | 'red' | 'blue' | 'yellow';
  autoClose?: number; // ms
};

let rootMounted = false;
let enqueueToast: ((t: Omit<Toast, 'id'>) => void) | null = null;

function getHost(): HTMLElement {
  const EXISTING_ID = '__qis_ui_host__';
  let host = document.getElementById(EXISTING_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = EXISTING_ID;
    host.style.all = 'initial'; // reduce style bleed
    document.documentElement.appendChild(host);
  }
  return host;
}

function createShadowRoot(host: HTMLElement): ShadowRoot {
  return host.shadowRoot || host.attachShadow({ mode: 'open' });
}

function ToastItem({ toast, onClose }: { toast: Toast; onClose: (id: string) => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 10);
    let auto: number | undefined;
    if (toast.autoClose !== 0) {
      auto = window.setTimeout(() => onClose(toast.id), toast.autoClose ?? 2500);
    }
    return () => {
      clearTimeout(t);
      if (auto) clearTimeout(auto);
    };
  }, [toast, onClose]);

  const palette: Record<string, { bg: string; fg: string; border: string; icon: string }> = {
    teal: { bg: '#e6fcf5', fg: '#0c8570', border: '#96f2d7', icon: '#12b886' },
    red: { bg: '#fff5f5', fg: '#c92a2a', border: '#ffc9c9', icon: '#fa5252' },
    blue: { bg: '#e7f5ff', fg: '#1c7ed6', border: '#a5d8ff', icon: '#228be6' },
    yellow: { bg: '#fff9db', fg: '#9c6b00', border: '#ffe8a1', icon: '#fcc419' },
  };
  const c = palette[toast.color || 'teal'];

  return (
    <div
      style={{
        transform: `translateY(${show ? '0' : '-8px'})`,
        opacity: show ? 1 : 0,
        transition: 'all 120ms ease',
        background: c.bg,
        color: c.fg,
        border: `1px solid ${c.border}`,
        borderRadius: 8,
        boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
        padding: '10px 12px',
        minWidth: 260,
        maxWidth: 360,
        overflow: 'hidden',
      }}
    >
      {toast.title && (
        <div style={{ fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 999, background: c.icon }} />
          {toast.title}
        </div>
      )}
      <div style={{ fontSize: 13, lineHeight: 1.4 }}>{toast.message}</div>
    </div>
  );
}

function NotificationsRoot() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [batchCount, setBatchCount] = useState<number | null>(null);

  useEffect(() => {
    enqueueToast = (t) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, autoClose: 2500, ...t }]);
    };
    return () => {
      enqueueToast = null;
    };
  }, []);

  const remove = (id: string) => setToasts((prev) => prev.filter((x) => x.id !== id));

  return (
    <>
      <div
        style={{
          position: 'fixed',
          top: 12,
          right: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          zIndex: 2147483647,
          pointerEvents: 'none',
        }}
      >
        {toasts.map((t) => (
          <div key={t.id} style={{ pointerEvents: 'auto' }}>
            <ToastItem toast={t} onClose={remove} />
          </div>
        ))}
      </div>

      {batchCount !== null && (
        <div
          style={{
            position: 'fixed',
            top: 12,
            left: 12,
            zIndex: 2147483647,
            pointerEvents: 'none',
            background: 'rgba(231, 245, 255, 0.85)',
            color: '#1c7ed6',
            border: '1px solid #a5d8ff',
            borderRadius: 8,
            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            padding: '8px 12px',
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          Saved: {batchCount}
        </div>
      )}
    </>
  );
}

export function ensureContentUI() {
  if (rootMounted) return;
  try {
    const host = getHost();
    const shadow = createShadowRoot(host);
    const mountEl = document.createElement('div');
    shadow.appendChild(mountEl);
    const root = ReactDOM.createRoot(mountEl);

    // Listen for batch updates
    window.addEventListener('qis-batch', (e: any) => {
      const value = e?.detail?.value as number | null;
      // Re-render by updating a data attribute; React component will read via event? Instead, rely on global state.
    });

    root.render(
      <React.StrictMode>
        <NotificationsRoot />
      </React.StrictMode>
    );
    rootMounted = true;
  } catch (e) {
    // fallback: ignore errors
    console.warn('Failed to mount content UI root', e);
  }
}

export function notify(opts: { title?: string; message: string; color?: Toast['color']; autoClose?: number }) {
  ensureContentUI();
  if (enqueueToast) enqueueToast(opts);
}

// Batch counter control via custom events to avoid tight coupling
export function showBatchCounter(initial = 0) {
  ensureContentUI();
  window.dispatchEvent(new CustomEvent('qis-batch', { detail: { value: initial } }));
}
export function hideBatchCounter() {
  ensureContentUI();
  window.dispatchEvent(new CustomEvent('qis-batch', { detail: { value: null } }));
}
export function updateBatchCounter(value: number) {
  ensureContentUI();
  window.dispatchEvent(new CustomEvent('qis-batch', { detail: { value } }));
}

