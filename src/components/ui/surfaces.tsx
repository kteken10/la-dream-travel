import { cva, type VariantProps } from "class-variance-authority";
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Eyebrow } from "@/components/brand/signature";
import { cn } from "@/lib/cn";

/* ----------------------------------------------------------------------------- Carte */

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-xl border border-line bg-surface", className)} {...props} />;
}

export function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col gap-1 border-b border-line px-6 py-5", className)} {...props} />;
}

export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 className={cn("text-[15.5px] font-semibold tracking-[-0.005em] text-ink", className)} {...props} />;
}

export function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("text-sm text-ink-2", className)} {...props} />;
}

export function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("px-6 py-5", className)} {...props} />;
}

/* ----------------------------------------------------------------------------- Étiquette */

/**
 * Étiquette : une information courte posée à côté d'un nom (« Le moins cher », « Le plus rapide »).
 * Ce n'est pas un statut (voir ui/status.tsx) : jamais de vert, d'orange ni de rouge ici.
 */
export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-[6px] px-2 py-[5px] text-[12px] leading-none font-semibold whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        neutral: "bg-surface text-ink-2 ring-1 ring-line ring-inset",
        accent: "bg-accent-soft text-accent",
        sky: "bg-sky-soft text-sky-ink",
        sun: "bg-sun text-accent",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type Tone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function Badge({ className, tone, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/* ----------------------------------------------------------------------------- Message */

/**
 * Message : une surface blanche, la couleur ne tient que dans la tuile de l'icône.
 * Le ton dit la nature du message ; le titre, en encre, dit ce qu'il se passe.
 */
const alertTones = {
  info: { icon: Info, tile: "bg-sky-soft text-sky-ink", frame: "ring-line" },
  success: { icon: CircleCheck, tile: "bg-accent text-white", frame: "ring-line" },
  warning: { icon: TriangleAlert, tile: "bg-sun text-accent", frame: "ring-sun/60" },
  danger: { icon: CircleAlert, tile: "bg-danger text-white", frame: "ring-danger/30" },
} satisfies Record<string, { icon: LucideIcon; tile: string; frame: string }>;

type AlertProps = Omit<ComponentProps<"div">, "title"> & {
  tone?: keyof typeof alertTones;
  title?: ReactNode;
  action?: ReactNode;
};

export function Alert({ tone = "info", title, action, className, children, ...props }: AlertProps) {
  const { icon: Icon, tile, frame } = alertTones[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex flex-col gap-3 rounded-xl bg-surface p-3.5 pr-4 text-sm leading-relaxed shadow-card ring-1 sm:flex-row sm:items-center",
        frame,
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-1 gap-3">
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", tile)}>
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 self-center">
          {title && <p className="font-semibold text-ink">{title}</p>}
          {children && <div className="text-ink-2 [&_a]:font-medium [&_a]:text-ink [&_a]:underline">{children}</div>}
        </div>
      </div>
      {action && <div className="shrink-0 pl-11 sm:pl-0">{action}</div>}
    </div>
  );
}

/* ----------------------------------------------------------------------------- États */

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn(
        "animate-shimmer rounded-md bg-[linear-gradient(90deg,var(--color-subtle)_0%,var(--color-muted)_50%,var(--color-subtle)_100%)] bg-[length:200%_100%]",
        className,
      )}
      {...props}
    />
  );
}

type EmptyStateProps = {
  icon: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <span className="flex size-12 items-center justify-center rounded-full bg-sky-soft text-sky-ink ring-1 ring-sky-line">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="font-semibold text-ink">{title}</p>
        {description && <p className="text-sm text-ink-2">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/* ----------------------------------------------------------------------------- Mise en page */

export function Container({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10", className)} {...props} />;
}

type PageHeaderProps = {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

export function PageHeader({ eyebrow, title, description, actions, className }: PageHeaderProps) {
  return (
    // Les actions s'alignent sur le titre, pas sur la description : même place sur chaque onglet, quelle que soit sa longueur.
    <div className={cn("flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="flex flex-col gap-3">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="font-display text-display-sm text-ink sm:text-display-md">{title}</h1>
        {description && <p className="max-w-2xl text-[15px] leading-relaxed text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 sm:min-h-[44px]">{actions}</div>}
    </div>
  );
}
