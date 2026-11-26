"use client";

import { ScanLine, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCanScan } from "./scanner";

/** search box + camera button; Enter = exact code / barcode (hardware scanners) */
export function SearchBar({
  value,
  onChange,
  onEnter,
  onScan,
  onClose,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter?: (v: string) => void;
  onScan?: () => void;
  onClose?: () => void;
  autoFocus?: boolean;
}) {
  const canScan = useCanScan();
  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus={autoFocus}
          enterKeyHint="search"
          type="search"
          className="h-11 pl-9"
          placeholder="ค้นหารหัส ชื่อ หรือบาร์โค้ด"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && value.trim() && onEnter) {
              e.preventDefault();
              onEnter(value.trim());
            }
          }}
        />
      </div>
      {canScan && onScan && (
        <Button size="icon-touch" aria-label="สแกน" onClick={onScan}>
          <ScanLine />
        </Button>
      )}
      {onClose && (
        <Button variant="ghost" size="icon-touch" aria-label="ปิด" onClick={onClose}>
          <X />
        </Button>
      )}
    </div>
  );
}
