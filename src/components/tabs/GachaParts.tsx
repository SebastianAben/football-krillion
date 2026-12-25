import type { ReactNode } from "react";
import type { SkinDefinition } from "@/contracts/skins";
import { amount } from "./gachaText";
import { ShirtThumbnail } from "./LockerRoomCanvas";

export function ShardIcon() {
  return <i aria-hidden="true" className="shard-icon" />;
}

export function MeterBar({ value, of, color, marks = 0 }: {
  readonly value: number;
  readonly of: number;
  readonly color: string;
  /** Thin gaps that cut the bar into this many parts. */
  readonly marks?: number;
}) {
  return (
    <span aria-hidden="true" className="meter">
      <i style={{ width: `${Math.min(100, (100 * value) / of)}%`, background: color }} />
      {Array.from({ length: Math.max(0, marks - 1) }, (_, i) => (
        <u key={i} style={{ left: `${(100 * (i + 1)) / marks}%` }} />
      ))}
    </span>
  );
}

/** The skin the player saves for. `dpr` null leaves the shirt out. */
export function ShardGoal({ skin, shards, price, dpr, children }: {
  readonly skin: SkinDefinition;
  readonly shards: number;
  readonly price: number;
  readonly dpr: number | null;
  readonly children?: ReactNode;
}) {
  return (
    <div className="shard-goal" data-testid="shard-goal">
      {dpr === null ? null : <span className="shop__peg"><ShirtThumbnail skin={skin} dpr={dpr} /></span>}
      <div className="grid min-w-0 flex-1 gap-1.5">
        <p className="truncate text-sm font-semibold text-fg">Your goal: {skin.name}</p>
        <MeterBar value={shards} of={price} color="var(--fk-shard)" />
        <p className="tabular flex items-center gap-1.5 text-xs font-semibold text-fg-secondary">
          <ShardIcon />
          {shards >= price ? "Ready to buy" : `${amount(shards)} of ${amount(price)}`}
        </p>
      </div>
      {children}
    </div>
  );
}
