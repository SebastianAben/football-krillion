"use client";

export interface RoadmapNoteProps {
  readonly text: string;
}

export function RoadmapNote({ text }: RoadmapNoteProps) {
  return (
    <div className="flex items-start gap-2 rounded-control border border-line bg-raised px-3 py-2 text-xs text-fg-secondary">
      <span className="notch-chip shrink-0 border border-line-strong bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-fg-muted uppercase">
        Roadmap
      </span>
      <p>{text}</p>
    </div>
  );
}
