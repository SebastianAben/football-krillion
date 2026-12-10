import {
  createApiMatchSessionBridge,
  type ApiClientOptions,
  type ApiMatchSessionBridge,
} from "./apiClient";
import {
  createApiMatchRepository,
  type ApiMatchRepository,
} from "./apiMatchRepository";
import { createApiTriviaRepository } from "./apiTriviaRepository";
import type { TriviaRepository } from "@/contracts/repositories";

export * from "./apiClient";
export * from "./entityCatalogClient";
export * from "./apiTriviaRepository";
export * from "./apiMatchRepository";

export interface ApiRepositoriesBundle {
  readonly triviaRepo: TriviaRepository;
  readonly matchRepo: ApiMatchRepository;
  readonly bridge: ApiMatchSessionBridge;
}

/**
 * Convenience factory pairing `createApiTriviaRepository` and `createApiMatchRepository`
 * over a shared session bridge for clean Part B shell wiring.
 */
export function createApiRepositories(
  options: ApiClientOptions = {}
): ApiRepositoriesBundle {
  const bridge = createApiMatchSessionBridge();
  return {
    triviaRepo: createApiTriviaRepository({ ...options, bridge }),
    matchRepo: createApiMatchRepository({ ...options, bridge }),
    bridge,
  };
}
