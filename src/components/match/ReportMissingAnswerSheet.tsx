"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MATCH_CONFIG } from "@/contracts/game";
import type { TriviaPromptPublic } from "@/contracts/trivia";
import { Sheet } from "@/components/ui/Sheet";

export interface ReportMissingAnswerSheetProps {
  readonly open: boolean;
  readonly prompts: readonly TriviaPromptPublic[];
  readonly initialPromptIndex: number | null;
  readonly onSubmit: (input: {
    promptId: string;
    answer: string;
    note: string;
  }) => Promise<void>;
  readonly onClose: () => void;
}

export function ReportMissingAnswerSheet({
  open,
  prompts,
  initialPromptIndex,
  onSubmit,
  onClose,
}: ReportMissingAnswerSheetProps) {
  const defaultIdx =
    initialPromptIndex !== null &&
    initialPromptIndex >= 0 &&
    initialPromptIndex < prompts.length
      ? initialPromptIndex
      : 0;

  const [selectedPromptId, setSelectedPromptId] = useState<string>(
    prompts[defaultIdx]?.id ?? ""
  );
  const [answer, setAnswer] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const target = prompts[defaultIdx]?.id ?? prompts[0]?.id ?? "";
    const reset = window.setTimeout(() => {
      setSelectedPromptId(target);
      setAnswer("");
      setNote("");
      setSubmitting(false);
      setFailed(false);
    }, 0);
    return () => window.clearTimeout(reset);
  }, [open, defaultIdx, prompts]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedPromptId || answer.trim().length === 0 || submitting) {
      return;
    }
    setSubmitting(true);
    setFailed(false);
    try {
      await onSubmit({
        promptId: selectedPromptId,
        answer: answer.trim(),
        note: note.trim(),
      });
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} title="Report missing answer" onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <div className="space-y-1">
          <label
            htmlFor="fk-report-prompt"
            className="text-xs font-semibold text-fg-secondary"
          >
            Prompt
          </label>
          <select
            id="fk-report-prompt"
            value={selectedPromptId}
            onChange={(e) => setSelectedPromptId(e.target.value)}
            className="h-11 w-full rounded-control border border-line-strong bg-raised px-3 text-base text-fg focus-visible:outline-2 focus-visible:outline-focus"
          >
            {prompts.map((prompt, idx) => (
              <option key={prompt.id} value={prompt.id}>
                Prompt {idx + 1} · {prompt.promptText.slice(0, 40)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="fk-report-answer"
            className="text-xs font-semibold text-fg-secondary"
          >
            Answer you think should count
          </label>
          <input
            id="fk-report-answer"
            type="text"
            required
            maxLength={MATCH_CONFIG.maxAnswerLength}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Type a name…"
            className="h-11 w-full rounded-control border border-line-strong bg-raised px-3 text-base font-semibold text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-focus"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="fk-report-note"
            className="text-xs font-semibold text-fg-secondary"
          >
            Note (optional)
          </label>
          <textarea
            id="fk-report-note"
            rows={3}
            maxLength={MATCH_CONFIG.maxReportNoteLength}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-control border border-line-strong bg-raised p-3 text-base text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-focus"
          />
        </div>

        <p className="text-xs text-fg-muted">
          We read reports to fill gaps in the answer lists. Your score stays the same.
        </p>

        {failed ? (
          <p role="alert" className="text-xs font-semibold text-danger">
            Couldn&apos;t send the report. Try again.
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="submit"
            disabled={answer.trim().length === 0 || submitting}
            className="btn btn-primary h-12"
          >
            <span className="btn-face px-4 text-base">Send report</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary h-12"
          >
            <span className="btn-face px-4 text-base">Cancel</span>
          </button>
        </div>
      </form>
    </Sheet>
  );
}
