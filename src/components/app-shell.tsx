"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const TONE = { primary: "bg-brand", in: "bg-in", out: "bg-out" } as const;

/** top bar; `back` = a path, true for history back, or a callback */
export function Header({
  title,
  subtitle,
  back,
  right,
  tone = "primary",
}: {
  title: string;
  subtitle?: string;
  back?: string | true | (() => void);
  right?: React.ReactNode;
  tone?: keyof typeof TONE;
}) {
  const router = useRouter();
  const handleBack = () => {
    if (typeof back === "function") back();
    else if (back === true) router.back();
    else if (back) router.push(back);
  };
  return (
    <header className={cn("safe-top sticky top-0 z-20 text-white shadow-sm", TONE[tone])}>
      <div className="flex min-h-14 items-center gap-1.5 px-2 py-1">
        {back ? (
          <button
            type="button"
            aria-label="ย้อนกลับ"
            className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-white/10 active:bg-white/15"
            onClick={handleBack}
          >
            <ChevronLeft className="size-6" />
          </button>
        ) : (
          <span className="w-2 shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold leading-tight">{title}</h1>
          {subtitle && <p className="truncate text-xs text-white/85">{subtitle}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

export function Screen({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-muted", className)}>{children}</div>;
}

export function Loading({ label = "กำลังโหลด" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
      <Loader2 className="size-5 animate-spin" />
      {label}
    </div>
  );
}

export function Centered({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6">{children}</div>;
}

export function HeaderLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <Link href={href} aria-label={label} title={label} className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-white/10 active:bg-white/15">
      {children}
    </Link>
  );
}
