"use client";

import Link from "next/link";
import { AlertTriangle, PackageX } from "lucide-react";
import { Header, Loading, Screen } from "@/components/app-shell";
import { ErrorAlert } from "@/components/error-alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Item } from "@/lib/api/types";
import { formatVariantOptions, qty } from "@/lib/format";
import { useItemBalances, useItemDetail } from "@/lib/queries";

type ItemWithVariant = Item & { options?: Record<string, string> | null };

export function ItemStock({ id }: { id: string }) {
  const balances = useItemBalances(id);
  const detail = useItemDetail(id);
  const rows = balances.data ?? [];
  const first = rows[0];
  const itemInfo = (detail.data?.item ?? null) as ItemWithVariant | null;
  const total = rows.reduce((sum, r) => sum + Number(r.qty), 0);
  const d = first?.unit.decimal_places ?? itemInfo?.base_unit.decimal_places ?? 3;
  const unitName = first?.unit.name ?? itemInfo?.base_unit.name ?? "";
  const title = first?.item.name ?? itemInfo?.name ?? "ยอดคงเหลือ";
  const variantText = formatVariantOptions(itemInfo?.options);

  return (
    <Screen>
      <Header title={title} back={true} />
      <div className="space-y-4 p-4" style={{ paddingBottom: "calc(var(--dock-height, 72px) + 1.5rem)" }}>
        {balances.isPending ? (
          <Loading />
        ) : balances.isError ? (
          <div className="space-y-2">
            <ErrorAlert error={balances.error} />
            <Button variant="outline" size="touch" className="w-full" onClick={() => void balances.refetch()}>
              ลองโหลดใหม่
            </Button>
          </div>
        ) : rows.length === 0 ? (
          detail.isPending ? (
            <Loading />
          ) : detail.data?.status === "not_found" ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <PackageX className="size-12 text-muted-foreground" />
              <div className="space-y-1">
                <p className="text-base font-semibold">ไม่พบสินค้านี้ในระบบ</p>
                <p className="text-sm text-muted-foreground">สินค้าอาจถูกลบหรือไม่มีอยู่ในเวิร์คสเปซนี้</p>
              </div>
              <Link href="/stock" className={buttonVariants({ variant: "outline", size: "touch" })}>
                กลับหน้ารายการยอดคงเหลือ
              </Link>
            </div>
          ) : itemInfo ? (
            <Card>
              <CardContent className="space-y-2 p-5 text-center">
                <div className="text-base font-semibold">{itemInfo.name}</div>
                {variantText && (
                  <div className="flex justify-center">
                    <Badge variant="secondary">{variantText}</Badge>
                  </div>
                )}
                <div className="text-sm text-muted-foreground">
                  {itemInfo.code}
                  {itemInfo.barcode ? ` · ${itemInfo.barcode}` : ""}
                </div>
                <div className="pt-2 text-4xl font-bold tabular-nums text-foreground">{qty(0, d)}</div>
                <div className="text-sm text-muted-foreground">{unitName} · สินค้านี้ไม่มียอดคงเหลือในทุกที่เก็บ</div>
              </CardContent>
            </Card>
          ) : (
            <div className="py-10 text-center text-sm text-muted-foreground">ไม่พบยอดคงเหลือของสินค้านี้ในคลัง</div>
          )
        ) : (
          <>
            <Card>
              <CardContent className="space-y-1.5 p-5 text-center">
                {variantText && (
                  <div className="flex justify-center">
                    <Badge variant="secondary">{variantText}</Badge>
                  </div>
                )}
                <div className="text-sm text-muted-foreground">
                  {first.item.code}
                  {first.item.barcode ? ` · ${first.item.barcode}` : ""}
                </div>
                <div className="mt-1 flex items-baseline justify-center gap-2">
                  <span className="text-4xl font-bold tabular-nums text-foreground">{qty(total, d)}</span>
                  <span className="text-base font-medium text-muted-foreground">{unitName}</span>
                </div>
                <div className="text-xs text-muted-foreground">รวมทุกที่เก็บ</div>
              </CardContent>
            </Card>
            <ul className="divide-y overflow-hidden rounded-(--panel-radius) bg-card ring-1 ring-foreground/10">
              {rows.map((r) => (
                <li key={r.location.id} className="flex items-center gap-3 px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-base font-medium">{r.location.name}</div>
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
                    <span className="text-lg font-semibold tabular-nums">{qty(r.qty, d)}</span>
                    <span className="ml-1 text-xs text-muted-foreground">{unitName}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Screen>
  );
}
