"use client";

export interface KickOffPlateProps {
  readonly visible: boolean;
  readonly stageCssWidth: number;
}

export function KickOffPlate({ visible, stageCssWidth }: KickOffPlateProps) {
  const topClass = stageCssWidth >= 640 ? "top-4" : "top-2";

  return (
    <div
      aria-hidden="true"
      data-testid="kickoff-plate"
      className={`motion-move pointer-events-none absolute inset-x-0 flex justify-center transition-[opacity,transform] duration-[160ms] ease-[var(--ease-out)] ${topClass} ${
        visible ? "scale-100 opacity-100" : "scale-[0.96] opacity-0"
      }`}
    >
      <div
        className="notch-chip border border-gold px-3 py-1 text-center"
        style={{ backgroundColor: "var(--fk-scrim)" }}
      >
        <span className="font-display wordmark-shadow text-display-2 text-gold uppercase">
          KICK OFF!
        </span>
      </div>
    </div>
  );
}
