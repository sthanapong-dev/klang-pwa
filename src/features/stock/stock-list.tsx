"use client";

import { useCallback, useDeferredValue, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Header, Loading, Screen } from "@/components/app-shell";
import { ErrorAlert } from "@/components/error-alert";
import { SearchBar } from "@/components/search-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/errors";
import type { StockSummary } from "@/lib/api/types";
import { formatVariantOptions, qty } from "@/lib/format";
import { lookupCode, useSummary } from "@/lib/queries";

type SummaryWithVariant = StockSummary & {
  item: StockSummary["item"] & { options?: Record<string, string> | null };
};

export function StockList() {
  const [search, setSearch] = useState("");
  const deferred = useDeferredValue(search.trim());
  const [lookingUp, setLookingUp] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();
  const summary = useSummary(deferred);

  const open = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      setMessage(null);
      if (!code) return;
      setLookingUp(true);
      try {
        const res = await lookupCode(code, { allowSummaryFallback: true, includeZero: true });
        if (res.kind === "exact") {
          router.push(`/stock/${res.item.id}`);
          return;
        }
        setSearch(code);
        if (res.kind === "multiple") {
          setMessage(
            res.unverifiedFallback
              ? `พบรายการที่ตรงกับ "${code}" (กรุณาเลือกรายการด้านล่าง)`
              : `พบรหัส "${code}" ตรงกันหลายรายการ กรุณาเลือกรายการด้านล่าง`,
          );
        } else if (res.kind === "fuzzy") {
          setMessage(`ไม่พบรหัสตรงกับ "${code}" พอดี แสดงรายการใกล้เคียงด้านล่าง`);
        } else if (res.kind === "forbidden") {
          setMessage("ไม่มีสิทธิ์ค้นหาจากรหัสสินค้าโดยตรง กรุณาพิมพ์ชื่อหรือรหัสเพื่อกรองจากยอดคงเหลือ");
        } else {
          setMessage(`ไม่พบสินค้ารหัส "${code}"`);
        }
      } catch (err) {
        setSearch(code);
        setMessage(errorMessage(err));
      } finally {
        setLookingUp(false);
      }
    },
    [router],
  );

  return (
    <Screen>
      <Header title="ยอดคงเหลือ" back="/" />
      <div className="sticky top-14 z-10 bg-muted p-4 pb-2">
        <SearchBar
          value={search}
          onChange={(v) => {
            setSearch(v);
            setMessage(null);
          }}
          onEnter={(v) => void open(v)}
        />
      </div>
      <div className="space-y-3 px-4" style={{ paddingBottom: "calc(var(--dock-height, 72px) + 1.5rem)" }}>
        {lookingUp && <Loading label={`กำลังค้นหารหัส "${search.trim()}"…`} />}
        {message && <ErrorAlert>{message}</ErrorAlert>}
        {summary.isPending ? (
          <Loading />
        ) : summary.isError ? (
          <div className="space-y-2">
            <ErrorAlert error={summary.error} />
            <Button variant="outline" size="touch" className="w-full" onClick={() => void summary.refetch()}>
              ลองโหลดใหม่
            </Button>
          </div>
        ) : summary.data.items.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            {deferred ? `ไม่พบสินค้าที่มียอดคงเหลือสำหรับ "${deferred}"` : "ไม่พบสินค้าที่มียอดคงเหลือ"}
          </p>
        ) : (
          <>
            <ul className="divide-y overflow-hidden rounded-(--panel-radius) bg-card ring-1 ring-foreground/10">
              {summary.data.items.map((raw) => {
                const s = raw as SummaryWithVariant;
                const variantText = formatVariantOptions(s.item.options);
                return (
                  <li key={s.item.id}>
                    <Link href={`/stock/${s.item.id}`} className="flex min-h-[64px] items-center gap-3 px-4 py-3 hover:bg-muted/40 active:bg-muted">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-base font-medium leading-snug">{s.item.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span>{s.item.code}</span>
                          {variantText && <Badge variant="secondary">{variantText}</Badge>}
                          {s.below_min && <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">ต่ำกว่าขั้นต่ำ</Badge>}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="flex items-baseline justify-end gap-1">
                          <span className="text-lg font-semibold tabular-nums">{qty(s.on_hand, s.unit.decimal_places)}</span>
                          <span className="text-xs text-muted-foreground">{s.unit.name}</span>
                        </div>
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {summary.data.meta.total > summary.data.items.length && (
              <p className="text-center text-xs text-muted-foreground">
                แสดง {summary.data.items.length} จาก {summary.data.meta.total} รายการ — พิมพ์ค้นหาเพื่อกรอง
              </p>
            )}
          </>
        )}
      </div>
    </Screen>
  );
}
