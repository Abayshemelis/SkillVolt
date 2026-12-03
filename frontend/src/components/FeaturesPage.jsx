import React from "react";
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Globe,
  Image as ImageIcon,
  Mic,
  Sliders,
  Volume2,
} from "lucide-react";
import Footer from "./Footer";
import PublicNavbar from "./PublicNavbar";

export default function FeaturesPage({
  language = "en",
  onLanguageChange,
  languages = [],
  onNavigate,
  onStartLearning,
  onOpenFeedback = null,
  onOpenAdminSection = null,
  user = null,
  theme = "light",
  onToggleTheme,
  contactInfo = null,
}) {
  const isAm = language === "am";

  const featureCards = [
    {
      icon: Bot,
      title: isAm ? "ተላማጅ የAI መምህር (Adaptive AI Tutor)" : "Adaptive AI Explanations",
      desc: isAm
        ? "በጀማሪ፣ በመካከለኛ ወይም በከፍተኛ ደረጃ በተግባራዊ ምሳሌዎች እና በደረጃ በደረጃ መመሪያ ይማሩ።"
        : "Switch seamlessly between Beginner, Intermediate, and Advanced depth with real-world analogies, practical examples, safety warnings, and Simplify or More Detail controls.",
    },
    {
      icon: Sliders,
      title: isAm ? "የቴክኒክ ቃላት መቆጣጠሪያ" : "Technical Terminology Preservation",
      desc: isAm
        ? "ቁልፍ የቴክኒክ ቃላትን በእንግሊዝኛ፣ በተቀላቀለ ወይም በተተረጎመ መልክ ይምረጡ።"
        : "Choose Mixed (recommended), English Terms, or Translated modes so you master real industry terminology while learning comfortably in your language.",
    },
    {
      icon: Mic,
      title: isAm ? "በድምጽ መጠየቅ (Speech-to-Text)" : "Voice Question Input (STT)",
      desc: isAm
        ? "በአማርኛ እና በሌሎች ቋንቋዎች በማይክሮፎን ጥያቄዎን ይናገሩ።"
        : "Record spoken questions directly in the browser with live recording feedback and server-assisted multilingual speech recognition.",
    },
    {
      icon: Volume2,
      title: isAm ? "የድምጽ ማብራሪያ ማዳመጥ (TTS)" : "Natural Text-to-Speech Playback",
      desc: isAm
        ? "የAI መልሶችን በግልጽ እና በተፈጥሮ ድምጽ ያዳምጡ።"
        : "Listen to clean, speech-formatted explanations with multilingual neural TTS voices so learners can study hands-free.",
    },
    {
      icon: ImageIcon,
      title: isAm ? "የስክሪንሾት እና ስህተት ትንተና" : "Screenshot & Error Analysis",
      desc: isAm
        ? "የስህተት መልእክቶችን ወይም የስክሪን ፎቶዎችን በመላክ ግልጽ ማብራሪያ ያግኙ።"
        : "Upload PNG, JPEG, or WebP screenshots of error messages or unfamiliar interfaces to receive clear step-by-step troubleshooting.",
    },
    {
      icon: BookOpen,
      title: isAm ? "ርዕሶች፣ ፈተናዎች እና የእድገት ክትትል" : "Topics, Quizzes & Learning Progress",
      desc: isAm
        ? "በርዕስ የተደራጁ ትምህርቶችን ይለማመዱ እና ውጤትዎን በዳሽቦርድ ይከታተሉ።"
        : "Explore structured technology guides, take interactive quizzes with immediate explanations, and track mastery from your personal dashboard.",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <PublicNavbar
        activeView="features"
        language={language}
        onLanguageChange={onLanguageChange}
        languages={languages}
        onNavigate={onNavigate}
        onStartLearning={onStartLearning}
        onOpenAdminSection={onOpenAdminSection}
        user={user}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      <main className="flex-1">
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold">
                <span>{isAm ? "የSkillVolt ባህሪያት" : "Platform Features"}</span>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
                {isAm
                  ? "ቴክኖሎጂን በራስዎ ቋንቋ ለመማር የሚያስፈልጉ መሳሪያዎች"
                  : "Everything you need to learn technology in your language"}
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                {isAm
                  ? "SkillVolt የጽሑፍ ማብራሪያ፣ የድምጽ ግብዓት፣ የስክሪንሾት ትንተና እና ተግባራዊ ፈተናዎችን በአንድ ቦታ ያጣምራል።"
                  : "Ask questions by typing, speaking, or uploading a screenshot. Customize explanation depth, track mastery, and study across six supported languages."}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onStartLearning()}
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-5 py-3 rounded-xl shadow-xs transition text-sm sm:text-base"
                >
                  <span>{isAm ? "መማር ጀምር" : "Start Learning"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("about");
                  }}
                  className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-900 font-semibold px-5 py-3 rounded-xl border border-slate-200 transition text-sm sm:text-base"
                >
                  {isAm ? "ስለ SkillVolt" : "About SkillVolt"}
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-xs bg-white">
                <img
                  src="/og-image.png"
                  alt="SkillVolt multilingual AI learning platform overview banner showing English, Amharic, Afaan Oromo, Tigrinya, Somali, and Sidama language support"
                  width="1200"
                  height="630"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-auto block"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14 space-y-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              {isAm ? "ዋና የመማሪያ አቅሞች" : "Core Learning Capabilities"}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600">
              Built for clear understanding across text, voice, visual debugging, and guided assessments.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {featureCards.map((card) => (
              <article
                key={card.title}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 shadow-xs"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <card.icon className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">{card.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{card.desc}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-14">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">
                <Globe className="w-4 h-4" />
                <span>Multilingual Access & Google Sign-In Security</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                Personal progress secured by your Google account
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Public guides stay open to everyone, while your tutor conversations, voice sessions, saved preferences, quizzes, and progress are isolated privately per verified Google account.
              </p>
              <div className="flex flex-wrap gap-4 pt-1 text-xs font-medium text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />6 Supported Languages
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />Private Learning History
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />Mobile & Desktop Ready
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onStartLearning()}
              className="shrink-0 inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-6 py-3 rounded-xl transition text-sm"
            >
              <span>Open SkillVolt Tutor</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      <Footer
        language={language}
        onNavigate={onNavigate}
        onStartLearning={onStartLearning}
        onOpenFeedback={onOpenFeedback}
        onOpenAdminSection={onOpenAdminSection}
        user={user}
        contactInfo={contactInfo}
      />
    </div>
  );
}

