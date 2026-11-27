import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, fetchPage } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import type { CreateMovementBody, Item, Location, Movement, MovementListItem, Page, Reason, StockBalance, StockSummary } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth";

export const PERM = {
  in: "stock_in.create",
  out: "stock_out.create",
  /** GET /stock-balances accepts any of these */
  view: ["stock.view", "movement.view", "opening.create", "stock_in.create", "stock_out.create", "transfer.create", "adjust.create"],
} as const;

const useOrgKey = () => useAuthStore((s) => s.organization?.id ?? s.organization?.ref ?? null);

export const useLocations = () => {
  const orgKey = useOrgKey();
  return useQuery({
    queryKey: ["ws", orgKey, "locations"],
    queryFn: () => api<Location[]>("/locations"),
    enabled: Boolean(orgKey),
    staleTime: 5 * 60_000,
  });
};

/** places stock can be put in / taken from */
export const storable = (list: Location[] | undefined) => (list ?? []).filter((l) => l.is_active && l.is_storable);

export const useReasons = () => {
  const orgKey = useOrgKey();
  return useQuery({
    queryKey: ["ws", orgKey, "movement-reasons"],
    queryFn: () => api<Reason[]>("/movement-reasons"),
    enabled: Boolean(orgKey),
    staleTime: 5 * 60_000,
  });
};

export function useItemSearch(search: string, enabled = true, opts?: { groupVariants?: boolean; productId?: number | null }) {
  const orgKey = useOrgKey();
  const groupVariants = opts?.groupVariants ?? false;
  const productId = opts?.productId ?? null;
  return useInfiniteQuery({
    queryKey: ["ws", orgKey, "items", "search", search, groupVariants, productId],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      fetchPage<Item>(
        "/items",
        {
          search: search || undefined,
          status: "ACTIVE",
          group_variants: groupVariants ? true : undefined,
          product_id: productId ?? undefined,
        },
        pageParam,
        30,
      ),
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.total_pages ? lastPage.meta.page + 1 : undefined,
    enabled: Boolean(orgKey) && enabled,
    staleTime: 30_000,
  });
}

export function useItemDetail(itemId: number | null) {
  const orgKey = useOrgKey();
  return useQuery({
    queryKey: ["ws", orgKey, "items", "detail", itemId],
    queryFn: async (): Promise<{ item: Item | null; status: "ok" | "not_found" | "forbidden" }> => {
      try {
        const item = await api<Item>(`/items/${itemId}`);
        return { item, status: "ok" };
      } catch (err) {
        if (isApiError(err)) {
          if (err.status === 404 || err.code === "RECORD_NOT_FOUND") return { item: null, status: "not_found" };
          if (err.status === 403 || err.code === "INSUFFICIENT_PERMISSION") return { item: null, status: "forbidden" };
        }
        throw err;
      }
    },
    enabled: Boolean(orgKey) && !!itemId && Number.isFinite(itemId),
    retry: false,
  });
}

export type LookupResult =
  | { kind: "exact"; item: Item }
  | { kind: "multiple"; items: Item[]; hasMore: boolean; unverifiedFallback?: boolean }
  | { kind: "fuzzy"; items: Item[]; hasMore: boolean }
  | { kind: "not_found" }
  | { kind: "forbidden" };

function summaryToItem(s: StockSummary): Item {
  const sAny = s as StockSummary & {
    item: Item & { options?: Record<string, string> | null; product?: { id: number; name: string } | null; barcode?: string | null };
  };
  return {
    ...sAny.item,
    base_unit: sAny.item.base_unit ?? s.unit,
    on_hand: s.on_hand,
  } as Item;
}

