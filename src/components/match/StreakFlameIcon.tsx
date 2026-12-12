interface StreakFlameIconProps {
  readonly active?: boolean;
  readonly className?: string;
}

/**
 * 12x12 pixel-art streak flame sprite built from crisp pixel rects.
 * Active state uses the 3-step ramp: --fk-krill -> --fk-gold -> #FFF3C4.
 * Zero-streak state renders in muted neutral tones.
 */
export function StreakFlameIcon({
  active = true,
  className = "h-3 w-3 shrink-0",
}: StreakFlameIconProps) {
  const outer = active ? "var(--fk-krill)" : "var(--fk-border-strong)";
  const mid = active ? "var(--fk-gold)" : "var(--fk-text-muted)";
  const core = active ? "#FFF3C4" : "var(--fk-bg-overlay)";

  return (
    <svg
      viewBox="0 0 12 12"
      width="12"
      height="12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      data-testid="streak-flame-icon"
      data-active={active ? "true" : "false"}
      className={className}
    >
      {/* Flame tip */}
      <rect x="6" y="1" width="1" height="1" fill={outer} />
      <rect x="5" y="2" width="2" height="1" fill={outer} />
      {/* Upper body */}
      <rect x="4" y="3" width="4" height="1" fill={outer} />
      <rect x="3" y="4" width="6" height="1" fill={outer} />
      <rect x="5" y="4" width="2" height="1" fill={mid} />
      {/* Mid body with side lick */}
      <rect x="2" y="5" width="8" height="2" fill={outer} />
      <rect x="4" y="5" width="4" height="2" fill={mid} />
      <rect x="5" y="6" width="2" height="1" fill={core} />
      {/* Lower belly */}
      <rect x="2" y="7" width="8" height="2" fill={outer} />
      <rect x="3" y="7" width="6" height="2" fill={mid} />
      <rect x="4" y="7" width="4" height="2" fill={core} />
      {/* Base */}
      <rect x="3" y="9" width="6" height="1" fill={outer} />
      <rect x="4" y="9" width="4" height="1" fill={mid} />
      <rect x="4" y="10" width="4" height="1" fill={outer} />
    </svg>
  );
}
