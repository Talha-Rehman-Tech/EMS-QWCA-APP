import { cn } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/constants";

type BadgeTone =
  | "emerald"
  | "amber"
  | "rose"
  | "orange"
  | "sky"
  | "indigo"
  | "slate";

const toneClasses: Record<BadgeTone, string> = {
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
  rose: "bg-rose-50 text-rose-700 ring-rose-600/20",
  orange: "bg-orange-50 text-orange-700 ring-orange-600/20",
  sky: "bg-sky-50 text-sky-700 ring-sky-600/20",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  slate: "bg-slate-100 text-slate-700 ring-slate-500/20",
};

const statusToneMap: Record<string, BadgeTone> = {
  ON_TIME: "emerald",
  APPROVED: "emerald",
  PAID: "emerald",
  LATE: "amber",
  PENDING: "amber",
  DRAFT: "amber",
  INCOMPLETE: "orange",
  ABSENT: "rose",
  REJECTED: "rose",
  ON_LEAVE: "sky",
  SHARED: "sky",
  FINALIZED: "indigo",
  SUPER_ADMIN: "indigo",
  ADMIN: "sky",
  EMPLOYEE: "slate",
};

export function Badge({
  children,
  tone = "slate",
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap",
        toneClasses[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  return (
    <Badge tone={statusToneMap[status] ?? "slate"} className={className}>
      {STATUS_LABELS[status] ?? status.replaceAll("_", " ")}
    </Badge>
  );
}