/** Resolve a scanned or entered code across all matching pages (up to 5 pages); never auto-pick if pages remain unchecked or fallback lacks barcode/variant fields. */
export async function lookupCode(code: string, opts?: { allowSummaryFallback?: boolean; includeZero?: boolean }): Promise<LookupResult> {
  const q = code.trim();
  if (!q) return { kind: "not_found" };

  const MAX_PAGES = 5;
  const PAGE_LIMIT = 50;
  const norm = q.toLowerCase();
  const allItems: Item[] = [];
  let totalPages = 1;
  let usedFallback = false;

  const fetchLookupPage = async (pageNum: number): Promise<Page<Item> | "forbidden"> => {
    if (!usedFallback) {
      try {
        return await fetchPage<Item>("/items", { search: q, status: "ACTIVE" }, pageNum, PAGE_LIMIT);
      } catch (err) {
        if (isApiError(err) && (err.status === 403 || err.code === "INSUFFICIENT_PERMISSION")) {
          if (!opts?.allowSummaryFallback) return "forbidden";
          usedFallback = true;
        } else {
          throw err;
        }
      }
    }
    try {
      const summary = await fetchPage<StockSummary>(
        "/stock-balances/summary",
        { search: q, include_zero: opts?.includeZero ? true : undefined },
        pageNum,
        PAGE_LIMIT,
      );
      return { items: summary.items.map(summaryToItem), meta: summary.meta };
    } catch (fallbackErr) {
      if (isApiError(fallbackErr) && (fallbackErr.status === 403 || fallbackErr.code === "INSUFFICIENT_PERMISSION")) {
        return "forbidden";
      }
      throw fallbackErr;
    }
  };

  for (let pageNum = 1; pageNum <= Math.min(totalPages, MAX_PAGES); pageNum++) {
    const res = await fetchLookupPage(pageNum);
    if (res === "forbidden") return { kind: "forbidden" };
    allItems.push(...res.items);
    totalPages = Math.max(1, res.meta.total_pages);
  }

  const hasMore = totalPages > MAX_PAGES;
  if (usedFallback) {
    if (allItems.length === 0) return { kind: "not_found" };
    return { kind: "multiple", items: allItems, hasMore, unverifiedFallback: true };
  }

  const exact = allItems.filter((i) => i.code.toLowerCase() === norm || (i.barcode && i.barcode.toLowerCase() === norm));

  if (!hasMore && exact.length === 1) return { kind: "exact", item: exact[0] };
  if (exact.length > 0) return { kind: "multiple", items: exact, hasMore };
  if (allItems.length === 0) return { kind: "not_found" };
  return { kind: "fuzzy", items: allItems, hasMore };
}

export function useSummary(search: string) {
  const orgKey = useOrgKey();
  return useQuery({
    queryKey: ["ws", orgKey, "stock-balances", "summary", search],
    queryFn: () => fetchPage<StockSummary>("/stock-balances/summary", { search: search || undefined }, 1, 50),
    enabled: Boolean(orgKey),
    placeholderData: keepPreviousData,
  });
}

/** every place holding the item */
export function useItemBalances(itemId: number | null) {
  const orgKey = useOrgKey();
  return useQuery({
    queryKey: ["ws", orgKey, "stock-balances", "item", itemId],
    queryFn: async () => (await fetchPage<StockBalance>("/stock-balances", { item_id: itemId }, 1, 100)).items,
    enabled: Boolean(orgKey) && !!itemId,
  });
}

/** paged locations holding an item (supports load-more when an item spans >100 locations) */
export function useItemBalancesPaged(itemId: number | null) {
  const orgKey = useOrgKey();
  return useInfiniteQuery({
    queryKey: ["ws", orgKey, "stock-balances", "item-paged", itemId],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchPage<StockBalance>("/stock-balances", { item_id: itemId }, pageParam, 50),
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.total_pages ? lastPage.meta.page + 1 : undefined,
    enabled: Boolean(orgKey) && !!itemId,
  });
}

/** on hand of these items at exactly one place (for the stock-out form) */
export function useStockAt(locationId: number | null, itemIds: number[]) {
  const orgKey = useOrgKey();
  const key = [...itemIds].sort((a, b) => a - b).join(",");
  return useQuery({
    queryKey: ["ws", orgKey, "stock-balances", "at", locationId, key],
    queryFn: async () => {
      const rows = await Promise.all(
        itemIds.map((id) => fetchPage<StockBalance>("/stock-balances", { item_id: id, location_id: locationId, include_sublocations: false }, 1, 5)),
      );
      return Object.fromEntries(itemIds.map((id, i) => [id, rows[i].items[0]?.qty ?? "0"])) as Record<number, string>;
    },
    enabled: Boolean(orgKey) && !!locationId && itemIds.length > 0,
  });
}

/** create and confirm in one call (all or nothing) */
export function useSubmitMovement() {
  const qc = useQueryClient();
  const orgKey = useOrgKey();
  return useMutation({
    mutationFn: ({ body, idempotencyKey }: { body: CreateMovementBody; idempotencyKey: string }) =>
      api<Movement>("/stock-movements", { method: "POST", body: { ...body, confirm: true }, headers: { "Idempotency-Key": idempotencyKey } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["ws", orgKey, "stock-balances"] });
      void qc.invalidateQueries({ queryKey: ["ws", orgKey, "items"] });
      void qc.invalidateQueries({ queryKey: ["ws", orgKey, "stock-movements"] });
    },
  });
}

export function useRecentMovements() {
  const orgKey = useOrgKey();
  return useQuery({
    queryKey: ["ws", orgKey, "stock-movements", "recent"],
    queryFn: () => fetchPage<MovementListItem>("/stock-movements", { mine: true, status: "CONFIRMED" }, 1, 10),
    enabled: Boolean(orgKey),
    retry: false,
  });
}
