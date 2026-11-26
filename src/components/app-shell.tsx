"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const TONE = { primary: "bg-[#003d67]", in: "bg-in", out: "bg-out" } as const;

/** top bar; `back` = a path, or true for history back */
export function Header({ title, back, right, tone = "primary" }: { title: string; back?: string | true; right?: React.ReactNode; tone?: keyof typeof TONE }) {
  const router = useRouter();
  return (
    <header className={cn("safe-top sticky top-0 z-20 text-white shadow-sm", TONE[tone])}>
      <div className="flex h-14 items-center gap-1 px-2">
        {back ? (
          <button
            aria-label="ย้อนกลับ"
            className="grid size-10 place-items-center rounded-md active:bg-white/15"
            onClick={() => (back === true ? router.back() : router.push(back))}
          >
            <ChevronLeft className="size-6" />
          </button>
        ) : (
          <span className="w-2" />
        )}
        <h1 className="flex-1 truncate text-lg font-semibold">{title}</h1>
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
    <Link href={href} aria-label={label} className="grid size-10 place-items-center rounded-md active:bg-white/15">
      {children}
    </Link>
  );
}
