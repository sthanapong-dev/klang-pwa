"use client";

import { useCallback, useDeferredValue, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Loading } from "@/components/app-shell";
import { ErrorAlert } from "@/components/error-alert";
import { Scanner, useCanScan } from "@/components/scanner";
import { SearchBar } from "@/components/search-bar";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/errors";
import type { Item } from "@/lib/api/types";
import { formatVariantOptions, qty } from "@/lib/format";
import { lookupCode, useItemSearch } from "@/lib/queries";

type ItemWithVariantMeta = Item & {
  options?: Record<string, string> | null;
  product?: { id: number; name: string } | null;
  variant_count?: number;
};

type LookupBanner = {
  kind: "not_found" | "multiple" | "fuzzy" | "error" | "forbidden";
  message: string;
  code?: string;
  candidates?: Item[];
  hasMore?: boolean;
};

/** full-screen item search: type, a hardware scanner (types + Enter), or the camera */
export function ItemPicker({ onPick, onClose, startScanning = false }: { onPick: (item: Item) => void; onClose: () => void; startScanning?: boolean }) {
  const canScan = useCanScan();
  const [search, setSearch] = useState("");
  const deferred = useDeferredValue(search.trim());
  const [scanning, setScanning] = useState(startScanning);
  const [lookingUp, setLookingUp] = useState(false);
  const [banner, setBanner] = useState<LookupBanner | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<{ id: number; name: string } | null>(null);

  const groupedQuery = useItemSearch(deferred, !selectedProduct, { groupVariants: true });
  const variantsQuery = useItemSearch("", Boolean(selectedProduct), { productId: selectedProduct?.id ?? null });
  const activeQuery = selectedProduct ? variantsQuery : groupedQuery;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (scanning) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (selectedProduct) setSelectedProduct(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [scanning, selectedProduct, onClose]);

  const lookup = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      setBanner(null);
      setSelectedProduct(null);
      setLookingUp(true);
      try {
        const res = await lookupCode(code);
        if (res.kind === "exact") {
          onPick(res.item);
          return;
        }
        setSearch(code);
        if (res.kind === "multiple") {
          setBanner({
            kind: "multiple",
            code,
            candidates: res.items,
            hasMore: res.hasMore,
            message: res.hasMore
              ? `พบรหัส "${code}" และยังมีรายการอื่นเพิ่มเติม กรุณาเลือกรายการที่ต้องการ`
              : `พบรหัส "${code}" ตรงกัน ${res.items.length} รายการ กรุณาเลือกรายการที่ต้องการ`,
          });
        } else if (res.kind === "fuzzy") {
          setBanner({
            kind: "fuzzy",
            code,
            candidates: res.items,
            hasMore: res.hasMore,
            message: `ไม่พบรหัสตรงกับ "${code}" พอดี แต่พบรายการใกล้เคียง ${res.items.length} รายการ`,
          });
        } else if (res.kind === "forbidden") {
          setBanner({
            kind: "forbidden",
            code,
            message: "ไม่มีสิทธิ์ค้นหารายการสินค้า",
          });
        } else {
          setBanner({
            kind: "not_found",
            code,
            message: `ไม่พบสินค้ารหัส "${code}"`,
          });
        }
      } catch (err) {
        setSearch(code);
        setBanner({
          kind: "error",
          code,
          message: errorMessage(err),
        });
      } finally {
        setLookingUp(false);
      }
    },
    [onPick],
  );

  const onScanned = useCallback(
    (code: string) => {
      setScanning(false);
      void lookup(code);
    },
    [lookup],
  );

  const handleRowClick = (raw: Item) => {
    const item = raw as ItemWithVariantMeta;
    if (!selectedProduct && item.product && (item.variant_count ?? 1) > 1) {
      setSelectedProduct({ id: item.product.id, name: item.product.name });
      return;
    }
    onPick(raw);
  };

  const pagedItems = activeQuery.data?.pages.flatMap((p) => p.items) ?? [];
  const totalCount = activeQuery.data?.pages[0]?.meta.total ?? pagedItems.length;
  const listItems = banner?.candidates ?? pagedItems;
  const canLoadMore = !banner?.candidates && Boolean(activeQuery.hasNextPage);

  return (
    <div role="dialog" aria-modal="true" aria-label="ค้นหาสินค้า" className="fixed inset-0 z-40 mx-auto flex max-w-lg flex-col bg-muted">
      <div className="safe-top sticky top-0 space-y-2 bg-card p-3 shadow-sm">
        <SearchBar
          autoFocus
          value={search}
          onChange={(v) => {
            setSearch(v);
            setBanner(null);
            if (selectedProduct) setSelectedProduct(null);
          }}
          onEnter={(v) => void lookup(v)}
          onClose={onClose}
        />
        {selectedProduct && (
          <div className="flex items-center gap-2 rounded-lg bg-muted/70 px-2 py-1.5">
            <Button variant="ghost" size="sm" className="h-9 px-2" onClick={() => setSelectedProduct(null)}>
              <ChevronLeft className="size-4" />
              กลับ
            </Button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{selectedProduct.name}</div>
              <div className="text-xs text-muted-foreground">เลือกรุ่นย่อย (SKU) ที่ต้องการ</div>
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {lookingUp && <Loading label={`กำลังค้นหารหัส "${search.trim()}"…`} />}

        {banner && (
          <div className="space-y-2 rounded-(--panel-radius) border border-border bg-card p-3 shadow-xs">
            <ErrorAlert>{banner.message}</ErrorAlert>
            {banner.code && (banner.kind === "error" || banner.kind === "not_found") && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="h-11 px-3" onClick={() => void lookup(banner.code!)}>
                  ลองค้นหาอีกครั้ง
                </Button>
              </div>
            )}
          </div>
        )}

        {!lookingUp && activeQuery.isPending && !banner?.candidates ? (
          <Loading />
        ) : !lookingUp && activeQuery.isError && !banner?.candidates ? (
          <div className="space-y-2">
            <ErrorAlert error={activeQuery.error} />
            <Button variant="outline" size="touch" className="w-full" onClick={() => void activeQuery.refetch()}>
              ลองโหลดใหม่
            </Button>
          </div>
        ) : !lookingUp && listItems.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            {search.trim() ? `ไม่พบสินค้าที่ตรงกับ "${search.trim()}"` : "ไม่มีรายการสินค้า"}
          </div>
        ) : (
          !lookingUp && (
            <>
              <ul className="divide-y overflow-hidden rounded-(--panel-radius) bg-card ring-1 ring-foreground/10">
                {listItems.map((raw) => {
                  const item = raw as ItemWithVariantMeta;
                  const isParent = !selectedProduct && Boolean(item.product) && (item.variant_count ?? 1) > 1;
                  const variantLabel = formatVariantOptions(item.options);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="flex min-h-[60px] w-full items-center gap-3 px-3 py-3 text-left hover:bg-muted/40 active:bg-muted"
                        onClick={() => handleRowClick(raw)}
                      >
                        {item.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.image_url} alt="" className="size-11 shrink-0 rounded object-cover" />
                        ) : (
                          <div className="size-11 shrink-0 rounded bg-muted" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-base font-medium leading-snug">
                            {isParent ? item.product!.name : item.name}
                          </div>
                          {!isParent && variantLabel && (
                            <div className="truncate text-xs font-medium text-brand">{variantLabel}</div>
                          )}
                          <div className="truncate text-xs text-muted-foreground">
                            {isParent ? `มี ${item.variant_count} รุ่นย่อย · กดเพื่อเลือกรุ่น` : `${item.code}${item.barcode ? ` · ${item.barcode}` : ""}`}
                          </div>
                        </div>
                        {isParent ? (
                          <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                        ) : (
                          <div className="shrink-0 text-right text-sm">
                            <div className="font-semibold tabular-nums">{qty(item.on_hand, item.base_unit.decimal_places)}</div>
                            <div className="text-xs text-muted-foreground">{item.base_unit.name}</div>
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {canLoadMore && (
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  className="w-full"
                  disabled={activeQuery.isFetchingNextPage}
                  onClick={() => void activeQuery.fetchNextPage()}
                >
                  {activeQuery.isFetchingNextPage
                    ? "กำลังโหลดเพิ่มเติม…"
                    : `โหลดเพิ่ม (แสดง ${listItems.length} จาก ${totalCount} รายการ)`}
                </Button>
              )}
              {banner?.hasMore && (
                <p className="text-center text-xs text-muted-foreground">
                  ยังมีรายการเพิ่มเติม — พิมพ์คำค้นหาให้แคบลงหากยังไม่พบรายการที่ต้องการ
                </p>
              )}
            </>
          )
        )}
      </div>

      {scanning && canScan && <Scanner onResult={onScanned} onClose={() => setScanning(false)} />}
    </div>
  );
}
