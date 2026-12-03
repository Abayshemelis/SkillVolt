import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Globe,
  Info,
  Layers,
  LayoutDashboard,
  LogIn,
  Mail,
  Menu,
  Shield,
  X,
  Zap,
} from "lucide-react";
import { getTranslations } from "../i18n/translations";
import NotificationBell from "./NotificationBell";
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
  onOpenAdminSection = null,
  user = null,
  theme = "light",
  onToggleTheme,
  fullWidth = false,
}) {
  const t = getTranslations(language);
  const isAm = language === "am";
  const isDark = theme === "dark";
  const isAdmin = user?.role === "admin";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeLanguages =
    languages.length > 0 ? languages.filter((l) => l.is_active) : FALLBACK_LANGUAGES;

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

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

  const navLinks = [
    {
      id: "landing",
      href: "/",
      label: isAm ? "መነሻ" : "Home",
      icon: Zap,
      iconTone: isDark ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-50 text-indigo-600",
    },
    {
      id: "about",
      href: "/about",
      label: isAm ? "ስለ እኛ" : "About Us",
      icon: Info,
      iconTone: isDark ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-50 text-indigo-600",
    },
    {
      id: "features",
      href: "/features",
      label: isAm ? "ባህሪያት" : "Features",
      icon: Layers,
      iconTone: isDark ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-50 text-indigo-600",
    },
    {
      id: "topics",
      href: null,
      label: t.topicsQuizzes,
      icon: BookOpen,
      iconTone: isDark ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-50 text-indigo-600",
    },
    ...(isAdmin
      ? [
          {
            id: "admin-inbox",
            href: null,
            adminSection: "inbox",
            label: isAm ? "የእውቂያ ሳጥን" : "Contact Inbox",
            icon: Mail,
            iconTone: isDark ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-50 text-indigo-600",
          },
        ]
      : [
          {
            id: "contact",
            href: "/contact",
            label: isAm ? "ያግኙን" : "Contact Us",
            icon: Mail,
            iconTone: isDark ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-50 text-indigo-600",
          },
        ]),
  ];

  const workspaceLinks = [
    ...(user
      ? [
          {
            id: "dashboard",
            label: t.dashboard,
            icon: LayoutDashboard,
            iconTone: isDark ? "bg-sky-500/20 text-sky-300" : "bg-sky-50 text-sky-600",
          },
        ]
      : []),
    ...(user?.role === "admin"
      ? [
          {
            id: "admin",
            label: isAm ? "አስተዳዳሪ" : "Admin",
            icon: Shield,
            iconTone: isDark ? "bg-amber-500/20 text-amber-300" : "bg-amber-50 text-amber-600",
          },
        ]
      : []),
  ];

  return (
    <>
      <header
        className={`border-b backdrop-blur-md sticky top-0 z-30 transition-colors ${
          isDark
            ? "bg-[#111111]/95 border-[#262626] text-white"
            : "bg-white/95 border-slate-200/80 text-slate-900"
        }`}
      >
        <div
          className={`${
            fullWidth ? "w-full px-4 sm:px-6 lg:px-8" : "max-w-6xl mx-auto px-3 sm:px-6"
          } min-h-16 py-2 flex items-center justify-between gap-2`}
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNav("landing");
            }}
            className="flex items-center gap-2 shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded-lg"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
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
                    ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
                    : "bg-indigo-50 text-indigo-700 border-indigo-200"
                }`}
              >
                AI Tech Tutor
              </span>
            </div>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1"
          >
            {navLinks.map((item) =>
              item.href ? (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav(item.id);
                  }}
                  className={navItemClass(activeView === item.id)}
                >
                  <span>{item.label}</span>
                </a>
              ) : (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.adminSection && onOpenAdminSection) {
                      setMobileMenuOpen(false);
                      onOpenAdminSection(item.adminSection);
                    } else {
                      handleNav(item.adminSection ? "admin" : item.id);
                    }
                  }}
                  className={navItemClass(activeView === item.id)}
                >
                  <span>{item.label}</span>
                </button>
              )
            )}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <select
              aria-label="Select explanation language"
              value={language}
              onChange={(e) => onLanguageChange?.(e.target.value)}
              className={`hidden md:block max-w-[140px] lg:max-w-[152px] truncate border rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-600 ${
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
              <NotificationBell
                user={user}
                language={language}
                theme={theme}
                onSelectNotification={(item) => {
                  if (user?.role === "admin") {
                    onOpenAdminSection
                      ? onOpenAdminSection(item?.target_section || "analytics")
                      : handleNav("admin");
                    return;
                  }
                  if (item?.target_section === "contact_replies") {
                    handleNav("contact");
                  } else {
                    handleNav("dashboard");
                  }
                }}
              />
            )}

            {user ? (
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
            ) : (
              activeView !== "login" && (
                <button
                  type="button"
                  onClick={() => handleNav("login")}
                  className={`hidden md:inline-flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg border transition whitespace-nowrap shrink-0 ${
                    isDark
                      ? "border-[#2e2e2e] text-zinc-200 hover:text-white hover:bg-white/10"
                      : "border-slate-200 text-[#0F172A] hover:text-[#4F46E5] hover:border-indigo-200 hover:bg-[#EEF2FF]/60"
                  }`}
                >
                  <LogIn className="w-4 h-4 text-[#4F46E5]" />
                  <span>{isAm ? "ግባ" : "Sign in"}</span>
                </button>
              )
            )}

            {user?.role === "admin" && (
              <button
                type="button"
                onClick={() =>
                  onOpenAdminSection ? onOpenAdminSection("analytics") : handleNav("admin")
                }
                title="Admin Console"
                aria-label="Admin Console"
                className={`hidden md:inline-flex items-center gap-1.5 text-sm font-semibold px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap shrink-0 ${
                  isDark
                    ? "bg-indigo-500/20 border-indigo-400/30 text-indigo-200 hover:bg-indigo-500/30"
                    : "bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100"
                }`}
              >
                <Shield className="w-4 h-4" />
                <span className="hidden xl:inline">{isAm ? "አስተዳደር" : "Admin Console"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onStartLearning?.();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold px-3 sm:px-3.5 py-2 rounded-xl shadow-xs transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <span>{t.startLearning}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className={`lg:hidden inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                isDark
                  ? "border-[#2e2e2e] bg-[#1a1a1a] text-zinc-100 hover:bg-[#242424]"
                  : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              <span>{isAm ? "ሜኑ" : "Menu"}</span>
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />

          <nav
            aria-label="Mobile navigation"
            className={`relative w-full max-w-[320px] h-full flex flex-col border-l shadow-2xl overflow-y-auto ${
              isDark
                ? "bg-[#111111] border-[#262626] text-white"
                : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            {/* Drawer Header */}
            <div
              className={`px-4 py-4 border-b flex items-center justify-between gap-2 ${
                isDark ? "border-[#262626]" : "border-slate-100"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <Zap className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-base tracking-tight truncate">SkillVolt</div>
                  <div
                    className={`text-[11px] font-medium truncate ${
                      isDark ? "text-indigo-300" : "text-indigo-700"
                    }`}
                  >
                    AI Tech Tutor
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className={`p-2 rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  isDark
                    ? "border-[#2e2e2e] bg-[#1a1a1a] text-zinc-200 hover:bg-[#242424]"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Signed-in learner badge */}
            {user && (
              <div
                className={`mx-4 mt-4 p-3 rounded-2xl border ${
                  isDark
                    ? "bg-[#191919] border-[#2a2a2a]"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {user.picture_url && (
                      <img
                        src={user.picture_url}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {user.full_name || user.name || user.email}
                      </div>
                      {(user.full_name || user.name) && user.email && (
                        <div
                          className={`text-[11px] truncate ${
                            isDark ? "text-zinc-400" : "text-slate-500"
                          }`}
                        >
                          {user.email}
                        </div>
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${
                      user.role === "admin"
                        ? isDark
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-amber-100 text-amber-800"
                        : isDark
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {user.role || "learner"}
                  </span>
                </div>
              </div>
            )}

            {/* Navigation Items */}
            <div className="p-4 space-y-5 flex-1">
              <div>
                <div
                  className={`px-1 mb-2 text-[11px] font-semibold uppercase tracking-wider ${
                    isDark ? "text-zinc-400" : "text-slate-400"
                  }`}
                >
                  {isAm ? "ገጾች" : "Explore"}
                </div>
                <div className="space-y-1.5">
                  {navLinks.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    const itemClass = `w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border text-sm font-medium transition text-left ${
                      isActive
                        ? isDark
                          ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-100"
                          : "bg-indigo-50 border-indigo-200 text-indigo-800"
                        : isDark
                          ? "bg-[#171717] border-[#262626] text-zinc-200 hover:bg-[#1f1f1f]"
                          : "bg-white border-slate-100 text-slate-700 hover:bg-slate-50"
                    }`;
                    const inner = (
                      <>
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.iconTone}`}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="truncate">{item.label}</span>
                        </div>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 ${
                            isActive
                              ? isDark
                                ? "text-indigo-300"
                                : "text-indigo-600"
                              : isDark
                                ? "text-zinc-500"
                                : "text-slate-400"
                          }`}
                        />
                      </>
                    );
                    return item.href ? (
                      <a
                        key={item.id}
                        href={item.href}
                        onClick={(e) => {
                          e.preventDefault();
                          handleNav(item.id);
                        }}
                        className={itemClass}
                      >
                        {inner}
                      </a>
                    ) : (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={itemClass}
                      >
                        {inner}
                      </button>
                    );
                  })}
                </div>
              </div>

              {workspaceLinks.length > 0 && (
                <div>
                  <div
                    className={`px-1 mb-2 text-[11px] font-semibold uppercase tracking-wider ${
                      isDark ? "text-zinc-400" : "text-slate-400"
                    }`}
                  >
                    {isAm ? "መገለጫ" : "Workspace"}
                  </div>
                  <div className="space-y-1.5">
                    {workspaceLinks.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNav(item.id)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border text-sm font-medium transition text-left ${
                            isActive
                              ? isDark
                                ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-100"
                                : "bg-indigo-50 border-indigo-200 text-indigo-800"
                              : isDark
                                ? "bg-[#171717] border-[#262626] text-zinc-200 hover:bg-[#1f1f1f]"
                                : "bg-white border-slate-100 text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.iconTone}`}
                            >
                              <Icon className="w-4 h-4" />
                            </span>
                            <span className="truncate">{item.label}</span>
                          </div>
                          <ChevronRight className="w-4 h-4 shrink-0 opacity-60" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Language selector inside mobile/tablet drawer */}
              <div
                className={`p-3.5 rounded-2xl border space-y-2 ${
                  isDark
                    ? "bg-[#171717] border-[#262626]"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <label
                  htmlFor="mobile-navbar-lang"
                  className={`flex items-center gap-2 text-xs font-semibold ${
                    isDark ? "text-zinc-300" : "text-slate-700"
                  }`}
                >
                  <Globe className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isAm ? "የማብራሪያ ቋንቋ" : "Explanation Language"}</span>
                </label>
                <select
                  id="mobile-navbar-lang"
                  value={language}
                  onChange={(e) => onLanguageChange?.(e.target.value)}
                  className={`w-full border rounded-xl px-3 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-600 ${
                    isDark
                      ? "bg-[#111111] border-[#2e2e2e] text-white"
                      : "bg-white border-slate-200 text-slate-900"
                  }`}
                >
                  {activeLanguages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.native_name === l.name ? l.name : `${l.native_name} (${l.name})`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Bottom CTA Footer */}
            <div
              className={`p-4 border-t space-y-2.5 ${
                isDark
                  ? "border-[#262626] bg-[#141414]"
                  : "border-slate-100 bg-slate-50/70"
              }`}
            >
              {!user && activeView !== "login" && (
                <button
                  type="button"
                  onClick={() => handleNav("login")}
                  className={`w-full inline-flex items-center justify-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-2xl border transition ${
                    isDark
                      ? "border-[#2e2e2e] bg-[#1c1c1c] text-white hover:bg-[#242424]"
                      : "border-slate-200 bg-white text-[#0F172A] hover:bg-slate-100"
                  }`}
                >
                  <LogIn className="w-4 h-4 text-[#4F46E5]" />
                  <span>{isAm ? "በGoogle ይግቡ" : "Continue with Google"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onStartLearning?.();
                }}
                className="w-full inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-3 rounded-2xl shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <span>{t.startLearning}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
