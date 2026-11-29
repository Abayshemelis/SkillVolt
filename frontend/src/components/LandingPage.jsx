import React from "react";
import {
  ArrowRight,
  BookOpen,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  MessageSquare,
  Mic,
  Shield,
  Sparkles,
  Volume2,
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
}) {
  const isAm = language === "am";

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50/70 via-white to-slate-50">
      {/* Header */}
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900">
                SkillVolt
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                AI Tech Tutor
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <select
              aria-label="Select explanation language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
            <button
              type="button"
              onClick={onOpenTopics}
              className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-emerald-700 px-3 py-1.5"
            >
              <BookOpen className="w-4 h-4" />
              {isAm ? "ርዕሶች እና ፈተናዎች" : "Topics & Quizzes"}
            </button>
            {user && (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-emerald-700 px-3 py-1.5"
              >
                <LayoutDashboard className="w-4 h-4" />
                {isAm ? "ዳሽቦርድ" : "Dashboard"}
              </button>
            )}
            {user?.role === "admin" && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="hidden md:inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-emerald-700 px-3 py-1.5"
              >
                <Shield className="w-4 h-4" />
                Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => onStartLearning()}
              className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-xl shadow-xs transition"
            >
              {isAm ? "መማር ጀምር" : "Start Learning"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-20">
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-100/80 text-amber-900 text-xs sm:text-sm font-medium mb-6 border border-amber-200/80">
            <Sparkles className="w-4 h-4 text-amber-600" />
            {isAm
              ? "ቴክኖሎጂ በራስዎ ቋንቋ ይናገር"
              : "SkillVolt: Technology should speak your language"}
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
            {isAm
              ? "ቴክኖሎጂን በቀላል አማርኛ እና በእንግሊዝኛ ይማሩ"
              : "Learn technology through clear, friendly conversations"}
          </h1>

          <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed">
            {isAm
              ? "SkillVolt የኮምፒውተር፣ የኢንተርኔት፣ የፕሮግራሚንግ እና የሳይበር ደህንነት ጽንሰ-ሐሳቦችን በቀላል ምሳሌዎች፣ በድምጽ እና በስክሪንሾት ትንተና የሚያስተምር የAI መምህር ነው።"
              : "Ask questions by typing, speaking, or uploading a screenshot. SkillVolt breaks down complex tech concepts into simple explanations, real-world analogies, and step-by-step guidance."}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onStartLearning()}
              className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-3.5 rounded-xl shadow-sm transition text-base"
            >
              {isAm ? "አሁኑኑ መማር ጀምር" : "Start Learning Free"}
              <ArrowRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenTopics}
              className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-800 font-semibold px-6 py-3.5 rounded-xl border border-slate-200 shadow-xs transition text-base"
            >
              <BookOpen className="w-5 h-5 text-emerald-600" />
              {isAm ? "ርዕሶችን ይመልከቱ" : "Browse Topics & Quizzes"}
            </button>
          </div>
        </div>

        {/* How you can learn: Text, Voice, Screenshot */}
        <section className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h2 className="font-semibold text-lg text-slate-900">
              {isAm ? "በጽሑፍ ይጠይቁ" : "Text & Adaptive Levels"}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {isAm
                ? "ለጀማሪ፣ መካከለኛ ወይም ከፍተኛ ደረጃ የተዘጋጁ ቀላል ማብራሪያዎችን እና ተግባራዊ ምሳሌዎችን ያግኙ።"
                : "Choose Beginner, Intermediate, or Advanced depth. Ask follow-ups or tap 'Explain Simpler' anytime."}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-4">
              <Mic className="w-5 h-5" />
            </div>
            <h2 className="font-semibold text-lg text-slate-900">
              {isAm ? "በድምጽ ይማሩ" : "Voice Input & Audio Playback"}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {isAm
                ? "በማይክሮፎን ጥያቄዎን ይናገሩ እና መልሱን በድምጽ ያዳምጡ። አማርኛ ድምጽ እንደ አሳሹ ሊለያይ ይችላል — ጽሑፍ ሁልጊዜ ይሰራል።"
                : "Speak your question using your microphone and listen to explanations with built-in audio replay. Amharic voice quality varies by browser; text always works."}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center mb-4">
              <ImageIcon className="w-5 h-5" />
            </div>
            <h2 className="font-semibold text-lg text-slate-900">
              {isAm ? "ስክሪንሾት ይላኩ" : "Screenshot & Error Analysis"}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {isAm
                ? "የስህተት መልእክት ወይም ግራ የሚያጋባ ስክሪን ፎቶ አንስተው በመላክ ደረጃ በደረጃ ማብራሪያ ያግኙ።"
                : "Upload a screenshot of an error message or unfamiliar interface to get a clear breakdown."}
            </p>
          </div>
        </section>

        {/* Sample Questions */}
        <section className="mt-14 bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {isAm ? "የናሙና ጥያቄዎችን ይሞክሩ" : "Try a Sample Question"}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {isAm
                  ? "ወዲያውኑ ወደ መማሪያው ገጽ ለመግባት አንዱን ይምረጡ።"
                  : "Click any question below to launch the interactive tutor immediately."}
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full">
              <Volume2 className="w-3.5 h-3.5" />
              {isAm ? "ድምጽ + ጽሑፍ" : "Text + Voice Ready"}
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
            {isAm ? "የቋንቋ ድጋፍ" : "Supported & Expanding Languages"}
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            {(languages.length > 0
              ? languages
              : [
                  { code: "am", name: "Amharic", native_name: "አማርኛ", is_active: true },
                  { code: "en", name: "English", native_name: "English", is_active: true },
                  { code: "om", name: "Afaan Oromo", native_name: "Afaan Oromoo", is_active: false },
                  { code: "ti", name: "Tigrinya", native_name: "ትግርኛ", is_active: false },
                  { code: "so", name: "Somali", native_name: "Soomaali", is_active: false },
                  { code: "sid", name: "Sidama", native_name: "Sidaamu Afoo", is_active: false },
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
                  ({lang.is_active ? (isAm ? "ንቁ" : "Active") : (isAm ? "በቅርቡ" : "Planned")})
                </span>
              </span>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

