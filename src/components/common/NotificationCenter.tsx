import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { formatRelativeTimestamp } from '../../data/demoData';
import { InAppNotification } from '../../types/floodlens';
import { AlertLevelIndicator } from './SeverityBadge';

interface NotificationCenterProps {
  notifications: InAppNotification[];
  unreadCount: number;
  isLiveDatabase: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenAlertsCenter: () => void;
  onOpenNotification?: (notification: InAppNotification) => void;
}

export function NotificationCenter({
  notifications,
  unreadCount,
  isLiveDatabase,
  onMarkRead,
  onMarkAllRead,
  onOpenAlertsCenter,
  onOpenNotification,
}: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
      >
        <Bell
          className={`h-4 w-4 ${unreadCount > 0 ? 'text-blue-700' : 'text-slate-500'}`}
          aria-hidden="true"
        />
        {unreadCount > 0 && (
          <span className="font-mono text-xs font-bold text-red-700 tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="In-app alert notifications"
          className="absolute right-0 mt-2 w-[min(24rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-white shadow-lg z-50 overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <p className="font-display text-xs font-semibold text-slate-900">
                In-App Alert Notifications
              </p>
              <p className="text-[11px] text-slate-500">
                {isLiveDatabase
                  ? 'Live PostgreSQL alert feed'
                  : 'Demo alert feed (local simulation only)'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No notifications yet. New Advisory, Warning, and Emergency alerts will appear here.
              </div>
            ) : (
              notifications.slice(0, 15).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (!item.isRead) onMarkRead(item.id);
                    setOpen(false);
                    if (onOpenNotification) {
                      onOpenNotification(item);
                    } else {
                      onOpenAlertsCenter();
                    }
                  }}
                  className={`w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                    item.isRead ? 'bg-white' : 'bg-blue-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <AlertLevelIndicator level={item.level} />
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatRelativeTimestamp(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-slate-900">
                    {!item.isRead && (
                      <span
                        className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-blue-700 align-middle"
                        aria-label="Unread"
                      />
                    )}
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                    {item.message}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-right">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAlertsCenter();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              <span>Open Alerts Center</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
