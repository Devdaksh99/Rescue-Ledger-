import { Check, CheckCheck } from 'lucide-react';
import type { AlertRecord } from '../../shared/types.ts';
import { formatShortTime } from '../lib/format.ts';
import { AlertSeverityLabel, SampleMarker } from './StatusIndicators.tsx';
import { ContextualDrawer, EmptyState } from './ui/WorkspacePrimitives.tsx';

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
  const unreadCount = alerts.filter((a) => !a.isRead).length;

  return (
    <ContextualDrawer
      open={open}
      onClose={onClose}
      title="Alerts & Escalation"
      subtitle={`${unreadCount} unacknowledged · ${alerts.length} total`}
      ariaLabel="Operational notifications"
      headerActions={
        unreadCount > 0 ? (
          <button
            type="button"
            onClick={() => void onMarkAllRead()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#78A9E8] hover:text-[#F2F4F6] hover:bg-white/[0.06] rounded-md transition-colors whitespace-nowrap"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Acknowledge all</span>
          </button>
        ) : undefined
      }
    >
      <div className="divide-y divide-white/[0.06]">
        {alerts.length === 0 ? (
          <EmptyState
            title="No operational alerts"
            description="System alerts from event creation and disputed verification flags will appear here."
          />
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.id}
              className={`px-5 py-4 transition-colors ${
                alert.isRead ? 'opacity-65' : 'bg-[#1B232C]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <AlertSeverityLabel severity={alert.severity} />
                  <span className="text-white/20" aria-hidden="true">·</span>
                  <span className="text-[#75818D] capitalize">{alert.category}</span>
                  {alert.isSample && (
                    <>
                      <span className="text-white/20" aria-hidden="true">·</span>
                      <SampleMarker />
                    </>
                  )}
                </div>
                <span className="font-mono tabular-nums text-[10.5px] text-[#75818D]">
                  {formatShortTime(alert.createdAt, timezone)}
                </span>
              </div>

              <div className="text-[12.5px] font-medium text-[#F2F4F6] mt-1.5 leading-snug">
                {alert.title}
              </div>
              <p className="text-[12px] text-[#A6B0BA] mt-1 leading-relaxed">{alert.message}</p>

              <div className="flex items-center justify-between gap-3 mt-3 text-[11px]">
                {alert.eventId ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenEvent(alert.eventId!);
                      onClose();
                    }}
                    className="text-[#78A9E8] hover:text-[#F2F4F6] font-medium truncate transition-colors"
                  >
                    Open {alert.eventName ? alert.eventName.slice(0, 30) : alert.eventId}
                  </button>
                ) : (
                  <span />
                )}

                {alert.isRead ? (
                  <span className="text-[#75818D] shrink-0">
                    Acknowledged{alert.acknowledgedBy ? ` · ${alert.acknowledgedBy}` : ''}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onMarkRead(alert.id)}
                    className="inline-flex items-center gap-1 text-[#F2F4F6] bg-[#222C36] hover:bg-[#2A3642] border border-white/[0.08] px-2.5 py-1 rounded-md transition-colors shrink-0"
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
    </ContextualDrawer>
  );
}
