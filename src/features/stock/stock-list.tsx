"use client";

import { useCallback, useDeferredValue, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Header, Loading, Screen } from "@/components/app-shell";
import { ErrorAlert } from "@/components/error-alert";
import { Scanner } from "@/components/scanner";
import { SearchBar } from "@/components/search-bar";
import { Badge } from "@/components/ui/badge";
import { errorMessage } from "@/lib/api/errors";
import { qty } from "@/lib/format";
import { findItemByCode, useSummary } from "@/lib/queries";

export function StockList() {
  const [search, setSearch] = useState("");
  const deferred = useDeferredValue(search.trim());
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();
  const summary = useSummary(deferred);

  const open = useCallback(
    async (code: string) => {
      setScanning(false);
      setMessage(null);
      try {
        const item = await findItemByCode(code);
        if (item) router.push(`/stock/${item.id}`);
        else {
          setSearch(code);
          setMessage(`ไม่พบสินค้ารหัส "${code}"`);
        }
      } catch (err) {
        setMessage(errorMessage(err));
      }
    },
    [router]
  );

  return (
    <Screen>
      <Header title="ยอดคงเหลือ" back="/" />
      <div className="sticky top-14 z-10 bg-muted p-3 pb-2">
        <SearchBar
          value={search}
          onChange={(v) => {
            setSearch(v);
            setMessage(null);
          }}
          onEnter={(v) => void open(v)}
          onScan={() => setScanning(true)}
        />
      </div>
      <div className="space-y-2 px-3 pb-6">
        {message && <ErrorAlert>{message}</ErrorAlert>}
        {summary.isPending ? (
          <Loading />
        ) : summary.isError ? (
          <ErrorAlert error={summary.error} />
        ) : summary.data.items.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">ไม่พบสินค้าที่มียอดคงเหลือ</p>
        ) : (
          <>
            <ul className="divide-y overflow-hidden rounded-(--panel-radius) bg-card ring-1 ring-foreground/10">
              {summary.data.items.map((s) => (
                <li key={s.item.id}>
                  <Link href={`/stock/${s.item.id}`} className="flex items-center gap-3 px-3 py-3 active:bg-muted">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{s.item.name}</div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {s.item.code}
                        {s.below_min && <Badge className="bg-amber-100 text-amber-800">ต่ำกว่าขั้นต่ำ</Badge>}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-semibold">{qty(s.on_hand, s.unit.decimal_places)}</div>
                      <div className="text-xs text-muted-foreground">{s.unit.name}</div>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
            {summary.data.meta.total > summary.data.items.length && (
              <p className="text-center text-xs text-muted-foreground">
                แสดง {summary.data.items.length} จาก {summary.data.meta.total} รายการ — พิมพ์ค้นหาเพื่อกรอง
              </p>
            )}
          </>
        )}
      </div>
      {scanning && <Scanner onResult={(c) => void open(c)} onClose={() => setScanning(false)} />}
    </Screen>
  );
}
