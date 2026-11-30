import React from "react";
import {
  CheckSquare,
  ClipboardPaste,
  Copy,
  History,
  Redo2,
  Scissors,
  Trash2,
  Undo2,
} from "lucide-react";

export default function TextEditorToolbar({
  canUndo,
  canRedo,
  hasSelection,
  hasText,
  hasPromptHistory,
  editorNotice,
  onUndo,
  onRedo,
  onCut,
  onCopy,
  onPaste,
  onSelectAll,
  onClear,
  onPreviousPrompt,
}) {
  const isMac =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "");
  const modKey = isMac ? "Cmd" : "Ctrl";

  const btnBase =
    "inline-flex items-center justify-center p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:pointer-events-none transition";

  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 px-0.5 sm:px-1">
      <div
        className="flex flex-wrap items-center gap-0.5 max-w-full bg-slate-50 border border-slate-200/80 rounded-xl px-1 sm:px-1.5 py-1"
        role="toolbar"
        aria-label="Text editing toolbar"
      >
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title={`Undo (${modKey}+Z)`}
          aria-label="Undo"
          className={btnBase}
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title={`Redo (${modKey}+Shift+Z)`}
          aria-label="Redo"
          className={btnBase}
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <span className="h-4 w-px bg-slate-200 mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onCut}
          disabled={!hasSelection}
          title={`Cut (${modKey}+X)`}
          aria-label="Cut"
          className={btnBase}
        >
          <Scissors className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onCopy}
          disabled={!hasSelection}
          title={`Copy (${modKey}+C)`}
          aria-label="Copy"
          className={btnBase}
        >
          <Copy className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onPaste}
          title={`Paste (${modKey}+V)`}
          aria-label="Paste"
          className={btnBase}
        >
          <ClipboardPaste className="w-3.5 h-3.5" />
        </button>

        <span className="h-4 w-px bg-slate-200 mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onSelectAll}
          disabled={!hasText}
          title={`Select All (${modKey}+A)`}
          aria-label="Select All"
          className={btnBase}
        >
          <CheckSquare className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onPreviousPrompt}
          disabled={!hasPromptHistory}
          title="Load previous prompt (ArrowUp)"
          aria-label="Previous prompt"
          className={btnBase}
        >
          <History className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onClear}
          disabled={!hasText}
          title="Clear text (recoverable with Undo)"
          aria-label="Clear"
          className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-35 disabled:pointer-events-none transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-slate-400">
        {editorNotice ? (
          <span className="text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/70">
            {editorNotice}
          </span>
        ) : (
          <span className="hidden sm:inline">
            Shift+Enter for new line
          </span>
        )}
      </div>
    </div>
  );
}

