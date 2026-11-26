"use client";

import { useParams } from "next/navigation";
import { RequirePermission } from "@/components/require-permission";
import { ItemStock } from "@/features/stock/item-stock";
import { PERM } from "@/lib/queries";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequirePermission any={PERM.view}>
      <ItemStock id={Number(id)} />
    </RequirePermission>
  );
}
