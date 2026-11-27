"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Building2, ChevronLeft, Keyboard, PackageX, ScanLine, X } from "lucide-react";
import { Loading } from "@/components/app-shell";
import { ErrorAlert } from "@/components/error-alert";
import { Scanner, useCanScan } from "@/components/scanner";
import { SearchBar } from "@/components/search-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fetchPage } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import type { Item, StockSummary } from "@/lib/api/types";
import { useDockGuard } from "@/lib/dock-guard";
import { formatVariantOptions, qty } from "@/lib/format";
import { lookupCode, PERM, useItemBalancesPaged, useItemDetail } from "@/lib/queries";
import { canAny, useAuthStore } from "@/stores/auth";

type ItemWithVariant = Item & { options?: Record<string, string> | null };

type SheetMode =
  | { kind: "camera" }
  | { kind: "manual"; query: string }
  | { kind: "loading"; code: string }
  | { kind: "candidates"; code: string; items: Item[]; message: string; hasMore: boolean }
  | { kind: "summary"; item: Item; expanded: boolean }
  | { kind: "not_found"; code: string }
  | { kind: "error"; code: string; message: string }
  | { kind: "denied" };

/** Read-only product scan overlay + bottom-sheet summary; never modifies form drafts or writes stock. */
export function QuickScanSheet({ onClose }: { onClose: () => void }) {
  const user = useAuthStore((s) => s.user);
  const organization = useAuthStore((s) => s.organization);
  const canView = canAny(user, ...PERM.view);
  const canScan = useCanScan();
  const router = useRouter();
  const canLeave = useDockGuard((s) => s.canLeave);

  const [mode, setMode] = useState<SheetMode>(() =>
    !canView ? { kind: "denied" } : canScan ? { kind: "camera" } : { kind: "manual", query: "" },
  );
  const [manualInput, setManualInput] = useState("");
  const [summaryTotalFallback, setSummaryTotalFallback] = useState<{ itemId: number; onHand: string } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cameraContainerRef = useRef<HTMLDivElement>(null);

  const selectedItem = mode.kind === "summary" ? (mode.item as ItemWithVariant) : null;
  const detail = useItemDetail(selectedItem?.id ?? null);
  const balances = useItemBalancesPaged(selectedItem?.id ?? null);

  // Focus container & trap Tab/Shift+Tab inside active overlay (camera or bottom sheet)
  useEffect(() => {
    const container = mode.kind === "camera" ? cameraContainerRef.current : dialogRef.current;
    if (!container) return;

    const focusables = () =>
      [...container.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
        (el) => el.offsetParent !== null,
      );

    const first = focusables()[0];
    if (first && !container.contains(document.activeElement)) {
      first.focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (mode.kind === "summary" && mode.expanded) {
          setMode({ ...mode, expanded: false });
        } else {
          onClose();
        }
        return;
      }
      if (e.key === "Tab") {
        const list = focusables();
        if (list.length === 0) return;
        const firstEl = list[0];
        const lastEl = list[list.length - 1];
        if (e.shiftKey && (!container.contains(document.activeElement) || document.activeElement === firstEl)) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && (!container.contains(document.activeElement) || document.activeElement === lastEl)) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, onClose]);

  const resolveCode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      if (!canView) {
        setMode({ kind: "denied" });
        return;
      }
      setMode({ kind: "loading", code });
      setSummaryTotalFallback(null);
      try {
        const res = await lookupCode(code, { allowSummaryFallback: true, includeZero: true });
        if (res.kind === "exact") {
          setMode({ kind: "summary", item: res.item, expanded: false });
          return;
        }
        if (res.kind === "multiple") {
          setMode({
            kind: "candidates",
            code,
            items: res.items,
            hasMore: res.hasMore,
            message: res.unverifiedFallback
              ? `พบรายการที่ตรงกับ "${code}" (บัญชีนี้ค้นหาจากสรุปยอด กรุณาเลือกรายการเอง)`
              : `พบรหัส "${code}" ตรงกัน ${res.items.length} รายการ กรุณาเลือกรายการ`,
          });
          return;
        }
        if (res.kind === "fuzzy") {
          setMode({
            kind: "candidates",
            code,
            items: res.items,
            hasMore: res.hasMore,
            message: `ไม่พบรหัสตรงกับ "${code}" พอดี พบรายการใกล้เคียง ${res.items.length} รายการ`,
          });
          return;
        }
        if (res.kind === "forbidden") {
          setMode({ kind: "denied" });
          return;
        }
        setMode({ kind: "not_found", code });
      } catch (err) {
        setMode({ kind: "error", code, message: errorMessage(err) });
      }
    },
    [canView],
  );

  // If /items/{id} is 403 for movement.view-only user, fetch matching /stock-balances/summary row for true SKU total
  useEffect(() => {
    if (!selectedItem || detail.data?.status !== "forbidden") return;
    let cancelled = false;
    fetchPage<StockSummary>("/stock-balances/summary", { search: selectedItem.code, include_zero: true }, 1, 50)
      .then((page) => {
        if (cancelled) return;
        const match = page.items.find((s) => s.item.id === selectedItem.id);
        if (match) setSummaryTotalFallback({ itemId: selectedItem.id, onHand: match.on_hand });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [selectedItem, detail.data?.status]);

  if (mode.kind === "camera") {
    return (
      <div ref={cameraContainerRef} className="fixed inset-0 z-50">
        <Scanner onResult={(code) => void resolveCode(code)} onClose={onClose} />
        <div className="safe-bottom pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <Button
            type="button"
            variant="secondary"
            size="touch"
            className="pointer-events-auto shadow-lg"
            onClick={() => setMode({ kind: "manual", query: "" })}
          >
            <Keyboard className="size-4" />
            พิมพ์รหัสสินค้า
          </Button>
        </div>
      </div>
    );
  }

  const rescan = () => {
    if (!canView) {
      setMode({ kind: "denied" });
      return;
    }
    if (canScan) setMode({ kind: "camera" });
    else setMode({ kind: "manual", query: "" });
  };

  const detailItem = (detail.data?.item ?? selectedItem) as ItemWithVariant | null;
  const rows = balances.data?.pages.flatMap((p) => p.items) ?? [];
  const totalLocations = balances.data?.pages[0]?.meta.total ?? rows.length;
  const visibleRows = mode.kind === "summary" && mode.expanded ? rows : rows.slice(0, 3);
  const rowItemOptions = (rows[0]?.item as { options?: Record<string, string> | null } | undefined)?.options;
  const variantText = formatVariantOptions(detailItem?.options ?? rowItemOptions ?? null);

  // Total must come from /items/{id} (on_hand) or /stock-balances/summary match; never sum only preview rows
  const totalOnHand =
    detail.data?.status === "ok" && detail.data.item
      ? detail.data.item.on_hand
      : summaryTotalFallback && summaryTotalFallback.itemId === selectedItem?.id
        ? summaryTotalFallback.onHand
        : selectedItem?.on_hand;

  const d = detailItem?.base_unit.decimal_places ?? rows[0]?.unit.decimal_places ?? 3;
  const unitName = detailItem?.base_unit.name ?? rows[0]?.unit.name ?? "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="สแกนดูสินค้า"
        className="safe-bottom flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-2xl border-t border-border bg-card shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">
              {mode.kind === "summary" && mode.expanded ? "ยอดแยกตามที่เก็บ" : "ข้อมูลสินค้า"}
            </h2>
            {organization?.name && (
              <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                <Building2 className="size-3 shrink-0" />
                {organization.name}
              </p>
            )}
          </div>
          <Button type="button" variant="ghost" size="icon-touch" aria-label="ปิด" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {mode.kind === "denied" && (
            <div className="space-y-3 py-4 text-center">
              <ErrorAlert>คุณไม่มีสิทธิ์ดูยอดคงเหลือสินค้า</ErrorAlert>
              <Button type="button" variant="outline" size="touch" className="w-full" onClick={onClose}>
                ปิด
              </Button>
            </div>
          )}

          {mode.kind === "manual" && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">พิมพ์รหัสสินค้า บาร์โค้ด หรือยิงด้วยเครื่องสแกนแล้วกด Enter</p>
              <SearchBar
                autoFocus
                value={manualInput}
                onChange={setManualInput}
                onEnter={(v) => void resolveCode(v)}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="touch"
                  className="flex-1"
                  disabled={!manualInput.trim()}
                  onClick={() => void resolveCode(manualInput)}
                >
                  ค้นหา
                </Button>
                {canScan && (
                  <Button type="button" variant="outline" size="touch" onClick={() => setMode({ kind: "camera" })}>
                    <ScanLine className="size-4" />
                    เปิดกล้อง
                  </Button>
                )}
              </div>
            </div>
          )}

          {mode.kind === "loading" && <Loading label={`กำลังค้นหารหัส "${mode.code}"…`} />}

          {mode.kind === "not_found" && (
            <div className="space-y-4 py-4 text-center">
              <PackageX className="mx-auto size-12 text-muted-foreground" />
              <div className="space-y-1">
                <p className="text-base font-semibold">ไม่พบสินค้ารหัส &ldquo;{mode.code}&rdquo;</p>
                <p className="text-sm text-muted-foreground">ตรวจสอบรหัสหรือสแกนใหม่อีกครั้ง</p>
              </div>
              <div className="flex flex-col gap-2 min-[360px]:flex-row">
                {canScan && (
                  <Button type="button" size="touch" className="flex-1" onClick={rescan}>
                    <ScanLine className="size-4" />
                    สแกนอีกครั้ง
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  className="flex-1"
                  onClick={() => {
                    setManualInput(mode.code);
                    setMode({ kind: "manual", query: mode.code });
                  }}
                >
                  พิมพ์รหัสใหม่
                </Button>
              </div>
            </div>
          )}

          {mode.kind === "error" && (
            <div className="space-y-3">
              <ErrorAlert>{mode.message}</ErrorAlert>
              <div className="flex flex-col gap-2 min-[360px]:flex-row">
                <Button type="button" size="touch" className="flex-1" onClick={() => void resolveCode(mode.code)}>
                  ลองอีกครั้ง
                </Button>
                <Button type="button" variant="outline" size="touch" className="flex-1" onClick={rescan}>
                  สแกนอีกครั้ง
                </Button>
              </div>
            </div>
          )}

          {mode.kind === "candidates" && (
            <div className="space-y-3">
              <ErrorAlert>{mode.message}</ErrorAlert>
              <ul className="divide-y overflow-hidden rounded-(--panel-radius) border border-border bg-background">
                {mode.items.map((raw) => {
                  const item = raw as ItemWithVariant;
                  const optText = formatVariantOptions(item.options);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="flex min-h-[60px] w-full items-center gap-3 px-3 py-3 text-left hover:bg-muted/50 active:bg-muted"
                        onClick={() => setMode({ kind: "summary", item: raw, expanded: false })}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-base font-medium">{item.name}</div>
                          {optText && <div className="truncate text-xs font-medium text-brand">{optText}</div>}
                          <div className="truncate text-xs text-muted-foreground">
                            {item.code}
                            {item.barcode ? ` · ${item.barcode}` : ""}
                          </div>
                        </div>
                        <div className="shrink-0 text-right text-sm">
                          <div className="font-semibold tabular-nums">{qty(item.on_hand, item.base_unit.decimal_places)}</div>
                          <div className="text-xs text-muted-foreground">{item.base_unit.name}</div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {mode.hasMore && (
                <p className="text-center text-xs text-muted-foreground">ยังมีรายการเพิ่มเติม — ลองพิมพ์รหัสให้แคบลง</p>
              )}
              <div className="flex gap-2">
                {canScan && (
                  <Button type="button" variant="outline" size="touch" className="flex-1" onClick={rescan}>
                    สแกนอีกครั้ง
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  className="flex-1"
                  onClick={() => {
                    setManualInput(mode.code);
                    setMode({ kind: "manual", query: mode.code });
                  }}
                >
                  พิมพ์ค้นต่อ
                </Button>
              </div>
            </div>
          )}

          {mode.kind === "summary" && detailItem && (
            <div className="space-y-4">
              {mode.expanded && (
                <Button type="button" variant="ghost" size="sm" className="-ml-2 h-11 px-2" onClick={() => setMode({ ...mode, expanded: false })}>
                  <ChevronLeft className="size-4" />
                  กลับหน้าสรุป
                </Button>
              )}

              <div className="space-y-1.5 rounded-(--panel-radius) border border-border bg-muted/40 p-4">
                <div className="text-lg font-semibold leading-snug">{detailItem.name}</div>
                {variantText && (
                  <div>
                    <Badge variant="secondary">{variantText}</Badge>
                  </div>
                )}
                <div className="text-xs text-muted-foreground">
                  {detailItem.code}
                  {detailItem.barcode ? ` · ${detailItem.barcode}` : ""}
                </div>
                <div className="flex items-baseline gap-2 pt-2">
                  {detail.isPending && totalOnHand === undefined ? (
                    <span className="text-sm text-muted-foreground">กำลังโหลดยอดรวม…</span>
                  ) : totalOnHand !== undefined ? (
                    <>
                      <span className="text-3xl font-bold tabular-nums">{qty(totalOnHand, d)}</span>
                      <span className="text-sm font-medium text-muted-foreground">{unitName} (ยอดรวมทุกที่เก็บ)</span>
                    </>
                  ) : (
                    <span className="text-sm text-muted-foreground">ดูยอดแยกตามที่เก็บด้านล่าง</span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-muted-foreground">
                  {mode.expanded ? "ที่เก็บทั้งหมด" : "ตัวอย่างที่เก็บ"}
                </div>
                {balances.isPending ? (
                  <Loading label="กำลังโหลดที่เก็บ…" />
                ) : balances.isError ? (
                  <ErrorAlert error={balances.error} />
                ) : rows.length === 0 ? (
                  <p className="rounded-(--panel-radius) border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                    ไม่มีที่เก็บที่มียอดคงเหลือ
                  </p>
                ) : (
                  <>
                    <ul className="divide-y overflow-hidden rounded-(--panel-radius) border border-border bg-background">
                      {visibleRows.map((r) => (
                        <li key={r.location.id} className="flex items-center gap-3 px-3 py-3">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{r.location.name}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                              <span>
                                {r.warehouse.name} · {r.location.code}
                              </span>
                              {!r.location.counts_as_available && (
                                <Badge className="gap-1 bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                  <AlertTriangle className="size-3" /> ไม่นับเป็นพร้อมใช้
                                </Badge>
                              )}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <span className="text-base font-semibold tabular-nums">{qty(r.qty, d)}</span>
                            <span className="ml-1 text-xs text-muted-foreground">{unitName}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                    {!mode.expanded && totalLocations > 3 && (
                      <p className="text-center text-xs text-muted-foreground">+ อีก {totalLocations - 3} ที่เก็บ</p>
                    )}
                    {mode.expanded && balances.hasNextPage && (
                      <Button
                        type="button"
                        variant="outline"
                        size="touch"
                        className="w-full"
                        disabled={balances.isFetchingNextPage}
                        onClick={() => void balances.fetchNextPage()}
                      >
                        {balances.isFetchingNextPage
                          ? "กำลังโหลดที่เก็บเพิ่ม…"
                          : `โหลดที่เก็บเพิ่ม (แสดง ${rows.length} จาก ${totalLocations} แห่ง)`}
                      </Button>
                    )}
                  </>
                )}
              </div>

              <div className="flex flex-col gap-2 min-[360px]:flex-row">
                <Button type="button" variant="outline" size="touch" className="flex-1" onClick={rescan}>
                  <ScanLine className="size-4" />
                  สแกนอีกครั้ง
                </Button>
                {!mode.expanded && (
                  <Button
                    type="button"
                    size="touch"
                    className="flex-1"
                    onClick={() => {
                      if (canLeave) {
                        // Keep form draft safe by showing full location breakdown inside the read-only overlay
                        setMode({ ...mode, expanded: true });
                      } else {
                        onClose();
                        router.push(`/stock/${detailItem.id}`);
                      }
                    }}
                  >
                    ดูยอดแยกที่เก็บ
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
