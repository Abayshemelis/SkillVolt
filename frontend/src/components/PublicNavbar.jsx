import React, { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Info,
  LayoutDashboard,
  Mail,
  Menu,
  Shield,
  X,
  Zap,
} from "lucide-react";
import { getTranslations } from "../i18n/translations";
import ThemeToggle from "./ThemeToggle";

const FALLBACK_LANGUAGES = [
  { code: "en", name: "English", native_name: "English", is_active: true },
  { code: "am", name: "Amharic", native_name: "አማርኛ", is_active: true },
  { code: "om", name: "Afaan Oromo", native_name: "Afaan Oromoo", is_active: true },
  { code: "ti", name: "Tigrinya", native_name: "ትግርኛ", is_active: true },
  { code: "so", name: "Somali", native_name: "Soomaali", is_active: true },
  { code: "sid", name: "Sidama", native_name: "Sidaamu Afoo", is_active: true },
];

export default function PublicNavbar({
  activeView = "landing",
  language,
  onLanguageChange,
  languages = [],
  onNavigate,
  onStartLearning,
  user = null,
  theme = "light",
  onToggleTheme,
}) {
  const t = getTranslations(language);
  const isAm = language === "am";
  const isDark = theme === "dark";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeLanguages =
    languages.length > 0 ? languages.filter((l) => l.is_active) : FALLBACK_LANGUAGES;

  const navItemClass = (isActive) =>
    `inline-flex items-center gap-1.5 text-sm font-medium px-2.5 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
      isActive
        ? isDark
          ? "bg-indigo-500/20 text-indigo-200"
          : "bg-indigo-50 text-indigo-700"
        : isDark
          ? "text-zinc-200 hover:text-white hover:bg-white/10"
          : "text-slate-700 hover:text-indigo-600 hover:bg-slate-100"
    }`;

  const handleNav = (view) => {
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header
      className={`border-b backdrop-blur-md sticky top-0 z-30 transition-colors ${
        isDark
          ? "bg-[#111111]/95 border-[#262626] text-white"
          : "bg-white/90 border-slate-200/80 text-slate-900"
      }`}
    >
      <div className="max-w-6xl mx-auto px-3 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleNav("landing")}
          className="flex items-center gap-2 shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded-lg"
        >
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
            <Zap className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="flex items-center">
            <span
              className={`font-bold text-base sm:text-lg tracking-tight ${
                isDark ? "text-white" : "text-slate-900"
              }`}
            >
              SkillVolt
            </span>
            <span
              className={`hidden 2xl:inline-block ml-2 text-xs font-medium px-2 py-0.5 rounded-full border ${
                isDark
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
              }`}
            >
              AI Tech Tutor
            </span>
          </div>
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1"
        >
          <button
            type="button"
            onClick={() => handleNav("landing")}
            className={navItemClass(activeView === "landing")}
          >
            <span>{isAm ? "መነሻ" : "Home"}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNav("about")}
            className={navItemClass(activeView === "about")}
          >
            <span>{isAm ? "ስለ እኛ" : "About Us"}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNav("topics")}
            className={navItemClass(activeView === "topics")}
          >
            <span>{t.topicsQuizzes}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNav("contact")}
            className={navItemClass(activeView === "contact")}
          >
            <span>{isAm ? "ያግኙን" : "Contact Us"}</span>
          </button>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <select
            aria-label="Select explanation language"
            value={language}
            onChange={(e) => onLanguageChange(e.target.value)}
            className={`max-w-[82px] sm:max-w-[140px] lg:max-w-[148px] truncate border rounded-lg px-2 sm:px-2.5 py-1.5 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-600 ${
              isDark
                ? "bg-[#1c1c1c] border-[#2e2e2e] text-white"
                : "bg-slate-100 border-slate-200 text-slate-900"
            }`}
          >
            {activeLanguages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native_name === l.name ? l.name : `${l.native_name} (${l.name})`}
              </option>
            ))}
          </select>

          {onToggleTheme && (
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          )}

          {user && (
            <button
              type="button"
              onClick={() => handleNav("dashboard")}
              title={t.dashboard}
              aria-label={t.dashboard}
              className={`hidden md:inline-flex items-center gap-1.5 text-sm font-medium px-2.5 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                isDark
                  ? "text-zinc-200 hover:text-white hover:bg-white/10"
                  : "text-slate-700 hover:text-indigo-600 hover:bg-slate-100"
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span className="hidden xl:inline">{t.dashboard}</span>
            </button>
          )}

          {user?.role === "admin" && (
            <button
              type="button"
              onClick={() => handleNav("admin")}
              title="Admin"
              aria-label="Admin"
              className={`hidden md:inline-flex items-center gap-1.5 text-sm font-medium px-2.5 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 ${
                isDark
                  ? "text-zinc-200 hover:text-white hover:bg-white/10"
                  : "text-slate-700 hover:text-indigo-600 hover:bg-slate-100"
              }`}
            >
              <Shield className="w-4 h-4" />
              <span className="hidden xl:inline">Admin</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onStartLearning();
            }}
            className="inline-flex items-center gap-1 sm:gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl shadow-xs transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <span className="max-w-[96px] sm:max-w-none truncate">{t.startLearning}</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            className={`lg:hidden p-2 rounded-lg transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
              isDark
                ? "text-zinc-200 hover:bg-white/10"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className={`lg:hidden border-t px-3 py-2.5 space-y-1 ${
            isDark
              ? "border-[#262626] bg-[#111111]"
              : "border-slate-200/80 bg-white"
          }`}
        >
          <button
            type="button"
            onClick={() => handleNav("landing")}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
              isDark ? "text-zinc-200 hover:bg-white/10" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Zap className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{isAm ? "መነሻ" : "Home"}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNav("about")}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
              isDark ? "text-zinc-200 hover:bg-white/10" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Info className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>{isAm ? "ስለ እኛ" : "About Us"}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNav("topics")}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
              isDark ? "text-zinc-200 hover:bg-white/10" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{t.topicsQuizzes}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNav("contact")}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
              isDark ? "text-zinc-200 hover:bg-white/10" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Mail className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>{isAm ? "ያግኙን" : "Contact Us"}</span>
          </button>
          {user && (
            <button
              type="button"
              onClick={() => handleNav("dashboard")}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                isDark ? "text-zinc-200 hover:bg-white/10" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{t.dashboard}</span>
            </button>
          )}
          {user?.role === "admin" && (
            <button
              type="button"
              onClick={() => handleNav("admin")}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                isDark ? "text-zinc-200 hover:bg-white/10" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Shield className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Admin</span>
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
