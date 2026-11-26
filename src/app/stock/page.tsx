"use client";

import { RequirePermission } from "@/components/require-permission";
import { StockList } from "@/features/stock/stock-list";
import { PERM } from "@/lib/queries";

export default function Page() {
  return (
    <RequirePermission any={PERM.view}>
      <StockList />
    </RequirePermission>
  );
}
