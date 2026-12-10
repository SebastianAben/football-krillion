import type { PromptCategory } from "@/contracts/trivia";
import type { AutocompleteEntity } from "@/engine/match/normalize";
import { apiRequest, type ApiClientOptions } from "./apiClient";

export interface FetchEntityCatalogOptions extends ApiClientOptions {
  readonly category?: PromptCategory;
}

export interface EntityCatalogApiResponse {
  readonly entities: readonly AutocompleteEntity[];
  readonly isSyntheticFallback: boolean;
}

/**
 * Fetches the client-safe autocomplete entity catalog from `GET /api/entities`.
 */
export async function fetchEntityCatalog(
  options: FetchEntityCatalogOptions = {}
): Promise<EntityCatalogApiResponse> {
  const query = options.category
    ? `?category=${encodeURIComponent(options.category)}`
    : "";
  return apiRequest<EntityCatalogApiResponse>(
    `/api/entities${query}`,
    { method: "GET" },
    options
  );
}
