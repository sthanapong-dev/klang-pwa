import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, fetchPage } from "@/lib/api/client";
import type { CreateMovementBody, Item, Location, Movement, MovementListItem, Reason, StockBalance, StockSummary } from "@/lib/api/types";

export const PERM = {
  in: "stock_in.create",
  out: "stock_out.create",
  /** GET /stock-balances accepts any of these */
  view: ["stock.view", "movement.view", "opening.create", "stock_in.create", "stock_out.create", "transfer.create", "adjust.create"],
} as const;

export const useLocations = () =>
  useQuery({ queryKey: ["locations"], queryFn: () => api<Location[]>("/locations"), staleTime: 5 * 60_000 });

/** places stock can be put in / taken from */
export const storable = (list: Location[] | undefined) => (list ?? []).filter((l) => l.is_active && l.is_storable);

export const useReasons = () =>
  useQuery({ queryKey: ["movement-reasons"], queryFn: () => api<Reason[]>("/movement-reasons"), staleTime: 5 * 60_000 });

export function useItemSearch(search: string, enabled = true) {
  return useQuery({
    queryKey: ["items", "search", search],
    queryFn: async () => (await fetchPage<Item>("/items", { search: search || undefined, status: "ACTIVE" }, 1, 20)).items,
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

/** one item by exact code or barcode (scanner / camera); null when none or several match */
export async function findItemByCode(code: string): Promise<Item | null> {
  const items = (await fetchPage<Item>("/items", { search: code, status: "ACTIVE" }, 1, 20)).items;
  const c = code.trim().toLowerCase();
  return items.find((i) => i.barcode?.toLowerCase() === c || i.code.toLowerCase() === c) ?? (items.length === 1 ? items[0] : null);
}

export function useSummary(search: string) {
  return useQuery({
    queryKey: ["stock-balances", "summary", search],
    queryFn: () => fetchPage<StockSummary>("/stock-balances/summary", { search: search || undefined }, 1, 50),
    placeholderData: keepPreviousData,
  });
}

/** every place holding the item */
export function useItemBalances(itemId: number | null) {
  return useQuery({
    queryKey: ["stock-balances", "item", itemId],
    queryFn: async () => (await fetchPage<StockBalance>("/stock-balances", { item_id: itemId }, 1, 100)).items,
    enabled: !!itemId,
  });
}

/** on hand of these items at exactly one place (for the stock-out form) */
export function useStockAt(locationId: number | null, itemIds: number[]) {
  return useQuery({
    queryKey: ["stock-balances", "at", locationId, itemIds],
    queryFn: async () => {
      const rows = await Promise.all(
        itemIds.map((id) => fetchPage<StockBalance>("/stock-balances", { item_id: id, location_id: locationId, include_sublocations: false }, 1, 5))
      );
      return Object.fromEntries(itemIds.map((id, i) => [id, rows[i].items[0]?.qty ?? "0"])) as Record<number, string>;
    },
    enabled: !!locationId && itemIds.length > 0,
    placeholderData: keepPreviousData,
  });
}

/** create and confirm in one call (all or nothing) */
export function useSubmitMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, idempotencyKey }: { body: CreateMovementBody; idempotencyKey: string }) =>
      api<Movement>("/stock-movements", { method: "POST", body: { ...body, confirm: true }, headers: { "Idempotency-Key": idempotencyKey } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["stock-balances"] });
      void qc.invalidateQueries({ queryKey: ["items"] });
      void qc.invalidateQueries({ queryKey: ["stock-movements"] });
    },
  });
}

export function useRecentMovements() {
  return useQuery({
    queryKey: ["stock-movements", "recent"],
    queryFn: () => fetchPage<MovementListItem>("/stock-movements", { mine: true, status: "CONFIRMED" }, 1, 10),
  });
}
