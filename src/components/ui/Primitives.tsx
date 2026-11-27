import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-[#E0DCD5] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(23,35,53,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[#007D80] text-white hover:bg-[#006669] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007D80]/40 disabled:opacity-50',
  secondary:
    'border border-[#E0DCD5] bg-[#FFFFFF] text-[#172335] hover:bg-[#F3EFE8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007D80]/30 disabled:opacity-50',
  danger:
    'bg-[#C83746] text-white hover:bg-[#AD2B39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C83746]/40 disabled:opacity-50',
  ghost:
    'text-[#657080] hover:bg-[#F3EFE8] hover:text-[#172335] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007D80]/30 disabled:opacity-50',
};

const BUTTON_SIZES = {
  sm: 'min-h-[34px] px-3 py-1.5 text-xs rounded-lg',
  md: 'min-h-[40px] px-4 py-2 text-sm rounded-xl',
  lg: 'min-h-[44px] px-5 py-2.5 text-sm rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-medium transition active:scale-[0.99] disabled:cursor-not-allowed ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...props}
    />
  );
}

export function Badge({
  children,
  tone = 'slate',
  className = '',
}: {
  children: ReactNode;
  tone?: 'slate' | 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose';
  className?: string;
}) {
  const tones = {
    slate: 'border-[#E0DCD5] bg-[#F5F2EC] text-[#4E5968]',
    cyan: 'border-[#B8DFE0] bg-[#E6F3F3] text-[#005D60]',
    violet: 'border-[#DDD6EE] bg-[#F4F1FA] text-[#55417A]',
    emerald: 'border-[#BBE5CE] bg-[#ECF8F1] text-[#15693F]',
    amber: 'border-[#F2D59F] bg-[#FEF8EC] text-[#94580A]',
    rose: 'border-[#F3C2C7] bg-[#FDF1F2] text-[#A42534]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function PhaseEBadge() {
  return <Badge tone="violet">Phase E Preview</Badge>;
}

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
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-editorial text-[clamp(1.35rem,2vw,1.75rem)] font-semibold tracking-tight text-[#172335]">
          {title}
        </h1>
        {subtitle && <p className="mt-0.5 text-sm text-[#657080]">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E0DCD5] bg-[#F9F7F3]/70 px-6 py-10 text-center">
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] text-[#007D80]">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-[#172335]">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[#657080]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function FieldLabel({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-[#172335]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-[#657080]">{hint}</span>}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`min-h-[40px] w-full rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#172335] placeholder-[#8A94A3] transition focus:border-[#007D80] focus:outline-none focus:ring-2 focus:ring-[#007D80]/15 ${props.className ?? ''}`}
    />
  );
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`min-h-[40px] w-full rounded-xl border border-[#E0DCD5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#172335] transition focus:border-[#007D80] focus:outline-none focus:ring-2 focus:ring-[#007D80]/15 ${props.className ?? ''}`}
    />
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ButtonVariant;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172335]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <Card className="w-full max-w-md border-[#E0DCD5] p-6 shadow-xl">
        <h2 id="confirm-dialog-title" className="text-base font-semibold text-[#172335]">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#657080]">{description}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={variant} size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </Card>
    </div>
  );
}
