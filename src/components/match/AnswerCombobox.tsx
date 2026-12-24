"use client";

import { Check, Lock, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
  type ReactNode,
} from "react";
import { MATCH_CONFIG } from "@/contracts/game";
import { KrillIcon } from "@/components/shell/KrillIcon";
import type {
  AutocompleteSuggestion,
  TextHighlightRange,
} from "@/engine/match/normalize";
import { LockInButton } from "./LockInButton";
import { MATCH_UI_TIMING } from "./timing";
import type { AnswerSubstate } from "./useMatchFlow";
import type { SuggestionPlacement } from "./useKeyboardSafeLayout";

export interface AnswerComboboxProps {
  readonly substate: AnswerSubstate;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly suggestions: readonly AutocompleteSuggestion[];
  readonly placement: SuggestionPlacement;
  readonly maxVisibleRows: number;
  readonly onSubmitSuggestion: (suggestion: AutocompleteSuggestion) => void;
  readonly onSubmitRaw: (text: string) => void;
  readonly inputRef: Ref<HTMLInputElement>;
  readonly describedById?: string;
  readonly checkingSlow?: boolean;
  readonly submitError?: string | null;
  readonly submitFailedFinal?: boolean;
  readonly onRetrySubmit?: () => void;
  readonly promptKey?: string | number;
  readonly renderLayout?: (controls: ReactNode, suggestions: ReactNode) => ReactNode;
}

const LISTBOX_ID = "fk-suggestions";

