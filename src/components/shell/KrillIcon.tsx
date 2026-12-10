interface KrillIconProps {
  readonly className?: string;
}

/**
 * 12x12 pixel Krill emblem built from crisp pixel rects using the coral ramp
 * from docs/design-system.md §1.3 & §4.8.
 */
export function KrillIcon({ className = "h-4 w-4" }: KrillIconProps) {
  return (
    <svg
      viewBox="0 0 12 12"
      width="12"
      height="12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
    >
      {/* Antennae */}
      <rect x="9" y="1" width="2" height="1" fill="#C29E70" />
      <rect x="8" y="2" width="1" height="1" fill="#FF7A6B" />
      {/* Tail fan */}
      <rect x="1" y="7" width="2" height="2" fill="#84262C" />
      <rect x="1" y="9" width="1" height="2" fill="#481E2E" />
      {/* Segmented curved body */}
      <rect x="3" y="6" width="2" height="2" fill="#B85736" />
      <rect x="4" y="4" width="3" height="2" fill="#FF7A6B" />
      <rect x="6" y="3" width="3" height="3" fill="#FF7A6B" />
      <rect x="7" y="3" width="2" height="1" fill="#C29E70" />
      {/* Eye */}
      <rect x="8" y="4" width="1" height="1" fill="#070B14" />
      {/* Legs */}
      <rect x="4" y="8" width="1" height="2" fill="#84262C" />
      <rect x="6" y="6" width="1" height="2" fill="#B85736" />
      <rect x="8" y="6" width="1" height="2" fill="#B85736" />
    </svg>
  );
}
