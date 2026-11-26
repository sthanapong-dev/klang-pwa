"use client";

import { RequirePermission } from "@/components/require-permission";
import { MovementForm } from "@/features/movements/movement-form";
import { PERM } from "@/lib/queries";

export default function Page() {
  return (
    <RequirePermission any={[PERM.out]}>
      <MovementForm kind="OUT" />
    </RequirePermission>
  );
}
