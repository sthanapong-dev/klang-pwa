// Generated from the backend OpenAPI spec: `bun run api:types` (backend must be running)
import type { components, paths } from "./schema";

export type { components, paths };
type S = components["schemas"];

export type AuthUser = S["AuthUser"];
export type TokenResponse = S["TokenResponse"];
export type OrganizationRef = S["OrganizationRef"];
export type Item = S["Item"];
export type Location = S["Location"];
export type Reason = S["MovementReason"];
export type Movement = S["Movement"];
export type MovementListItem = S["MovementListItem"];
export type StockBalance = S["StockBalance"];
export type StockSummary = S["StockSummary"];

type Json<T> = T extends { content: { "application/json": infer B } } ? B : never;

/** JSON body of a path + method in the spec */
export type ApiBody<P extends keyof paths, M extends keyof paths[P]> = paths[P][M] extends { requestBody?: infer B }
  ? Json<NonNullable<B>>
  : never;

export type CreateMovementBody = ApiBody<"/api/v1/stock-movements", "post">;
export type PageMeta = { page: number; limit: number; total: number; total_pages: number };
export type Page<T> = { items: T[]; meta: PageMeta };
