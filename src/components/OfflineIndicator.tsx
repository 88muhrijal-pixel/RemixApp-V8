import { useEffect, useRef, useState } from 'react';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { subscribeToFirestoreSync } from '../lib/firebase';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const [justReconnected, setJustReconnected] = useState(false);
  const [syncingPending, setSyncingPending] = useState(false);
  const wasOfflineRef = useRef(!isOnline);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      setJustReconnected(false);
      return;
    }

    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setJustReconnected(true);
      setSyncingPending(true);

      const unsubSync = subscribeToFirestoreSync(() => {
        setSyncingPending(false);
      });

      const timer = window.setTimeout(() => {
        setJustReconnected(false);
        setSyncingPending(false);
      }, 4500);

      return () => {
        unsubSync();
        window.clearTimeout(timer);
      };
    }
  }, [isOnline]);

  if (isOnline && !justReconnected) {
    return null;
  }

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-xl border border-amber-400/50 bg-amber-500/95 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg backdrop-blur-md"
      >
        <CloudOff className="h-4 w-4 shrink-0" />
        <span>
          Mode Offline — Data cache lokal aktif &amp; perubahan otomatis disinkronkan saat online.
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-600/95 px-3.5 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md"
    >
      {syncingPending ? (
        <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
      ) : (
        <Wifi className="h-3.5 w-3.5 shrink-0" />
      )}
      <span>
        {syncingPending
          ? 'Kembali Online — Menyinkronkan perubahan lokal ke server...'
          : 'Kembali Online — Data telah tersinkron dengan server.'}
      </span>
    </div>
  );
}
