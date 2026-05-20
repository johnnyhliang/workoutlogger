'use client';

import { useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'rest_timer_end';

declare global {
  interface WindowEventMap {
    'rest:start': CustomEvent<{ seconds?: number; label?: string }>;
  }
}

export function startRest(seconds = 180, label?: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('rest:start', { detail: { seconds, label } }));
}

export function RestTimer() {
  const [endTime, setEndTime] = useState<number | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [label, setLabel] = useState<string>('Rest');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Restore timer from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const { end, lbl } = JSON.parse(stored);
        const left = Math.round((end - Date.now()) / 1000);
        if (left > 0) {
          setEndTime(end);
          setRemaining(left);
          setLabel(lbl ?? 'Rest');
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    function onStart(e: WindowEventMap['rest:start']) {
      const sec = e.detail?.seconds ?? 180;
      const end = Date.now() + sec * 1000;
      setEndTime(end);
      setRemaining(sec);
      setLabel(e.detail?.label ?? 'Rest');
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ end, lbl: e.detail?.label ?? 'Rest' })); } catch {}
    }
    window.addEventListener('rest:start', onStart);
    return () => window.removeEventListener('rest:start', onStart);
  }, []);

  useEffect(() => {
    if (remaining == null) return;
    if (remaining <= 0) {
      localStorage.removeItem(STORAGE_KEY);
      if (typeof navigator !== 'undefined') navigator.vibrate?.([100, 50, 100]);
      try {
        const audioCtx = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.value = 880;
        gain.gain.value = 0.15;
        osc.connect(gain).connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.25);
      } catch {}
      const t = setTimeout(() => setRemaining(null), 1200);
      return () => clearTimeout(t);
    }
    intervalRef.current = setInterval(() => {
      // Recompute from endTime so drift doesn't accumulate
      if (endTime != null) {
        const left = Math.round((endTime - Date.now()) / 1000);
        setRemaining(left <= 0 ? 0 : left);
      }
    }, 500);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [remaining, endTime]);

  function adjust(delta: number) {
    const newEnd = (endTime ?? Date.now()) + delta * 1000;
    setEndTime(newEnd);
    setRemaining((r) => r == null ? r : Math.max(0, r + delta));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ end: newEnd, lbl: label })); } catch {}
  }

  function dismiss() {
    setRemaining(null);
    setEndTime(null);
    localStorage.removeItem(STORAGE_KEY);
  }

  if (remaining == null) return null;

  const mm = Math.max(0, Math.floor(remaining / 60));
  const ss = Math.max(0, remaining % 60).toString().padStart(2, '0');
  const done = remaining <= 0;

  return (
    <div className="fixed bottom-20 left-0 right-0 z-50 flex justify-center px-4 pointer-events-none">
      <div
        className={`pointer-events-auto rounded-2xl shadow-xl border px-4 py-3 flex items-center gap-3 ${
          done
            ? 'bg-emerald-500 border-emerald-400 text-black'
            : 'bg-[var(--color-card)] border-[var(--color-border)]'
        }`}
      >
        <div>
          <div className="text-xs opacity-70">{done ? 'GO' : label}</div>
          <div className="text-2xl font-bold tabular-nums leading-none">
            {mm}:{ss}
          </div>
        </div>
        {!done && (
          <div className="flex gap-1">
            <button type="button" onClick={() => adjust(-30)} className="w-9 h-9 rounded-lg bg-neutral-900 text-sm">−30</button>
            <button type="button" onClick={() => adjust(30)} className="w-9 h-9 rounded-lg bg-neutral-900 text-sm">+30</button>
            <button type="button" onClick={dismiss} className="w-9 h-9 rounded-lg bg-neutral-900 text-sm">✕</button>
          </div>
        )}
      </div>
    </div>
  );
}
