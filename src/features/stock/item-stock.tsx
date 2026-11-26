"use client";

import { AlertTriangle } from "lucide-react";
import { Header, Loading, Screen } from "@/components/app-shell";
import { ErrorAlert } from "@/components/error-alert";
import { Card, CardContent } from "@/components/ui/card";
import { qty } from "@/lib/format";
import { useItemBalances } from "@/lib/queries";

export function ItemStock({ id }: { id: number }) {
  const balances = useItemBalances(id);
  const rows = balances.data ?? [];
  const first = rows[0];
  const total = rows.reduce((sum, r) => sum + Number(r.qty), 0);
  const d = first?.unit.decimal_places ?? 3;

  return (
    <Screen>
      <Header title={first?.item.name ?? "ยอดคงเหลือ"} back={true} />
      <div className="space-y-3 p-3">
        {balances.isPending ? (
          <Loading />
        ) : balances.isError ? (
          <ErrorAlert error={balances.error} />
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">สินค้านี้ไม่มียอดคงเหลือ</p>
        ) : (
          <>
            <Card>
              <CardContent className="text-center">
                <div className="text-sm text-muted-foreground">
                  {first.item.code}
                  {first.item.barcode ? ` · ${first.item.barcode}` : ""}
                </div>
                <div className="mt-1 text-4xl font-bold text-foreground">{qty(total, d)}</div>
                <div className="text-sm text-muted-foreground">{first.unit.name} ทุกที่เก็บ</div>
              </CardContent>
            </Card>
            <ul className="divide-y overflow-hidden rounded-(--panel-radius) bg-card ring-1 ring-foreground/10">
              {rows.map((r) => (
                <li key={r.location.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{r.location.name}</div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {r.warehouse.name} · {r.location.code}
                      {!r.location.counts_as_available && (
                        <span className="inline-flex items-center gap-0.5 text-amber-700">
                          <AlertTriangle className="size-3" /> ไม่นับเป็นพร้อมใช้
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-lg font-semibold">{qty(r.qty, d)}</div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Screen>
  );
}
