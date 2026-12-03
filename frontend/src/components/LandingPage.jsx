import React from "react";
import { getTranslations } from "../i18n/translations";
import Footer from "./Footer";
import PublicNavbar from "./PublicNavbar";
import {
  ArrowRight,
  BookOpen,
  Globe,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Volume2,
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
  onNavigate,
  onOpenTopics,
  onOpenDashboard,
  onOpenAdmin,
  onOpenAdminSection = null,
  onOpenFeedback = null,
  languages,
  contactInfo = null,
  user,
  theme = "light",
  onToggleTheme,
}) {
  const t = getTranslations(language);

  const navigateView = (nextView, sectionId = null) => {
    if (onNavigate) {
      onNavigate(nextView, sectionId);
      return;
    }
    if (nextView === "topics") onOpenTopics?.();
    else if (nextView === "dashboard") onOpenDashboard?.();
    else if (nextView === "admin") onOpenAdmin?.();
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-gradient-to-b from-amber-50/70 via-white to-slate-50">
      <PublicNavbar
        activeView="landing"
        language={language}
        onLanguageChange={onLanguageChange}
        languages={languages}
        onNavigate={navigateView}
        onStartLearning={onStartLearning}
        onOpenAdminSection={onOpenAdminSection}
        user={user}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      {/* Hero */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-14 sm:pb-20">
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-full bg-amber-100/80 text-amber-900 text-xs sm:text-sm font-medium mb-5 sm:mb-6 border border-amber-200/80 max-w-full">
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
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-5 sm:px-6 py-3 sm:py-3.5 rounded-xl shadow-sm transition text-sm sm:text-base"
            >
              {t.startLearningFree}
              <ArrowRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenTopics}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-800 font-semibold px-5 sm:px-6 py-3 sm:py-3.5 rounded-xl border border-slate-200 shadow-xs transition text-sm sm:text-base"
            >
              <BookOpen className="w-5 h-5 text-indigo-600" />
              {t.browseTopics}
            </button>
          </div>
        </div>

        {/* How you can learn: Text, Voice, Screenshot */}
        <section
          id="features"
          className="mt-12 sm:mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 scroll-mt-24"
        >
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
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
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-full self-start sm:self-auto shrink-0">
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
                className="text-left p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 transition group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                    {item.label}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition" />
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
        <section id="languages" className="mt-12 text-center scroll-mt-24">
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 mb-4">
            <Globe className="w-4 h-4 text-indigo-600" />
            {t.supportedLanguagesTitle}
          </h2>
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

      <Footer
        language={language}
        onNavigate={navigateView}
        onStartLearning={onStartLearning}
        onOpenFeedback={onOpenFeedback}
        onOpenAdminSection={onOpenAdminSection}
        user={user}
        contactInfo={contactInfo}
      />
    </div>
  );
}

