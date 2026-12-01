import React from "react";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle({ theme, onToggle, className = "" }) {
  const isDark = theme === "dark";
  return (
    <button
      type="button"
      onClick={onToggle}
      title={isDark ? "Switch to White (Light) theme" : "Switch to Soft Black (#111111) theme"}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={isDark}
      className={`inline-flex items-center justify-center p-1.5 sm:p-2 rounded-lg border transition shrink-0 ${
        isDark
          ? "border-[#2e2e2e] bg-[#1c1c1c] hover:bg-[#2a2a2a] text-white"
          : "border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700"
      } ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-amber-400" />
      ) : (
        <Moon className="w-4 h-4" />
      )}
    </button>
  );
}

