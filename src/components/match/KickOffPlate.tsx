"use client";

export interface KickOffPlateProps {
  readonly visible: boolean;
}

export function KickOffPlate({ visible }: KickOffPlateProps) {
  return (
    <div
      aria-hidden="true"
      data-testid="kickoff-plate"
      className={`motion-move kickoff-plate pointer-events-none fixed inset-x-0 flex justify-center transition-[opacity,transform] duration-[160ms] ease-[var(--ease-out)] ${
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
