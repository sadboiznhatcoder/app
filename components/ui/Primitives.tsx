import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/format";

export type ButtonVariant = "primary" | "buy" | "secondary" | "ghost" | "danger";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "md" | "lg";
  loading?: boolean;
  loadingText?: string;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  loadingText,
  disabled,
  className,
  children,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px]";
  const sizes = {
    md: "px-4 py-2 text-sm",
    lg: "px-6 py-3 text-base",
  };
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-[#0B4F8A] text-white hover:bg-[#083B67]",
    buy: "bg-[#F2A900] text-[#14181D] hover:bg-[#D99700]",
    secondary: "bg-white text-[#14181D] border border-[#B8C2CE] hover:bg-[#F1F4F8]",
    ghost: "bg-transparent text-[#14181D] hover:bg-[#ECEFF3]",
    danger: "bg-[#B42318] text-white hover:bg-[#912018]",
  };

  return (
    <button
      className={cn(base, sizes[size], variants[variant], className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Loader2 size={16} className="animate-spin shrink-0" aria-hidden="true" />}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, id, className, ...props }: InputProps) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-semibold text-[#14181D]">
          {label}
          {props.required && <span className="text-[#B42318] ml-0.5">*</span>}
        </label>
      )}
      <input
        id={id}
        aria-invalid={Boolean(error)}
        className={cn(
          "w-full min-h-[44px] px-3.5 py-2 text-sm text-[#14181D] bg-white border rounded-md transition-colors placeholder:text-[#7A8694]",
          error ? "border-[#B42318] focus-visible:outline-[#B42318]" : "border-[#B8C2CE] focus-visible:outline-[#0B4F8A]",
          className
        )}
        {...props}
      />
      {error ? (
        <p className="text-xs text-[#B42318]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[#525C69]">{hint}</p>
      ) : null}
    </div>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Textarea({ label, error, hint, id, className, ...props }: TextareaProps) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-semibold text-[#14181D]">
          {label}
          {props.required && <span className="text-[#B42318] ml-0.5">*</span>}
        </label>
      )}
      <textarea
        id={id}
        aria-invalid={Boolean(error)}
        className={cn(
          "w-full min-h-[96px] px-3.5 py-2.5 text-sm text-[#14181D] bg-white border rounded-md transition-colors placeholder:text-[#7A8694]",
          error ? "border-[#B42318] focus-visible:outline-[#B42318]" : "border-[#B8C2CE] focus-visible:outline-[#0B4F8A]",
          className
        )}
        {...props}
      />
      {error ? (
        <p className="text-xs text-[#B42318]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[#525C69]">{hint}</p>
      ) : null}
    </div>
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export function Select({ label, error, id, className, children, ...props }: SelectProps) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-semibold text-[#14181D]">
          {label}
          {props.required && <span className="text-[#B42318] ml-0.5">*</span>}
        </label>
      )}
      <select
        id={id}
        className={cn(
          "w-full min-h-[44px] px-3 py-2 text-sm text-[#14181D] bg-white border rounded-md transition-colors",
          error ? "border-[#B42318]" : "border-[#B8C2CE]",
          className
        )}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p className="text-xs text-[#B42318]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-[#D9DFE6] rounded-md px-6 py-12 text-center space-y-3">
      <h3 className="text-base font-semibold text-[#14181D]">{title}</h3>
      <p className="text-sm text-[#525C69] max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Chưa tải được dữ liệu",
  description,
  onRetry,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-white border border-[#FCA5A5] rounded-md px-6 py-8 text-center space-y-3" role="alert">
      <h3 className="text-base font-semibold text-[#991B1B]">{title}</h3>
      <p className="text-sm text-[#525C69] max-w-md mx-auto">{description}</p>
      {onRetry && (
        <div className="pt-1">
          <Button variant="secondary" onClick={onRetry}>
            Thử lại
          </Button>
        </div>
      )}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="bg-white border border-[#D9DFE6] rounded-md overflow-hidden animate-pulse" aria-hidden="true">
      <div className="aspect-[4/3] bg-[#E8ECF1]" />
      <div className="p-4 space-y-2.5">
        <div className="h-3 w-1/3 bg-[#E8ECF1] rounded" />
        <div className="h-4 w-4/5 bg-[#E8ECF1] rounded" />
        <div className="h-4 w-1/2 bg-[#E8ECF1] rounded" />
      </div>
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-[#14181D]/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nat-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#B8C2CE] rounded-md w-full max-w-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#D9DFE6] sticky top-0 bg-white">
          <h2 id="nat-modal-title" className="text-base font-bold text-[#14181D]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#525C69] hover:text-[#14181D] cursor-pointer"
            aria-label="Đóng hộp thoại"
          >
            ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function DataTable({
  headers,
  children,
}: {
  headers: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="w-full overflow-x-auto bg-white border border-[#D9DFE6] rounded-md">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-[#F1F4F8] border-b border-[#D9DFE6]">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-4 py-3 font-semibold text-[#14181D] whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5EAF0]">{children}</tbody>
      </table>
    </div>
  );
}
