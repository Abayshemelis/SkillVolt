import React from "react";
import {
  ArrowRight,
  BookOpen,
  Bot,
  Compass,
  Eye,
  Globe,
  Layers,
  Mic,
  Sliders,
  Target,
  Users,
  Volume2,
} from "lucide-react";
import Footer from "./Footer";
import PublicNavbar from "./PublicNavbar";

const SUPPORTED_LANGUAGES = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "am", name: "Amharic", nativeName: "አማርኛ" },
  { code: "om", name: "Afaan Oromo", nativeName: "Afaan Oromoo" },
  { code: "ti", name: "Tigrinya", nativeName: "ትግርኛ" },
  { code: "sid", name: "Sidaamu Afoo", nativeName: "Sidaamu Afoo" },
];

export default function AboutPage({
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

  const offerings = [
    {
      id: "ai-assistance",
      icon: Bot,
      title: isAm ? "በAI የተደገፈ የመማር ረዳት" : "AI-Powered Learning Assistance",
      desc: isAm
        ? "ውስብስብ የቴክኖሎጂ ርዕሶችን በቀላል ምሳሌዎች፣ በደረጃ በደረጃ መመሪያ እና በስክሪንሾት ትንተና ይረዱ።"
        : "Break down complex technology concepts into clear explanations, real-world analogies, practical examples, and step-by-step guidance.",
    },
    {
      id: "multilingual-support",
      icon: Globe,
      title: isAm ? "ባለብዙ ቋንቋ የትምህርት ድጋፍ" : "Multilingual Educational Support",
      desc: isAm
        ? "ዋና የቴክኒክ ቃላትን እያወቁ በመረጡት ቋንቋ ይማሩ።"
        : "Learn technical subjects in the language you are most comfortable with while keeping key industry terms understandable.",
    },
    {
      id: "text-to-speech",
      icon: Volume2,
      title: isAm ? "ጽሑፍ ወደ ድምጽ ትምህርት (TTS)" : "Text-to-Speech Learning",
      desc: isAm
        ? "የAI ማብራሪያዎችን በግልጽ እና በተፈጥሮ ድምጽ ያዳምጡ።"
        : "Listen to clean, speech-friendly audio explanations for every response so learners can study by listening or reading.",
    },
    {
      id: "speech-to-text",
      icon: Mic,
      title: isAm ? "ድምጽ ወደ ጽሑፍ መስተጋብር (STT)" : "Speech-to-Text Interaction",
      desc: isAm
        ? "ጥያቄዎን በማይክሮፎን ይናገሩ እና ወዲያውኑ መልስ ያግኙ።"
        : "Ask questions naturally with your voice using microphone speech recognition alongside text and screenshot uploads.",
    },
    {
      id: "interactive-practice",
      icon: BookOpen,
      title: isAm ? "ተግባራዊ ልምምድ እና ፈተናዎች" : "Interactive Learning and Practice",
      desc: isAm
        ? "የተመረጡ የቴክኖሎጂ ርዕሶችን ያንብቡ እና እውቀትዎን በጥያቄዎች ይፈትሹ።"
        : "Explore structured technology topics, inspect curated learning resources, and test your understanding with instant quiz feedback.",
    },
    {
      id: "personalized-learning",
      icon: Sliders,
      title: isAm ? "በግል የተስተካከለ የትምህርት ተሞክሮ" : "Personalized Learning Experiences",
      desc: isAm
        ? "የመማር ደረጃዎን (ጀማሪ፣ መካከለኛ፣ ከፍተኛ) እና የቃላት አጠቃቀም ምርጫዎን ያስተካክሉ።"
        : "Adjust depth between Beginner, Intermediate, and Advanced levels, control terminology mode, and save your progress across visits.",
    },
  ];

  const pillars = [
    {
      icon: Eye,
      title: isAm ? "ተደራሽነት" : "Accessibility",
      desc: "Study through text, spoken audio playback, voice input, or uploaded screenshots on both desktop and mobile devices.",
    },
    {
      icon: Compass,
      title: isAm ? "ተለዋዋጭነት" : "Flexibility",
      desc: "Learn at your own pace—switch explanation depth or request simpler explanations anytime without losing conversation context.",
    },
    {
      icon: Layers,
      title: isAm ? "ተሳታፊ ትምህርት" : "Interactive Learning",
      desc: "Move seamlessly from guided Q&A conversations into curated topics, practice quizzes, and progress tracking.",
    },
    {
      icon: Users,
      title: isAm ? "የቋንቋ አካታችነት" : "Language Inclusivity",
      desc: "Designed from the ground up so speakers of Ethiopian and international languages can engage with modern technology equally.",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <PublicNavbar
        activeView="about"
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
        {/* Hero / Introduction */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold">
                <span>{isAm ? "ስለ SkillVolt" : "About SkillVolt"}</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
                {isAm
                  ? "ትምህርትን ተደራሽ፣ ተግባራዊ እና በቋንቋዎ የሚገባ ማድረግ"
                  : "Making technology learning accessible, interactive, and multilingual"}
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                {isAm
                  ? "SkillVolt ትምህርትን ይበልጥ ተደራሽ፣ ተግባራዊ እና በግል የተስተካከለ ለማድረግ የተገነባ በAI የሚሰራ የትምህርት መድረክ ነው።"
                  : "SkillVolt is an AI-powered educational platform designed to make learning more accessible, interactive, and personalized."}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onStartLearning()}
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-5 py-3 rounded-xl shadow-xs transition text-sm sm:text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  <span>{isAm ? "መማር ጀምር" : "Try the AI Assistant"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("contact")}
                  className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-900 font-semibold px-5 py-3 rounded-xl border border-slate-200 transition text-sm sm:text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  <span>{isAm ? "ያግኙን" : "Contact Our Team"}</span>
                </button>
              </div>
            </div>

            {/* Clean Architectural Illustration Card */}
            <div className="lg:col-span-5">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Multimodal Learning Stack
                  </span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-medium">
                    5 Core Languages
                  </span>
                </div>
                <div className="space-y-3">
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center gap-3">
                    <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 inline-flex items-center justify-center shrink-0">
                      <Bot className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Adaptive AI Explanations</div>
                      <div className="text-xs text-slate-500">Beginner, Intermediate & Advanced depth</div>
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center gap-3">
                    <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 inline-flex items-center justify-center shrink-0">
                      <Volume2 className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Voice In & Audio Out</div>
                      <div className="text-xs text-slate-500">Speech-to-Text + natural Text-to-Speech</div>
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center gap-3">
                    <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 inline-flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Topics, Quizzes & Progress</div>
                      <div className="text-xs text-slate-500">Practice concepts with instant feedback</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Mission & Vision */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-3 shadow-xs">
              <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Target className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                {isAm ? "ተልእኳችን (Our Mission)" : "Our Mission"}
              </h2>
              <p className="text-slate-600 leading-relaxed">
                {isAm
                  ? "ተደራሽ፣ ብልህ እና ባለብዙ ቋንቋ የመማሪያ ተሞክሮዎችን በማቅረብ ተማሪዎችን ማብቃት።"
                  : "To empower learners through accessible, intelligent, and multilingual learning experiences."}
              </p>
            </article>

            <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-3 shadow-xs">
              <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Eye className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                {isAm ? "ራእያችን (Our Vision)" : "Our Vision"}
              </h2>
              <p className="text-slate-600 leading-relaxed">
                {isAm
                  ? "ቋንቋ ለትምህርት እንቅፋት የማይሆንበት ሁሉን አቀፍ የመማሪያ አካባቢ መፍጠር።"
                  : "To create an inclusive learning environment where language is not a barrier to education."}
              </p>
            </article>
          </div>
        </section>

        {/* What We Offer */}
        <section className="bg-white border-y border-slate-200 py-12 sm:py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Platform Capabilities
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
                {isAm ? "ምን እናቀርባለን?" : "What We Offer"}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600">
                Every capability below is built directly into SkillVolt so learners can study in the way that fits them best.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {offerings.map((item) => (
                <div
                  key={item.id}
                  id={item.id}
                  className="bg-slate-50 border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3 scroll-mt-24"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <item.icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base sm:text-lg font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Supported Languages */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Language Inclusivity
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
                {isAm ? "የሚደገፉ ቋንቋዎች" : "Supported Languages"}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 max-w-2xl">
                SkillVolt supports explanations and voice interaction workflows across five core languages:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {SUPPORTED_LANGUAGES.map((lang) => (
              <div
                key={lang.code}
                className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-2 shadow-xs"
              >
                <div className="inline-flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700">
                    {lang.code}
                  </span>
                  <Globe className="w-4 h-4 text-indigo-600 shrink-0" />
                </div>
                <div className="pt-1">
                  <div className="text-base font-bold text-slate-900">{lang.nativeName}</div>
                  <div className="text-xs text-slate-500">{lang.name}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Why Choose SkillVolt */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-14">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-7">
            <div className="max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                Built for Real Learners
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
                {isAm ? "ለምን SkillVolt?" : "Why Choose SkillVolt?"}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {pillars.map((pillar) => (
                <div key={pillar.title} className="space-y-2.5">
                  <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <pillar.icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-semibold text-base text-slate-900">{pillar.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{pillar.desc}</p>
                </div>
              ))}
            </div>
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

