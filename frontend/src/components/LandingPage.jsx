import React, { useState } from "react";
import { getTranslations } from "../i18n/translations";
import ThemeToggle from "./ThemeToggle";
import {
  ArrowRight,
  BookOpen,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Mic,
  Shield,
  Sparkles,
  Volume2,
  X,
  Zap,
} from "lucide-react";

const SAMPLE_QUESTIONS = [
  {
    lang: "en",
    label: "English",
    question: "What is an IP address?",
    hint: "Networking basics with a real-world analogy",
  },
  {
    lang: "am",
    label: "አማርኛ",
    question: "IP address ምንድን ነው?",
    hint: "የኔትወርክ መሰረታዊ ትምህርት በቀላል አማርኛ",
  },
  {
    lang: "en",
    label: "English",
    question: "What is a firewall?",
    hint: "Cybersecurity explained simply",
  },
  {
    lang: "am",
    label: "አማርኛ",
    question: "API ምንድን ነው?",
    hint: "ሶፍትዌሮች እንዴት እንደሚነጋገሩ",
  },
];

export default function LandingPage({
  language,
  onLanguageChange,
  onStartLearning,
  onOpenTopics,
  onOpenDashboard,
  onOpenAdmin,
  languages,
  user,
  theme = "light",
  onToggleTheme,
}) {
  const isAm = language === "am";
  const t = getTranslations(language);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen overflow-x-hidden bg-gradient-to-b from-amber-50/70 via-white to-slate-50">
      {/* Header */}
      <header className="border-b border-slate-200/80 bg-white/85 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Zap className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div>
              <span className="font-bold text-base sm:text-lg tracking-tight text-slate-900">
                SkillVolt
              </span>
              <span className="hidden lg:inline-block ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                AI Tech Tutor
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <select
              aria-label="Select explanation language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="max-w-[82px] sm:max-w-[155px] lg:max-w-none truncate bg-slate-100 border border-slate-200 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {(languages.length > 0
                ? languages.filter((l) => l.is_active)
                : [
                    { code: "en", name: "English", native_name: "English" },
                    { code: "am", name: "Amharic", native_name: "አማርኛ" },
                    { code: "om", name: "Afaan Oromo", native_name: "Afaan Oromoo" },
                    { code: "ti", name: "Tigrinya", native_name: "ትግርኛ" },
                    { code: "so", name: "Somali", native_name: "Soomaali" },
                    { code: "sid", name: "Sidama", native_name: "Sidaamu Afoo" },
                  ]
              ).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native_name === l.name
                    ? l.name
                    : `${l.native_name} (${l.name})`}
                </option>
              ))}
            </select>
            {onToggleTheme && (
              <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            )}

            <button
              type="button"
              onClick={onOpenTopics}
              title={t.topicsQuizzes}
              aria-label={t.topicsQuizzes}
              className="hidden md:inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-emerald-700 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-4 h-4" />
              <span>{t.topicsQuizzes}</span>
            </button>
            {user && (
              <button
                type="button"
                onClick={onOpenDashboard}
                title={t.dashboard}
                aria-label={t.dashboard}
                className="hidden md:inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-emerald-700 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>{t.dashboard}</span>
              </button>
            )}
            {user?.role === "admin" && (
              <button
                type="button"
                onClick={onOpenAdmin}
                title="Admin"
                aria-label="Admin"
                className="hidden md:inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-emerald-700 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition whitespace-nowrap shrink-0"
              >
                <Shield className="w-4 h-4" />
                <span>Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onStartLearning()}
              className="inline-flex items-center gap-1 sm:gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl shadow-xs transition whitespace-nowrap shrink-0"
            >
              <span className="max-w-[96px] sm:max-w-none truncate">{t.startLearning}</span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition shrink-0"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible mobile / half-window nav menu */}
        {mobileMenuOpen && (
          <nav className="md:hidden border-t border-slate-200/80 bg-white px-3 py-2.5 space-y-1">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenTopics();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t.topicsQuizzes}</span>
            </button>
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenDashboard();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
              >
                <LayoutDashboard className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{t.dashboard}</span>
              </button>
            )}
            {user?.role === "admin" && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAdmin();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
              >
                <Shield className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Admin</span>
              </button>
            )}
          </nav>
        )}
      </header>

      {/* Hero */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-14 sm:pb-20">
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-100/80 text-amber-900 text-xs sm:text-sm font-medium mb-5 sm:mb-6 border border-amber-200/80 max-w-full">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{t.badge}</span>
          </div>

          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
            {t.heroTitle}
          </h1>

          <p className="mt-4 sm:mt-5 text-sm sm:text-lg text-slate-600 leading-relaxed">
            {t.heroSubtitle}
          </p>

          <div className="mt-7 sm:mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onStartLearning()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 sm:px-6 py-3 sm:py-3.5 rounded-xl shadow-sm transition text-sm sm:text-base"
            >
              {t.startLearningFree}
              <ArrowRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenTopics}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-800 font-semibold px-5 sm:px-6 py-3 sm:py-3.5 rounded-xl border border-slate-200 shadow-xs transition text-sm sm:text-base"
            >
              <BookOpen className="w-5 h-5 text-emerald-600" />
              {t.browseTopics}
            </button>
          </div>
        </div>

        {/* How you can learn: Text, Voice, Screenshot */}
        <section className="mt-12 sm:mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h2 className="font-semibold text-lg text-slate-900">
              {t.featureTextTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {t.featureTextDesc}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-4">
              <Mic className="w-5 h-5" />
            </div>
            <h2 className="font-semibold text-lg text-slate-900">
              {t.featureVoiceTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {t.featureVoiceDesc}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs sm:col-span-2 lg:col-span-1">
            <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center mb-4">
              <ImageIcon className="w-5 h-5" />
            </div>
            <h2 className="font-semibold text-lg text-slate-900">
              {t.featureImageTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {t.featureImageDesc}
            </p>
          </div>
        </section>

        {/* Sample Questions */}
        <section className="mt-10 sm:mt-14 bg-white rounded-2xl p-4 sm:p-8 border border-slate-200 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-5 sm:mb-6">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                {t.sampleTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                {t.sampleSubtitle}
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full self-start sm:self-auto shrink-0">
              <Volume2 className="w-3.5 h-3.5" />
              {t.textVoiceReady}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {SAMPLE_QUESTIONS.map((item) => (
              <button
                key={item.question}
                type="button"
                onClick={() => onStartLearning(item.question, item.lang)}
                className="text-left p-4 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 transition group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                    {item.label}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition" />
                </div>
                <p className="mt-2 font-semibold text-slate-900">
                  {item.question}
                </p>
                <p className="mt-1 text-xs text-slate-500">{item.hint}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Supported & Planned Languages */}
        <section className="mt-12 text-center">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 mb-4">
            <Globe className="w-4 h-4 text-emerald-600" />
            {t.supportedLanguagesTitle}
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            {(languages.length > 0
              ? languages
              : [
                  { code: "am", name: "Amharic", native_name: "አማርኛ", is_active: true },
                  { code: "en", name: "English", native_name: "English", is_active: true },
                  { code: "om", name: "Afaan Oromo", native_name: "Afaan Oromoo", is_active: true },
                  { code: "ti", name: "Tigrinya", native_name: "ትግርኛ", is_active: true },
                  { code: "so", name: "Somali", native_name: "Soomaali", is_active: true },
                  { code: "sid", name: "Sidama", native_name: "Sidaamu Afoo", is_active: true },
                ]
            ).map((lang) => (
              <span
                key={lang.code}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border ${
                  lang.is_active
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-slate-100 text-slate-500 border-slate-200"
                }`}
              >
                <span>{lang.native_name}</span>
                <span className="opacity-75">
                  ({lang.is_active ? t.langActive : t.langPlanned})
                </span>
              </span>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

