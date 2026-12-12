import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { expect, it, vi } from "vitest";
import { prompts, type NewPromptRow } from "@/db/schema";
import { seedDatabase } from "@/db/seed";
import { loadCuratedDataset } from "@/server/trivia";

const { insert } = vi.hoisted(() => ({ insert: vi.fn() }));

vi.mock("@/db/index", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/db/index")>(),
  getDb: () => ({
    transaction: (run: (tx: { insert: typeof insert }) => Promise<void>) => run({ insert }),
  }),
}));

it("upserts the festive flag for all eight curated Christmas prompts", async () => {
  const values = vi.fn<(rows: NewPromptRow[]) => { onConflictDoUpdate: typeof update }>();
  const update = vi.fn<(options: { set: { festivePool: SQL } }) => Promise<void>>();
  values.mockReturnValue({ onConflictDoUpdate: update });
  update.mockResolvedValue(undefined);
  insert.mockImplementation((table) => table === prompts
    ? { values }
    : { values: () => ({ onConflictDoUpdate: async () => {} }) });

  await seedDatabase();

  const dataset = loadCuratedDataset();
  const rows = values.mock.calls[0]![0];
  const festiveRows = rows.filter(({ festivePool }) => festivePool);
  expect(rows).toHaveLength(dataset.prompts.length);
  expect(rows.every(({ festivePool }) => typeof festivePool === "boolean")).toBe(true);
  expect(festiveRows).toHaveLength(8);
  expect(festiveRows.map(({ id }) => id)).toEqual(
    dataset.prompts.filter(({ festivePool }) => festivePool).map(({ id }) => id)
  );
  const { festivePool } = update.mock.calls[0]![0].set;
  expect(new PgDialect().sqlToQuery(festivePool).sql).toBe("excluded.festive_pool");
});
