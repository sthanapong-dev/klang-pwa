"use client";

import { useCallback, useDeferredValue, useState } from "react";
import { Loading } from "@/components/app-shell";
import { ErrorAlert } from "@/components/error-alert";
import { Scanner, useCanScan } from "@/components/scanner";
import { SearchBar } from "@/components/search-bar";
import { errorMessage } from "@/lib/api/errors";
import type { Item } from "@/lib/api/types";
import { qty } from "@/lib/format";
import { findItemByCode, useItemSearch } from "@/lib/queries";

/** full-screen item search: type, a hardware scanner (types + Enter), or the camera */
export function ItemPicker({ onPick, onClose, startScanning = false }: { onPick: (item: Item) => void; onClose: () => void; startScanning?: boolean }) {
  const canScan = useCanScan();
  const [search, setSearch] = useState("");
  const deferred = useDeferredValue(search.trim());
  const [scanning, setScanning] = useState(startScanning);
  const [notFound, setNotFound] = useState<string | null>(null);
  const items = useItemSearch(deferred);

  const lookup = useCallback(
    async (code: string) => {
      setNotFound(null);
      try {
        const item = await findItemByCode(code);
        if (item) onPick(item);
        else {
          setSearch(code);
          setNotFound(`ไม่พบสินค้ารหัส "${code}"`);
        }
      } catch (err) {
        setNotFound(errorMessage(err));
      }
    },
    [onPick]
  );

  const onScanned = useCallback(
    (code: string) => {
      setScanning(false);
      void lookup(code);
    },
    [lookup]
  );

  return (
    <div className="fixed inset-0 z-40 mx-auto flex max-w-lg flex-col bg-muted">
      <div className="safe-top sticky top-0 bg-card p-2 shadow-sm">
        <SearchBar
          autoFocus
          value={search}
          onChange={(v) => {
            setSearch(v);
            setNotFound(null);
          }}
          onEnter={(v) => void lookup(v)}
          onScan={() => setScanning(true)}
          onClose={onClose}
        />
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-2">
        {notFound && <ErrorAlert>{notFound}</ErrorAlert>}
        {items.isPending ? (
          <Loading />
        ) : items.isError ? (
          <ErrorAlert error={items.error} />
        ) : items.data.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">ไม่พบสินค้า</p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-(--panel-radius) bg-card ring-1 ring-foreground/10">
            {items.data.map((item) => (
              <li key={item.id}>
                <button className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-muted" onClick={() => onPick(item)}>
                  {item.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image_url} alt="" className="size-10 shrink-0 rounded object-cover" />
                  ) : (
                    <div className="size-10 shrink-0 rounded bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{item.name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {item.code}
                      {item.barcode ? ` · ${item.barcode}` : ""}
                    </div>
                  </div>
                  <div className="text-right text-sm">
                    <div className="font-semibold">{qty(item.on_hand, item.base_unit.decimal_places)}</div>
                    <div className="text-xs text-muted-foreground">{item.base_unit.name}</div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {scanning && canScan && <Scanner onResult={onScanned} onClose={() => setScanning(false)} />}
    </div>
  );
}
