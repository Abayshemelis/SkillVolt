import { useCallback, useEffect, useRef, useState } from "react";

const DRAFT_STORAGE_KEY = "skillvolt_draft_input";
const PROMPT_HISTORY_KEY = "skillvolt_prompt_history";
const MAX_HISTORY = 100;
const MAX_SENT_PROMPTS = 30;

function loadPromptHistory() {
  try {
    const raw = localStorage.getItem(PROMPT_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string" && x.trim()) : [];
  } catch {
    return [];
  }
}

export function useTextEditor(textareaRef) {
  const initialDraft = (() => {
    try {
      return sessionStorage.getItem(DRAFT_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  })();

  const [history, setHistory] = useState([
    { text: initialDraft, start: initialDraft.length, end: initialDraft.length },
  ]);
  const [index, setIndex] = useState(0);
  const [hasSelection, setHasSelection] = useState(false);
  const [editorNotice, setEditorNotice] = useState("");
  const [sentPrompts, setSentPrompts] = useState(loadPromptHistory);
  const promptCursorRef = useRef(-1);
  const draftBeforeBrowseRef = useRef("");

  const historyRef = useRef(history);
  const indexRef = useRef(index);
  historyRef.current = history;
  indexRef.current = index;

  const value = history[index]?.text ?? "";
  const canUndo = index > 0;
  const canRedo = index < history.length - 1;

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, value);
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, [value]);

  // Auto-resize multiline textarea up to 160px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value, textareaRef]);

  const showNotice = useCallback((msg) => {
    setEditorNotice(msg);
  }, []);

  useEffect(() => {
    if (!editorNotice) return undefined;
    const timer = setTimeout(() => setEditorNotice(""), 2400);
    return () => clearTimeout(timer);
  }, [editorNotice]);

  const restoreSelection = useCallback(
    (start, end) => {
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        const safeStart = Math.max(0, Math.min(start, el.value.length));
        const safeEnd = Math.max(safeStart, Math.min(end, el.value.length));
        el.setSelectionRange(safeStart, safeEnd);
        setHasSelection(safeEnd > safeStart);
      });
    },
    [textareaRef]
  );

  const pushSnapshot = useCallback((text, start, end) => {
    const curHistory = historyRef.current;
    const curIndex = indexRef.current;
    const current = curHistory[curIndex];
    if (current && current.text === text) {
      return;
    }
    const nextBranch = curHistory.slice(0, curIndex + 1);
    nextBranch.push({ text, start, end });
    if (nextBranch.length > MAX_HISTORY) {
      nextBranch.shift();
    }
    historyRef.current = nextBranch;
    indexRef.current = nextBranch.length - 1;
    setHistory(nextBranch);
    setIndex(nextBranch.length - 1);
  }, []);

  const setText = useCallback(
    (nextText, cursorPos = null) => {
      const pos = cursorPos ?? nextText.length;
      pushSnapshot(nextText, pos, pos);
    },
    [pushSnapshot]
  );

  const handleChange = useCallback(
    (e) => {
      const el = e.target;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      pushSnapshot(el.value, start, end);
      setHasSelection(end > start);
    },
    [pushSnapshot]
  );

  const syncSelection = useCallback(() => {
    const el = textareaRef.current;
    if (!el) {
      setHasSelection(false);
      return;
    }
    setHasSelection((el.selectionEnd ?? 0) > (el.selectionStart ?? 0));
  }, [textareaRef]);

  const undo = useCallback(() => {
    const curIndex = indexRef.current;
    if (curIndex <= 0) return;
    const nextIndex = curIndex - 1;
    const entry = historyRef.current[nextIndex];
    indexRef.current = nextIndex;
    setIndex(nextIndex);
    restoreSelection(entry.start, entry.end);
  }, [restoreSelection]);

  const redo = useCallback(() => {
    const curIndex = indexRef.current;
    const curHistory = historyRef.current;
    if (curIndex >= curHistory.length - 1) return;
    const nextIndex = curIndex + 1;
    const entry = curHistory[nextIndex];
    indexRef.current = nextIndex;
    setIndex(nextIndex);
    restoreSelection(entry.start, entry.end);
  }, [restoreSelection]);

  const copy = useCallback(async () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end <= start) return;
    const selected = value.slice(start, end);
    try {
      await navigator.clipboard.writeText(selected);
      showNotice("Copied");
      restoreSelection(start, end);
    } catch {
      showNotice("Clipboard blocked — press Ctrl+C / Cmd+C");
    }
  }, [restoreSelection, showNotice, textareaRef, value]);

  const cut = useCallback(async () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end <= start) return;
    const selected = value.slice(start, end);
    try {
      await navigator.clipboard.writeText(selected);
    } catch {
      showNotice("Clipboard blocked — press Ctrl+X / Cmd+X");
      return;
    }
    const nextText = value.slice(0, start) + value.slice(end);
    pushSnapshot(nextText, start, start);
    restoreSelection(start, start);
    showNotice("Cut");
  }, [pushSnapshot, restoreSelection, showNotice, textareaRef, value]);

  const paste = useCallback(async () => {
    const el = textareaRef.current;
    const start = el ? (el.selectionStart ?? value.length) : value.length;
    const end = el ? (el.selectionEnd ?? value.length) : value.length;
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText) return;
      const nextText = value.slice(0, start) + clipText + value.slice(end);
      const nextCursor = start + clipText.length;
      pushSnapshot(nextText, nextCursor, nextCursor);
      restoreSelection(nextCursor, nextCursor);
    } catch {
      showNotice("Clipboard permission denied — press Ctrl+V / Cmd+V");
    }
  }, [pushSnapshot, restoreSelection, showNotice, textareaRef, value]);

  const selectAll = useCallback(() => {
    if (!value) return;
    restoreSelection(0, value.length);
  }, [restoreSelection, value]);

  const clear = useCallback(() => {
    if (!value) return;
    pushSnapshot("", 0, 0);
    restoreSelection(0, 0);
    showNotice("Cleared (Undo to restore)");
  }, [pushSnapshot, restoreSelection, showNotice, value]);

  const resetAfterSend = useCallback((sentText = "") => {
    const cleanSent = sentText.trim();
    if (cleanSent) {
      setSentPrompts((prev) => {
        const next = [...prev.filter((p) => p !== cleanSent), cleanSent].slice(-MAX_SENT_PROMPTS);
        try {
          localStorage.setItem(PROMPT_HISTORY_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
    promptCursorRef.current = -1;
    draftBeforeBrowseRef.current = "";
    const empty = [{ text: "", start: 0, end: 0 }];
    historyRef.current = empty;
    indexRef.current = 0;
    setHistory(empty);
    setIndex(0);
    setHasSelection(false);
    try {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const cyclePreviousPrompt = useCallback(() => {
    if (!sentPrompts.length) return;
    if (promptCursorRef.current === -1) {
      draftBeforeBrowseRef.current = value;
      promptCursorRef.current = sentPrompts.length - 1;
    } else if (promptCursorRef.current > 0) {
      promptCursorRef.current -= 1;
    } else {
      promptCursorRef.current = sentPrompts.length - 1;
    }
    const recalled = sentPrompts[promptCursorRef.current];
    pushSnapshot(recalled, recalled.length, recalled.length);
    restoreSelection(recalled.length, recalled.length);
  }, [pushSnapshot, restoreSelection, sentPrompts, value]);

  const handleKeyDown = useCallback(
    (e, onSubmit) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if ((mod && key === "z" && e.shiftKey) || (e.ctrlKey && !e.metaKey && key === "y")) {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === "ArrowUp" && !mod && !e.shiftKey && sentPrompts.length > 0) {
        const el = textareaRef.current;
        const pos = el?.selectionStart ?? 0;
        if (!value || !value.slice(0, pos).includes("\n")) {
          e.preventDefault();
          cyclePreviousPrompt();
          return;
        }
      }
      if (e.key === "ArrowDown" && !mod && !e.shiftKey && promptCursorRef.current !== -1) {
        const el = textareaRef.current;
        const pos = el?.selectionEnd ?? value.length;
        if (!value.slice(pos).includes("\n")) {
          e.preventDefault();
          if (promptCursorRef.current < sentPrompts.length - 1) {
            promptCursorRef.current += 1;
            const nextPrompt = sentPrompts[promptCursorRef.current];
            pushSnapshot(nextPrompt, nextPrompt.length, nextPrompt.length);
            restoreSelection(nextPrompt.length, nextPrompt.length);
          } else {
            promptCursorRef.current = -1;
            const draft = draftBeforeBrowseRef.current;
            pushSnapshot(draft, draft.length, draft.length);
            restoreSelection(draft.length, draft.length);
          }
          return;
        }
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (onSubmit) onSubmit();
      }
    },
    [cyclePreviousPrompt, pushSnapshot, redo, restoreSelection, sentPrompts, textareaRef, undo, value]
  );

  return {
    value,
    setText,
    handleChange,
    handleKeyDown,
    syncSelection,
    undo,
    redo,
    cut,
    copy,
    paste,
    selectAll,
    clear,
    resetAfterSend,
    cyclePreviousPrompt,
    hasPromptHistory: sentPrompts.length > 0,
    canUndo,
    canRedo,
    hasSelection,
    editorNotice,
  };
}

