import { Check, CheckCheck, X } from 'lucide-react';
import type { AlertRecord } from '../../shared/types.ts';
import { formatTimestamp } from '../lib/format.ts';
import { AlertSeverityLabel, SampleMarker } from './StatusIndicators.tsx';

interface NotificationsDrawerProps {
  open: boolean;
  alerts: AlertRecord[];
  timezone: string;
  onClose: () => void;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onOpenEvent: (eventId: string) => void;
}

export function NotificationsDrawer({
  open,
  alerts,
  timezone,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onOpenEvent,
}: NotificationsDrawerProps) {
  if (!open) return null;

  const unreadCount = alerts.filter((a) => !a.isRead).length;

  return (
    <div
      className="fixed inset-0 z-[950] bg-black/60 flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Operational notifications"
    >
      <div
        className="w-full max-w-md h-full bg-[#0d1522] border-l border-slate-800 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Notifications & Alerts</h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {unreadCount} unacknowledged · {alerts.length} total
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void onMarkAllRead()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-sky-300 hover:text-sky-200 hover:bg-slate-800 rounded transition-colors whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Acknowledge all</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
          {alerts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No operational alerts recorded.
            </div>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className={`px-5 py-4 transition-colors ${
                  alert.isRead ? 'bg-transparent opacity-75' : 'bg-[#111c2f]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <AlertSeverityLabel severity={alert.severity} />
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-slate-400 capitalize">{alert.category}</span>
                    {alert.isSample && (
                      <>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <SampleMarker />
                      </>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-slate-500">
                    {formatTimestamp(alert.createdAt, timezone).slice(0, 17)}
                  </span>
                </div>

                <div className="text-xs font-semibold text-slate-100 mt-1.5">
                  {alert.title}
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {alert.message}
                </p>

                <div className="flex items-center justify-between gap-3 mt-3 text-[11px]">
                  {alert.eventId ? (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenEvent(alert.eventId!);
                        onClose();
                      }}
                      className="text-sky-400 hover:text-sky-300 font-medium"
                    >
                      Open {alert.eventName ? alert.eventName.slice(0, 28) : alert.eventId}
                    </button>
                  ) : (
                    <span />
                  )}

                  {alert.isRead ? (
                    <span className="text-slate-500">
                      Acknowledged{alert.acknowledgedBy ? ` by ${alert.acknowledgedBy}` : ''}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onMarkRead(alert.id)}
                      className="inline-flex items-center gap-1 text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded transition-colors"
                    >
                      <Check className="w-3 h-3" />
                      <span>Acknowledge</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
