"use client";

import { Check, ChevronDown } from "lucide-react";
import { cloneElement, isValidElement, useId, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// 16 px sur téléphone : en dessous, Safari sur iPhone zoome au toucher du champ et la page reste zoomée (elle glisse alors de côté).
const controlBase =
  "w-full rounded-md border border-line-strong/80 bg-surface text-[16px] text-ink sm:text-[15px] transition-[border-color,box-shadow] duration-150 placeholder:text-ink-3 hover:border-ink-3/60 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/8 disabled:cursor-not-allowed disabled:border-line disabled:bg-subtle disabled:text-ink-3 aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/10";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(controlBase, "h-12 px-4", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(controlBase, "min-h-24 px-4 py-3 leading-relaxed", className)} {...props} />;
}

/** Liste native : accessible, et adaptée au sélecteur du téléphone. */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select className={cn(controlBase, "h-12 appearance-none pr-10 pl-4", className)} {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
    </div>
  );
}

/** Case à cocher dessinée : carré cerclé, rempli de marine une fois cochée. La case native reste dessous (clavier, formulaires). */
export function Checkbox({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  return (
    <span className={cn("relative inline-flex size-[18px] shrink-0", className)}>
      <input
        type="checkbox"
        className="peer size-full cursor-pointer appearance-none rounded-[5px] border border-line-strong bg-surface transition-colors checked:border-accent checked:bg-accent hover:border-ink-3 checked:hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-ink disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      />
      <Check
        aria-hidden
        strokeWidth={3}
        className="pointer-events-none absolute inset-0 m-auto size-3 text-white opacity-0 transition-opacity peer-checked:opacity-100"
      />
    </span>
  );
}

type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  /** Le contrôle (Input, Select, Textarea…) : il reçoit id, aria-invalid et aria-describedby. */
  children: ReactElement<Record<string, unknown>>;
  optional?: boolean;
  /** Élément placé au bout du champ (bouton afficher/masquer…), sans s'interposer entre l'étiquette et le contrôle. */
  trailing?: ReactNode;
};

export function Field({ label, hint, error, className, children, optional, trailing }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id: (children.props.id as string | undefined) ?? id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
      })
    : children;
  const controlId = (isValidElement(children) && (children.props.id as string | undefined)) || id;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={controlId} className="text-[13.5px] font-medium text-ink">
        {label}
        {optional && <span className="ml-1 font-normal text-ink-3">(facultatif)</span>}
      </label>
      {trailing ? (
        <div className="relative">
          {control}
          <div className="absolute top-1/2 right-2 -translate-y-1/2">{trailing}</div>
        </div>
      ) : (
        control
      )}
      {hint && !error && (
        <p id={hintId} className="text-[13px] text-ink-3">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-[13px] font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
