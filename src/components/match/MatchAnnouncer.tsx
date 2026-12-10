"use client";

export interface MatchAnnouncerProps {
  readonly message: string;
}

/**
 * Single visually hidden aria-live="polite" region for the match screen.
 * Prevents duplicate announcements across countdown, banner, and reveal panel.
 */
export function MatchAnnouncer({ message }: MatchAnnouncerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
      data-testid="match-announcer"
    >
      {message}
    </div>
  );
}
