import type { ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, RefreshCw, X } from 'lucide-react';

const SETTLE_TRANSITION = {
  duration: 0.18,
  ease: [0.16, 1, 0.3, 1] as const,
};

/**
 * Floating translucent surface designed specifically for contextual overlays above maps.
 */
export function FloatingPanel({
  children,
  className = '',
  strong = false,
}: {
  children: ReactNode;
  className?: string;
  strong?: boolean;
}) {
  return (
    <div className={`${strong ? 'rl-glass-strong' : 'rl-glass'} rounded-xl ${className}`}>
      {children}
    </div>
  );
}

/**
 * Smooth slide-over contextual drawer (supports overlay mode or floating-map-dock mode).
 */
export function ContextualDrawer({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  children,
  widthClass = 'max-w-md',
  ariaLabel,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerActions?: ReactNode;
  children: ReactNode;
  widthClass?: string;
  ariaLabel?: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[950] bg-black/55 backdrop-blur-[2px] flex justify-end"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel || title}
        >
          <motion.div
            initial={{ x: 28, opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 24, opacity: 0 }}
            transition={SETTLE_TRANSITION}
            className={`w-full ${widthClass} h-full bg-[#141A21] border-l border-white/[0.08] flex flex-col shadow-[0_24px_60px_rgba(0,0,0,0.75)]`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-medium text-[#F2F4F6] truncate">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-[11.5px] text-[#75818D] mt-0.5 tabular-nums truncate">
                    {subtitle}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {headerActions}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close panel"
                  className="p-1.5 text-[#75818D] hover:text-[#F2F4F6] rounded-lg hover:bg-white/[0.06] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Refined telemetry metric display with light display typography and tabular numerals.
 */
export function IntelligenceMetric({
  label,
  value,
  sub,
  tone = 'default',
  size = 'md',
  onClick,
}: {
  label: string;
  value: number | string;
  sub?: string;
  tone?: 'default' | 'verified' | 'warning' | 'critical' | 'info' | 'muted';
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}) {
  const toneClass: Record<string, string> = {
    default: 'text-[#F2F4F6]',
    verified: 'text-[#65C58A]',
    warning: 'text-[#F2A65A]',
    critical: 'text-[#FF555B]',
    info: 'text-[#78A9E8]',
    muted: 'text-[#75818D]',
  };

  const sizeClass: Record<string, string> = {
    sm: 'text-[19px] leading-none',
    md: 'text-[26px] leading-none',
    lg: 'text-[34px] leading-none',
  };

  const inner = (
    <>
      <div className="text-[11px] text-[#75818D] truncate">{label}</div>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span
          className={`font-display font-light tabular-nums tracking-tight ${sizeClass[size]} ${toneClass[tone]}`}
        >
          {value}
        </span>
        {sub && <span className="text-[11px] text-[#75818D] truncate">{sub}</span>}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="text-left px-3.5 py-2.5 hover:bg-white/[0.04] transition-colors rounded-lg min-w-0"
      >
        {inner}
      </button>
    );
  }

  return <div className="min-w-0">{inner}</div>;
}

/**
 * Clean interactive segmented control for mode/status switching.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  compact = false,
  className = '',
}: {
  options: ReadonlyArray<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (next: T) => void;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#0D1117]/90 border border-white/[0.07] overflow-x-auto max-w-full ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-[11.5px]'
            } font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              active
                ? 'bg-[#222C36] text-[#F2F4F6]'
                : 'text-[#A6B0BA] hover:text-[#F2F4F6]'
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  active ? 'text-[#A6B0BA]' : 'text-[#75818D]'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Consistent minimalist header for non-map workspaces.
 */
export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        <h1 className="font-display text-lg font-medium tracking-tight text-[#F2F4F6] text-balance">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-[#A6B0BA] mt-1 leading-relaxed">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  compact = false,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`${
        compact ? 'py-8 px-5' : 'py-14 px-6'
      } text-center flex flex-col items-center justify-center`}
    >
      <div className="text-xs font-medium text-[#F2F4F6]">{title}</div>
      {description && (
        <p className="text-[11.5px] text-[#75818D] mt-1 max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ rows = 5, className = '' }: { rows?: number; className?: string }) {
  return (
    <div className={`space-y-2.5 ${className}`} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-10 rounded-lg bg-[#141A21] border border-white/[0.06] animate-pulse"
        />
      ))}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load operational data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="p-6 rl-surface rounded-xl border-[#FF555B]/30 max-w-lg text-xs">
      <div className="flex items-center gap-2 text-[#FF555B] font-medium">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{title}</span>
      </div>
      <p className="text-[#A6B0BA] mt-1.5 leading-relaxed">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#1B232C] hover:bg-[#222C36] text-[#F2F4F6] border border-white/[0.08] rounded-lg transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}

/**
 * Proportional micro-bar showing real verification composition for an event.
 */
export function VerificationMicroBar({
  verified,
  pending,
  disputed,
  total,
}: {
  verified: number;
  pending: number;
  disputed: number;
  total: number;
}) {
  if (total <= 0) {
    return <div className="h-1 w-full rounded-full bg-white/[0.06]" aria-hidden="true" />;
  }
  const vPct = (verified / total) * 100;
  const pPct = (pending / total) * 100;
  const dPct = (disputed / total) * 100;
  return (
    <div
      className="h-1 w-full rounded-full bg-white/[0.07] overflow-hidden flex"
      title={`${verified} verified, ${pending} pending/unreviewed, ${disputed} disputed of ${total} total`}
    >
      {vPct > 0 && <span style={{ width: `${vPct}%` }} className="bg-[#65C58A] h-full" />}
      {pPct > 0 && <span style={{ width: `${pPct}%` }} className="bg-[#F2A65A] h-full" />}
      {dPct > 0 && <span style={{ width: `${dPct}%` }} className="bg-[#FF555B] h-full" />}
    </div>
  );
}