function readPerfNow(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function renderHighlightedText(
  text: string,
  ranges: readonly TextHighlightRange[] | undefined,
  allowHighlight: boolean
) {
  if (!allowHighlight || !ranges || ranges.length === 0) {
    return text;
  }

  const sorted = [...ranges]
    .filter((r) => r.start >= 0 && r.end > r.start && r.end <= text.length)
    .sort((a, b) => a.start - b.start);

  if (sorted.length === 0) {
    return text;
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  for (let i = 0; i < sorted.length; i += 1) {
    const range = sorted[i]!;
    if (range.start > cursor) {
      nodes.push(
        <span key={`t-${i}-${cursor}`}>{text.slice(cursor, range.start)}</span>
      );
    }
    const start = Math.max(cursor, range.start);
    if (range.end > start) {
      nodes.push(
        <strong key={`h-${i}-${start}`} className="font-bold text-fg">
          {text.slice(start, range.end)}
        </strong>
      );
      cursor = range.end;
    }
  }

  if (cursor < text.length) {
    nodes.push(<span key={`t-end-${cursor}`}>{text.slice(cursor)}</span>);
  }

  return nodes;
}

export function AnswerCombobox({
  substate,
  value,
  onChange,
  suggestions,
  placement,
  maxVisibleRows,
  onSubmitSuggestion,
  onSubmitRaw,
  inputRef,
  describedById,
  checkingSlow = false,
  submitError = null,
  submitFailedFinal = false,
  onRetrySubmit,
  promptKey,
  renderLayout,
}: AnswerComboboxProps) {
  const [dismissedForValue, setDismissedForValue] = useState<string | null>(
    null
  );
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [listAnnouncement, setListAnnouncement] = useState("");
  const [hasOpenedForPrompt, setHasOpenedForPrompt] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const lastListChangedAtRef = useRef<number>(0);
  const pointerDownRef = useRef<{
    readonly index: number;
    readonly clientY: number;
    readonly scrollTop: number;
    readonly startedAtPerfMs: number;
  } | null>(null);

  const isLocked = substate === "locked";
  const isReady = substate === "ready";
  const isSubmitting = substate === "submitting";
  const isInteractive = isReady;
  const trimmed = value.trim();

  const showEmptyNotice =
    isReady && trimmed.length >= 3 && suggestions.length === 0;
  const isOpen =
    isReady &&
    trimmed.length >= 1 &&
    dismissedForValue !== value &&
    (suggestions.length > 0 || showEmptyNotice);

  const effectiveActiveIndex =
    isOpen && activeIndex !== null && activeIndex < suggestions.length
      ? activeIndex
      : null;

  const activeOptionId =
    effectiveActiveIndex !== null
      ? `fk-suggestion-opt-${effectiveActiveIndex}`
      : undefined;

  useEffect(() => {
    if (!activeOptionId || !listRef.current) return;
    const list = listRef.current;
    const option = list.querySelector(`#${activeOptionId}`);
    if (!option) return;
    const { top, bottom } = option.getBoundingClientRect();
    const listBounds = list.getBoundingClientRect();
    if (top < listBounds.top) list.scrollTop += top - listBounds.top;
    else if (bottom > listBounds.bottom) list.scrollTop += bottom - listBounds.bottom;
  }, [activeOptionId]);

  const suggestionsSignature = useMemo(
    () => suggestions.map((s) => s.entity.id).join("|"),
    [suggestions]
  );

  // Track prompt resets and list shifts
  useEffect(() => {
    const reset = window.setTimeout(() => {
      setHasOpenedForPrompt(false);
      setDismissedForValue(null);
      setActiveIndex(null);
    }, 0);
    return () => window.clearTimeout(reset);
  }, [promptKey]);

  useEffect(() => {
    lastListChangedAtRef.current = readPerfNow();
  }, [suggestionsSignature]);

  useEffect(() => {
    if (isOpen && !hasOpenedForPrompt) {
      const mark = window.setTimeout(() => setHasOpenedForPrompt(true), 160);
      return () => window.clearTimeout(mark);
    }
  }, [isOpen, hasOpenedForPrompt]);

  // Debounced (400ms) suggestion count announcement
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (suggestions.length === 0) {
        setListAnnouncement("No suggestions");
      } else if (suggestions.length === 1) {
        setListAnnouncement("1 suggestion");
      } else {
        setListAnnouncement(`${suggestions.length} suggestions`);
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [isOpen, suggestions.length]);

  const handleBeforeInput = (event: FormEvent<HTMLInputElement>) => {
    if (!isInteractive) {
      event.preventDefault();
    }
  };

  const handleInputChange = (nextVal: string) => {
    if (!isInteractive) {
      if (isLocked) {
        onChange("");
      }
      return;
    }
    setDismissedForValue(null);
    setActiveIndex(null);
    onChange(nextVal);
  };

  const handleCompositionEnd = () => {
    if (isLocked) {
      onChange("");
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // While an input method (Japanese, Chinese, Korean) is composing, its keys are not ours. 229 is Safari's.
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }

    if (!isInteractive) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
      }
      return;
    }

    if (event.key === "Escape") {
      if (isOpen) {
        event.preventDefault();
        setDismissedForValue(value);
        setActiveIndex(null);
      }
      return;
    }

    if (event.key === "Tab") {
      if (isOpen) {
        setDismissedForValue(value);
        setActiveIndex(null);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      if (suggestions.length === 0) {
        return;
      }
      event.preventDefault();
      if (!isOpen) {
        setDismissedForValue(null);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((previous) => previous === null || previous <= 0 ? null : previous - 1);
      return;
    }

    if (event.key === "ArrowUp") {
      if (suggestions.length === 0) {
        return;
      }
      event.preventDefault();
      if (!isOpen) {
        setDismissedForValue(null);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((previous) =>
        previous === null ? 0 : Math.min(suggestions.length - 1, previous + 1)
      );
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      if (
        isOpen &&
        effectiveActiveIndex !== null &&
        suggestions[effectiveActiveIndex]
      ) {
        const chosen = suggestions[effectiveActiveIndex]!;
        setDismissedForValue(chosen.entity.canonicalName);
        setActiveIndex(null);
        onSubmitSuggestion(chosen);
        return;
      }
      if (trimmed.length > 0) {
        setDismissedForValue(value);
        setActiveIndex(null);
        onSubmitRaw(value);
      }
    }
  };

  const handleRowPointerDown = useCallback(
    (index: number, event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") {
        event.preventDefault();
      }
      setActiveIndex(index);
      pointerDownRef.current = {
        index,
        clientY: event.clientY,
        scrollTop: listRef.current?.scrollTop ?? 0,
        startedAtPerfMs: readPerfNow(),
      };
    },
    []
  );

  const handleRowPointerUp = useCallback(
    (
      index: number,
      suggestion: AutocompleteSuggestion,
      event: ReactPointerEvent<HTMLDivElement>
    ) => {
      const down = pointerDownRef.current;
      pointerDownRef.current = null;
      // A touch that turns out not to be a tap must not leave a row chosen for Enter.
      if (event.pointerType === "touch") {
        setActiveIndex(null);
      }
      if (!down || down.index !== index) {
        return;
      }

      const travel = Math.abs(event.clientY - down.clientY);
      const currentScroll = listRef.current?.scrollTop ?? 0;
      const scrolled = Math.abs(currentScroll - down.scrollTop) > 2;
      if (travel >= 8 || scrolled) {
        return;
      }

      // List-shift guard: ignore if the result set re-rendered AFTER pointerdown within 150ms
      const now = readPerfNow();
      if (
        lastListChangedAtRef.current > down.startedAtPerfMs &&
        now - lastListChangedAtRef.current < MATCH_UI_TIMING.listShiftGuardMs
      ) {
        return;
      }

      setDismissedForValue(suggestion.entity.canonicalName);
      setActiveIndex(null);
      onSubmitSuggestion(suggestion);
    },
    [onSubmitSuggestion]
  );

  const handleRowPointerCancel = useCallback(() => {
    pointerDownRef.current = null;
    setActiveIndex(null);
  }, []);

  const lockButtonState: "disabled" | "ready" | "locked" =
    isSubmitting || (isLocked && trimmed.length > 0) || substate === "correct" || substate === "wrong"
      ? "locked"
      : isReady && trimmed.length > 0
        ? "ready"
        : "disabled";

  // Edge styling by substate
  let inputBorderClass = "border border-line-strong";
  if (isLocked) {
    inputBorderClass = "border border-line";
  } else if (substate === "correct") {
    inputBorderClass = "border-2 border-emerald";
  } else if (substate === "wrong" || substate === "timeout") {
    inputBorderClass = "border-2 border-danger";
  }

  const suggestionList = isOpen ? (
    <div
      ref={listRef}
      id={LISTBOX_ID}
      role="listbox"
      aria-label="Suggestions"
      data-testid="suggestion-list"
      data-placement={placement}
      className={`suggestion-list notch-panel absolute inset-x-0 bottom-[calc(100%+6px)] flex flex-col-reverse origin-bottom overflow-y-auto overscroll-contain border border-line-strong bg-scrim p-1 ${
        !hasOpenedForPrompt ? "suggestion-list--enter" : ""
      }`}
      style={{ maxHeight: `${Math.max(1, maxVisibleRows) * 44 + 8}px` }}
    >
      {suggestions.length === 0 ? (
        <div className="px-3 py-2.5 text-sm text-fg-secondary">
          No match in the list. You can still lock in what you typed.
        </div>
      ) : (
        <div className="flex shrink-0 flex-col-reverse">
          {suggestions.map((suggestion, index) => {
            const isActive = effectiveActiveIndex === index;
            const isAliasMatch = suggestion.matchKind.endsWith("_alias");
            const isFuzzy = suggestion.matchKind.startsWith("fuzzy_");
            const optionId = `fk-suggestion-opt-${index}`;

            return (
              <div
                key={suggestion.entity.id}
                id={optionId}
                role="option"
                aria-selected={isActive}
                aria-label={suggestion.entity.canonicalName}
                title={suggestion.entity.canonicalName}
                onPointerDown={(e) => handleRowPointerDown(index, e)}
                onPointerUp={(e) => handleRowPointerUp(index, suggestion, e)}
                onPointerCancel={handleRowPointerCancel}
                // Not onMouseEnter: that also fires when the list opens under a mouse at rest.
                onMouseMove={(e) => {
                  if (e.movementX !== 0 || e.movementY !== 0) setActiveIndex(index);
                }}
                className={`row flex h-11 cursor-pointer flex-col justify-center rounded-[4px] px-3 select-none ${
                  isActive
                    ? "border-l-2 border-l-gold bg-overlay pl-2.5"
                    : ""
                }`}
              >
                <div className="truncate text-base leading-tight font-medium text-fg">
                  {renderHighlightedText(
                    suggestion.entity.canonicalName,
                    suggestion.highlightRanges,
                    !isAliasMatch && !isFuzzy
                  )}
                </div>
                {(suggestion.matchedAlias || suggestion.entity.subtitle) ? (
                  <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-fg-secondary">
                    {suggestion.matchedAlias ? (
                      <span className="notch-chip inline-flex shrink-0 items-center border border-line-strong bg-overlay px-1.5 py-0 text-[11px] font-semibold text-fg">
                        via{" "}
                        <span className="ml-0.5">
                          {renderHighlightedText(
                            suggestion.matchedAlias,
                            suggestion.aliasHighlightRanges,
                            !isFuzzy
                          )}
                        </span>
                      </span>
                    ) : null}
                    {suggestion.entity.subtitle ? (
                      <span className="truncate">
                        {suggestion.entity.subtitle}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  ) : null;

  const controls = (
    <div>
      {/* Screen-reader debounced suggestion count */}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {listAnnouncement}
      </span>

      {/* Input + Lock In Row */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          {isLocked ? (
            <Lock
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
          ) : null}

          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Answer"
            aria-autocomplete="list"
            aria-expanded={isOpen}
            aria-controls={LISTBOX_ID}
            aria-activedescendant={activeOptionId}
            aria-disabled={!isInteractive ? "true" : undefined}
            aria-describedby={describedById}
            inputMode="text"
            enterKeyHint="go"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="words"
            spellCheck={false}
            value={value}
            maxLength={MATCH_CONFIG.maxAnswerLength}
            placeholder={isLocked ? "Get ready…" : "Type a name…"}
            readOnly={!isInteractive}
            onBeforeInput={handleBeforeInput}
            onChange={(e) => handleInputChange(e.target.value)}
            onCompositionEnd={handleCompositionEnd}
            onKeyDown={handleKeyDown}
            data-testid="answer-input"
            className={`h-[52px] w-full rounded-control bg-raised text-base font-semibold text-fg transition-[border-color] duration-[160ms] ease-in-out placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus lg:h-12 ${inputBorderClass} ${
              isLocked
                ? "caret-transparent pl-9 pr-3"
                : "pl-3 pr-9"
            }`}
          />

          {/* Trailing status icon inside field */}
          {isSubmitting ? (
            <span
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
              aria-hidden="true"
            >
              <KrillIcon className="h-3.5 w-3.5 animate-spin" />
            </span>
          ) : null}
          {substate === "correct" ? (
            <Check
              className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-emerald"
              aria-hidden="true"
            />
          ) : null}
          {substate === "wrong" || substate === "timeout" ? (
            <X
              className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-danger"
              aria-hidden="true"
            />
          ) : null}
        </div>

        <LockInButton
          state={lockButtonState}
          onPress={() => {
            if (trimmed.length > 0) {
              setDismissedForValue(value);
              setActiveIndex(null);
              onSubmitRaw(value);
            }
          }}
        />
      </div>

      {/* Slow verdict / Retry helper lines */}
      {isSubmitting && !submitError && checkingSlow ? (
        <p className="mt-1.5 text-xs font-medium text-fg-secondary">
          Checking…
        </p>
      ) : null}

      {isSubmitting && submitError && !submitFailedFinal ? (
        <p className="mt-1.5 text-xs font-medium text-clock-warning">
          {submitError}
        </p>
      ) : null}

      {isSubmitting && submitFailedFinal ? (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-control border border-danger bg-raised px-3 py-2">
          <span className="text-xs font-semibold text-danger">
            Couldn&apos;t reach the referee.
          </span>
          <button
            type="button"
            onClick={onRetrySubmit}
            className="tactile-press notch-chip h-11 border border-danger bg-surface px-4 text-xs font-semibold text-fg"
          >
            Retry
          </button>
        </div>
      ) : null}
    </div>
  );
  return renderLayout ? renderLayout(controls, suggestionList) : (
    <div className={placement === "above-input" ? "relative" : "static"}>
      {controls}
      {suggestionList}
    </div>
  );
}
