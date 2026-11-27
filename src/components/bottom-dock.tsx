"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, Boxes, Home as HomeIcon, ScanLine } from "lucide-react";
import { QuickScanSheet } from "@/features/scan/quick-scan-sheet";
import { useDockGuard } from "@/lib/dock-guard";
import { PERM } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { canAny, useAuthStore } from "@/stores/auth";

function isDockRoute(pathname: string): boolean {
  return pathname === "/" || pathname === "/in" || pathname === "/out" || pathname === "/stock" || pathname.startsWith("/stock/");
}

export function BottomDock() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const canLeave = useDockGuard((s) => s.canLeave);
  const dockRef = useRef<HTMLElement>(null);
  const scanBtnRef = useRef<HTMLButtonElement>(null);

  const orgKey = useAuthStore((s) => s.organization?.id ?? s.organization?.ref ?? "none");
  const [scanOpen, setScanOpen] = useState(false);
  const [scanSession, setScanSession] = useState(0);
  const [deniedNotice, setDeniedNotice] = useState<string | null>(null);

  const showDock = isDockRoute(pathname);

  useEffect(() => {
    const el = dockRef.current;
    if (!showDock || !el) {
      document.documentElement.style.setProperty("--dock-height", "0px");
      return;
    }
    const updateHeight = () => {
      const navRect = el.getBoundingClientRect();
      const scanRect = scanBtnRef.current?.getBoundingClientRect();
      // Include the raised center scan button and its 4px ring so sticky save bars never touch it.
      const topEdge = Math.min(navRect.top, scanRect ? scanRect.top - 4 : navRect.top);
      const h = Math.ceil(navRect.bottom - topEdge);
      document.documentElement.style.setProperty("--dock-height", `${h}px`);
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    if (scanBtnRef.current) ro.observe(scanBtnRef.current);
    return () => {
      ro.disconnect();
      document.documentElement.style.setProperty("--dock-height", "0px");
    };
  }, [showDock]);

  useEffect(() => {
    if (!deniedNotice) return;
    const id = window.setTimeout(() => setDeniedNotice(null), 4000);
    return () => window.clearTimeout(id);
  }, [deniedNotice]);

  if (!showDock) return null;

  const canIn = canAny(user, PERM.in);
  const canOut = canAny(user, PERM.out);
  const canView = canAny(user, ...PERM.view);

  const go = (href: string, allowed: boolean, deniedReason: string) => {
    if (!allowed) {
      setDeniedNotice(deniedReason);
      return;
    }
    setDeniedNotice(null);
    if (pathname === href) return;
    if (canLeave && !canLeave(href)) return;
    router.push(href);
  };

  const openScan = () => {
    if (!canView) {
      setDeniedNotice("ไม่มีสิทธิ์ดูยอดคงเหลือสินค้า");
      return;
    }
    setDeniedNotice(null);
    setScanSession((n) => n + 1);
    setScanOpen(true);
  };

  const isHome = pathname === "/";
  const isIn = pathname === "/in";
  const isOut = pathname === "/out";
  const isStock = pathname === "/stock" || pathname.startsWith("/stock/");

  return (
    <>
      {deniedNotice && (
        <div
          role="status"
          style={{ bottom: "calc(var(--dock-height, 64px) + 0.5rem)" }}
          className="fixed inset-x-0 z-30 mx-auto max-w-lg px-4"
        >
          <div className="rounded-lg border border-destructive/30 bg-card px-3 py-2 text-center text-xs font-medium text-destructive shadow-md">
            {deniedNotice}
          </div>
        </div>
      )}

      <nav
        ref={dockRef}
        aria-label="เมนูหลัก"
        className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <div className="grid min-h-16 grid-cols-5 items-end px-1 pt-1.5 pb-1">
          <button
            type="button"
            aria-current={isHome ? "page" : undefined}
            onClick={() => go("/", true, "")}
            className={cn(
              "flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[11px] leading-tight transition-colors",
              isHome ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <HomeIcon className="size-5 shrink-0" />
            <span className="max-w-full truncate">หน้าแรก</span>
          </button>

          <button
            type="button"
            aria-current={isIn ? "page" : undefined}
            aria-disabled={!canIn || undefined}
            title={canIn ? "รับเข้า" : "ไม่มีสิทธิ์ทำรายการรับเข้า"}
            onClick={() => go("/in", canIn, "ไม่มีสิทธิ์ทำรายการรับเข้า")}
            className={cn(
              "flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[11px] leading-tight transition-colors",
              !canIn
                ? "cursor-not-allowed text-muted-foreground/45"
                : isIn
                  ? "font-semibold text-in"
                  : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ArrowDownToLine className="size-5 shrink-0" />
            <span className="max-w-full truncate">รับเข้า</span>
          </button>

          <div className="flex flex-col items-center justify-end pb-0.5">
            <button
              ref={scanBtnRef}
              type="button"
              aria-label="สแกนดูสินค้า"
              aria-disabled={!canView || undefined}
              title={canView ? "สแกนดูสินค้า" : "ไม่มีสิทธิ์ดูยอดคงเหลือสินค้า"}
              onClick={openScan}
              className={cn(
                "-mt-5 grid size-14 shrink-0 place-items-center rounded-full bg-brand text-white shadow-md ring-4 ring-card transition-transform active:scale-95",
                !canView && "cursor-not-allowed opacity-50",
              )}
            >
              <ScanLine className="size-6" />
            </button>
            <span className={cn("mt-0.5 text-[11px] leading-tight", !canView ? "text-muted-foreground/45" : "font-medium text-foreground")}>
              สแกน
            </span>
          </div>

          <button
            type="button"
            aria-current={isOut ? "page" : undefined}
            aria-disabled={!canOut || undefined}
            title={canOut ? "เบิกออก" : "ไม่มีสิทธิ์ทำรายการเบิกออก"}
            onClick={() => go("/out", canOut, "ไม่มีสิทธิ์ทำรายการเบิกออก")}
            className={cn(
              "flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[11px] leading-tight transition-colors",
              !canOut
                ? "cursor-not-allowed text-muted-foreground/45"
                : isOut
                  ? "font-semibold text-out"
                  : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ArrowUpFromLine className="size-5 shrink-0" />
            <span className="max-w-full truncate">เบิกออก</span>
          </button>

          <button
            type="button"
            aria-current={isStock ? "page" : undefined}
            aria-disabled={!canView || undefined}
            title={canView ? "ดูยอด" : "ไม่มีสิทธิ์ดูยอดคงเหลือ"}
            onClick={() => go("/stock", canView, "ไม่มีสิทธิ์ดูยอดคงเหลือ")}
            className={cn(
              "flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[11px] leading-tight transition-colors",
              !canView
                ? "cursor-not-allowed text-muted-foreground/45"
                : isStock
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Boxes className="size-5 shrink-0" />
            <span className="max-w-full truncate">ดูยอด</span>
          </button>
        </div>
      </nav>

      {scanOpen && (
        <QuickScanSheet
          key={`${orgKey}-${scanSession}`}
          onClose={() => {
            setScanOpen(false);
            requestAnimationFrame(() => scanBtnRef.current?.focus());
          }}
        />
      )}
    </>
  );
}
