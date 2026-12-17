import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../state/AppContext';

/* ------------------------------------------------------------------ */
/* Modal with focus trap                                              */
/* ------------------------------------------------------------------ */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useRef(`dialog-title-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const focusable = dialog?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    focusable?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const items = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-2 sm:items-center sm:p-6">
      <div
        className="absolute inset-0 bg-black/60"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId.current}
        className={`card relative flex max-h-[92vh] w-full flex-col overflow-hidden p-0 ${
          wide ? 'max-w-4xl' : 'max-w-2xl'
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b px-5 py-4" style={{ borderColor: 'var(--border)' }}>
          <div>
            <h2 id={titleId.current} className="text-xl font-bold">
              {title}
            </h2>
            {description ? <p className="hint mt-1">{description}</p> : null}
          </div>
          <button type="button" className="btn btn-secondary" onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-4" style={{ borderColor: 'var(--border)' }}>
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Dwell-click button                                                 */
/* ------------------------------------------------------------------ */
interface DwellButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  dwellMs?: number;
  wrapperClassName?: string;
}

/**
 * A normal <button> that also supports dwell activation: hovering/focusing for
 * 1.5 seconds clicks it. Works with pointer, keyboard and switch input.
 */
export function DwellButton({
  dwellMs = 1500,
  wrapperClassName = '',
  children,
  className = 'btn btn-primary',
  disabled,
  onPointerLeave,
  onPointerEnter,
  onPointerDown,
  ...rest
}: DwellButtonProps) {
  const { a11y } = useApp();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const raf = useRef<number | null>(null);
  const startedAt = useRef(0);
  const [angle, setAngle] = useState(0);
  const active = a11y.dwell && !disabled;

  const stop = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    setAngle(0);
  };

  const tick = () => {
    const elapsed = performance.now() - startedAt.current;
    const ratio = Math.min(1, elapsed / dwellMs);
    setAngle(ratio * 360);
    if (ratio >= 1) {
      stop();
      buttonRef.current?.click();
      return;
    }
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => stop, []);

  return (
    <span className={`dwell-wrapper ${wrapperClassName}`} style={{ position: 'relative' }}>
      {active && angle > 0 ? (
        <span
          className="dwell-progress"
          style={{ ['--dwell-angle' as string]: `${angle}deg` }}
          aria-hidden="true"
        />
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        className={className}
        disabled={disabled}
        data-dwell={active ? 'true' : undefined}
        onPointerEnter={(event) => {
          onPointerEnter?.(event);
          if (!active) return;
          startedAt.current = performance.now();
          if (!raf.current) tick();
        }}
        onPointerLeave={(event) => {
          onPointerLeave?.(event);
          stop();
        }}
        onPointerDown={(event) => {
          onPointerDown?.(event);
          stop();
          if (active) event.preventDefault();
        }}
        onKeyDown={(event) => {
          if (active && (event.key === ' ' || event.key === 'Enter')) {
            event.preventDefault();
            buttonRef.current?.click();
          }
        }}
        {...rest}
      >
        {children}
      </button>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Switch / toggle                                                    */
/* ------------------------------------------------------------------ */
export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div>
        <p className="font-semibold">{label}</p>
        {description ? <p className="hint">{description}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="btn btn-secondary shrink-0 px-4"
      >
        <span aria-hidden="true">{checked ? '✓ On' : 'Off'}</span>
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Reading ruler                                                      */
/* ------------------------------------------------------------------ */
export function ReadingRuler() {
  const { a11y } = useApp();
  const [top, setTop] = useState(() =>
    typeof window === 'undefined' ? 180 : Math.round(window.innerHeight * 0.3),
  );

  useEffect(() => {
    if (!a11y.readingRuler) return;
    const onPointer = (event: PointerEvent) => {
      setTop(Math.max(0, Math.min(window.innerHeight - 56, event.clientY - 27)));
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown' && event.altKey) {
        event.preventDefault();
        setTop((value) => Math.min(window.innerHeight - 56, value + 24));
      }
      if (event.key === 'ArrowUp' && event.altKey) {
        event.preventDefault();
        setTop((value) => Math.max(0, value - 24));
      }
    };
    window.addEventListener('pointermove', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [a11y.readingRuler]);

  if (!a11y.readingRuler) return null;
  return <div className="reading-ruler" style={{ top }} aria-hidden="true" />;
}

/* ------------------------------------------------------------------ */
/* Progress bar                                                       */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* Shared UI states                                                   */
/* ------------------------------------------------------------------ */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center justify-center gap-3 py-10 text-center">
      <h3 className="text-lg font-bold" style={{ color: 'var(--fg)' }}>
        {title}
      </h3>
      {description ? <p className="hint max-w-md">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="card" role="status">
      <p className="hint">{label}</p>
      <div className="mt-3 h-3 w-2/3 animate-pulse rounded-full" style={{ background: 'var(--bg-soft)' }} />
      <div className="mt-2 h-3 w-1/2 animate-pulse rounded-full" style={{ background: 'var(--bg-soft)' }} />
    </div>
  );
}

export function ErrorAlert({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="card space-y-2"
      style={{ borderColor: '#92140C', color: '#92140C', background: '#FDE8E6' }}
    >
      <p className="font-semibold">{title}</p>
      <p className="text-sm">{message}</p>
      {onRetry ? (
        <button type="button" className="btn btn-secondary mt-2" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function StatusBanner({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'success' | 'warning' | 'error';
  children: ReactNode;
}) {
  const toneStyles = {
    info: { background: 'var(--bg-soft)', color: 'var(--fg)', borderColor: 'var(--border)' },
    success: { background: '#E3F5EF', color: '#14603F', borderColor: '#0D8278' },
    warning: { background: '#FBF0D9', color: '#7A5A12', borderColor: '#E9B85B' },
    error: { background: '#FDE8E6', color: '#92140C', borderColor: '#92140C' },
  }[tone];
  return (
    <div
      role="status"
      className="rounded-xl border px-4 py-3 text-sm font-semibold"
      style={toneStyles}
    >
      {children}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div>
      <div
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label}
        className="h-3 w-full overflow-hidden rounded-full border"
        style={{ borderColor: 'var(--border)', background: 'var(--bg-soft)' }}
      >
        <div
          className="h-full rounded-full transition-[width]"
          style={{ width: `${pct}%`, background: 'var(--accent)' }}
        />
      </div>
      <p className="hint mt-1">
        {value} / {max} · {pct}%
      </p>
    </div>
  );
}
