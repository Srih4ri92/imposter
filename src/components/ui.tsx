import React, { useEffect } from 'react';
import { X, Minus, Plus } from 'lucide-react';
import { playSound } from '../utils/sound';
import { vibrate } from '../utils/haptics';

export function getContrastText(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#0B0E1A';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.55 ? '#0B0E1A' : '#FFFFFF';
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'elevated';
type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  accent?: string;
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  accent = '#A855F7',
  fullWidth = false,
  className = '',
  onClick,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const sizeCls =
    size === 'sm'
      ? 'min-h-[40px] px-3 py-2 text-sm rounded-xl'
      : size === 'lg'
        ? 'min-h-[56px] px-5 py-3 text-lg rounded-2xl'
        : size === 'xl'
          ? 'min-h-[64px] px-6 py-4 text-xl rounded-3xl'
          : 'min-h-[48px] px-4 py-2.5 text-base rounded-2xl';

  let style: React.CSSProperties | undefined = rest.style;
  let variantCls = '';

  if (variant === 'primary') {
    variantCls = 'shadow-lg font-display';
    style = { backgroundColor: accent, color: getContrastText(accent), ...rest.style };
  } else if (variant === 'secondary') {
    variantCls = 'surface text-main hover:brightness-110 font-display';
  } else if (variant === 'elevated') {
    variantCls = 'surface-elevated text-main hover:brightness-110 font-display';
  } else if (variant === 'outline') {
    variantCls = 'bg-transparent font-display';
    style = { border: `2px solid ${accent}`, color: accent, ...rest.style };
  } else if (variant === 'danger') {
    variantCls = 'font-display';
    style = { backgroundColor: 'rgba(244,63,94,0.16)', color: '#FB7185', border: '1px solid rgba(244,63,94,0.4)', ...rest.style };
  } else {
    variantCls = 'bg-transparent text-dim hover:text-main';
  }

  return (
    <button
      type={type}
      {...rest}
      style={style}
      onClick={(e) => {
        playSound('tap');
        vibrate(12);
        onClick?.(e);
      }}
      className={`inline-flex items-center justify-center gap-2 font-semibold select-none cursor-pointer transition-all duration-150 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none ${sizeCls} ${variantCls} ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
  accent,
  style,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { accent?: string }) {
  const mergedStyle: React.CSSProperties = {
    ...(accent ? { borderColor: `${accent}66`, boxShadow: `0 0 28px -10px ${accent}55` } : {}),
    ...style,
  };
  return (
    <div {...rest} style={mergedStyle} className={`surface rounded-3xl p-4 sm:p-5 ${className}`}>
      {children}
    </div>
  );
}

export function Badge({
  children,
  color,
  className = '',
}: {
  children: React.ReactNode;
  color?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${className}`}
      style={
        color
          ? { backgroundColor: `${color}22`, color: color, border: `1px solid ${color}55` }
          : { backgroundColor: 'var(--elevated)', color: 'var(--text)', border: '1px solid var(--border)' }
      }
    >
      {children}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`surface w-full ${maxWidth} rounded-t-3xl sm:rounded-3xl max-h-[88dvh] flex flex-col shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-theme">
          <h2 className="font-display text-xl font-bold text-main">{title}</h2>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl surface-elevated flex items-center justify-center text-main cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto p-5 space-y-4">{children}</div>
      </div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <div className="font-semibold text-main text-sm sm:text-base">{label}</div>
        {description && <div className="text-xs sm:text-sm text-dim mt-0.5">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative shrink-0 w-14 h-8 rounded-full transition-colors cursor-pointer ${checked ? '' : 'surface-elevated'}`}
        style={checked ? { backgroundColor: '#34D399' } : undefined}
      >
        <span
          className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-0'}`}
        />
      </button>
    </div>
  );
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="surface-elevated rounded-2xl p-1 flex flex-wrap gap-1">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => {
              playSound('tap');
              onChange(opt.value);
            }}
            className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
              active ? 'bg-[#A855F7] text-white shadow' : 'text-dim hover:text-main'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  hint,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div>
        <div className="font-semibold text-main text-sm sm:text-base">{label}</div>
        {hint && <div className="text-xs text-dim">{hint}</div>}
      </div>
      <div className="flex items-center gap-2 surface-elevated rounded-2xl p-1">
        <button
          type="button"
          aria-label={`${label} decrease`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="w-10 h-10 rounded-xl bg-[#A855F7]/20 text-main flex items-center justify-center disabled:opacity-30 cursor-pointer"
        >
          <Minus size={18} />
        </button>
        <span aria-label={label} className="min-w-[2ch] text-center font-display text-xl font-bold text-main">
          {value}
        </span>
        <button
          type="button"
          aria-label={`${label} increase`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="w-10 h-10 rounded-xl bg-[#A855F7]/20 text-main flex items-center justify-center disabled:opacity-30 cursor-pointer"
        >
          <Plus size={18} />
        </button>
      </div>
    </div>
  );
}

export const inputClass =
  'w-full rounded-2xl surface-elevated px-4 py-3 text-base text-main placeholder:text-dim/60 focus:outline-none focus:ring-2 focus:ring-[#A855F7] min-h-[48px]';

export function FieldLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-semibold text-main mb-1.5">
      {children}
    </label>
  );
}
