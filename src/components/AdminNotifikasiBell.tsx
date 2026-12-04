import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { subscribeToNotifikasi } from '../lib/notifikasiFirebase';
import type { NotifikasiItem } from '../types/notifikasi';

interface AdminNotifikasiBellProps {
  isAdmin: boolean;
  adminUid: string;
  onOpenModal: () => void;
  onNotificationsChange?: (items: NotifikasiItem[]) => void;
}

export function AdminNotifikasiBell({
  isAdmin,
  adminUid,
  onOpenModal,
  onNotificationsChange,
}: AdminNotifikasiBellProps) {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!isAdmin || !adminUid) {
      setUnreadCount(0);
      onNotificationsChange?.([]);
      return;
    }

    const unsubscribe = subscribeToNotifikasi(
      (items) => {
        const unread = items.filter((n) => !n.dibaca).length;
        setUnreadCount(unread);
        if (onNotificationsChange) {
          onNotificationsChange(items);
        }
      },
      () => {
        // silent on error
      },
    );

    return () => {
      unsubscribe();
    };
  }, [isAdmin, adminUid, onNotificationsChange]);

  if (!isAdmin) return null;

  return (
    <button
      type="button"
      onClick={onOpenModal}
      title={`Notifikasi Admin Utama (${unreadCount} belum dibaca)`}
      aria-label={`Notifikasi Admin Utama: ${unreadCount} peringatan baru`}
      className="relative inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 active:scale-95 px-2.5 text-amber-300 ring-1 ring-amber-400/40 transition-all shadow-xs cursor-pointer"
    >
      <div className="relative">
        <ShieldAlert className="h-4 w-4 text-amber-300" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
          </span>
        )}
      </div>

      <span className="hidden md:inline font-display text-[11px] font-bold text-amber-200">
        Alert Admin
      </span>

      {unreadCount > 0 && (
        <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] leading-none font-bold text-white tabular-nums shadow-xs">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
}
