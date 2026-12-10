"use client";

import { useEffect, useRef } from "react";
import { Sheet } from "@/components/ui/Sheet";

export interface ShareSheetProps {
  readonly open: boolean;
  readonly text: string;
  readonly onClose: () => void;
  readonly onCopied: () => void;
}

export function ShareSheet({ open, text, onClose, onCopied }: ShareSheetProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const timer = window.setTimeout(() => {
      textareaRef.current?.select();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      onCopied();
      onClose();
    } catch {
      textareaRef.current?.select();
    }
  };

  return (
    <Sheet open={open} title="Share result" onClose={onClose}>
      <div className="space-y-3">
        <textarea
          ref={textareaRef}
          readOnly
          rows={5}
          value={text}
          aria-label="Share result text"
          className="w-full rounded-control border border-line-strong bg-raised p-3 font-mono text-sm text-fg focus-visible:outline-2 focus-visible:outline-focus"
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="btn btn-primary h-12"
          >
            <span className="btn-face px-4 text-base">Copy</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary h-12"
          >
            <span className="btn-face px-4 text-base">Close</span>
          </button>
        </div>
      </div>
    </Sheet>
  );
}
