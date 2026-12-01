import React, { useEffect, useState } from "react";
import { AlertCircle, BookOpen, Globe, Loader2, Lock, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { api } from "../services/api";
import Footer from "./Footer";
import PublicNavbar from "./PublicNavbar";

function GoogleLogo({ className = "w-5 h-5" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.17-4.22 1.17-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.17 7.19 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.02a12.01 12.01 0 0 0 0 10.34l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.84c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.19 0 3.03 2.83 1.02 6.83l4.01 3.14C6.01 7.03 8.76 4.84 12 4.84Z"
      />
    </svg>
  );
}

const ERROR_MESSAGES = {
  cancelled: {
    en: "Google sign-in was cancelled. No account was created and no session was started.",
    am: "በGoogle መግባት ተሰርዟል። ምንም መለያ አልተፈጠረም።",
  },
  account_disabled: {
    en: "This SkillVolt account has been deactivated. Contact an administrator for assistance.",
    am: "ይህ የSkillVolt መለያ ታግዷል። እባክዎ አስተዳዳሪውን ያግኙ።",
  },
  verification_failed: {
    en: "We could not verify your Google sign-in response. Please try again.",
    am: "የGoogle ማረጋገጫ ሂደት አልተሳካም። እባክዎ እንደገና ይሞክሩ።",
  },
  invalid_state: {
    en: "Your sign-in request expired or had an invalid security state. Please try again.",
    am: "የመግቢያ ጊዜው አልፎበታል። እባክዎ እንደገና ይሞክሩ።",
  },
  oauth_not_configured: {
    en: "Google Sign-In is not configured on this server yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the backend environment.",
    am: "የGoogle መግቢያ በሰርቨሩ ላይ ገና አልተዋቀረም።",
  },
  auth_failed: {
    en: "Unable to complete Google sign-in. Please try again.",
    am: "በGoogle መግባት አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
  },
};

export default function LoginPage({
  language = "en",
  onLanguageChange,
  languages = [],
  onNavigate,
  nextPath = "/dashboard",
  authError = "",
  reason = "",
  user = null,
  theme = "light",
  onToggleTheme,
  contactInfo = null,
}) {
  const isAm = language === "am";
  const isDark = theme === "dark";
  const [redirecting, setRedirecting] = useState(false);
  const [oauthEnabled, setOauthEnabled] = useState(true);
  const [checkingConfig, setCheckingConfig] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getGoogleAuthConfig()
      .then((res) => {
        if (active && typeof res?.enabled === "boolean") {
          setOauthEnabled(res.enabled);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingConfig(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleContinueWithGoogle = () => {
    if (redirecting || !oauthEnabled) return;
    setRedirecting(true);
    window.location.assign(api.getGoogleLoginUrl(nextPath || "/dashboard"));
  };

  const errorBannerText =
    ERROR_MESSAGES[authError]?.[isAm ? "am" : "en"] ||
    (reason === "expired"
      ? isAm
        ? "የመግቢያ ቆይታዎ አልቋል። ለመቀጠል በGoogle መለያዎ እንደገና ይግቡ።"
        : "Your learning session has expired or ended. Please sign in with Google to continue."
      : !checkingConfig && !oauthEnabled
        ? ERROR_MESSAGES.oauth_not_configured[isAm ? "am" : "en"]
        : "");

  const destinationLabel = (() => {
    if (nextPath?.startsWith("/topics")) {
      return isAm ? "ወደ ርዕሶች እና ፈተናዎች" : "Topics & Quizzes";
    }
    if (nextPath?.startsWith("/learn")) {
      return isAm ? "ወደ AI መማሪያ" : "SkillVolt AI Tutor";
    }
    if (nextPath?.startsWith("/admin")) {
      return isAm ? "ወደ አስተዳዳሪ ማዕከል" : "SkillVolt Admin";
    }
    return isAm ? "ወደ የመማር ዳሽቦርድ" : "Learning Workspace";
  })();

  return (
    <div
      className={`min-h-screen flex flex-col overflow-x-hidden ${
        isDark ? "bg-[#111111] text-white" : "bg-white text-[#0F172A]"
      }`}
    >
      <PublicNavbar
        activeView="login"
        language={language}
        onLanguageChange={onLanguageChange}
        languages={languages}
        onNavigate={onNavigate}
        onStartLearning={() => {
          if (user) {
            onNavigate("learn");
          } else {
            handleContinueWithGoogle();
          }
        }}
        user={user}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      <main
        className={`flex-1 flex items-center justify-center px-4 sm:px-6 py-10 sm:py-16 ${
          isDark ? "bg-[#111111]" : "bg-white"
        }`}
      >
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left intro column */}
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EEF2FF] text-[#4F46E5] text-xs font-semibold border border-indigo-100">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {isAm ? "የግል የመማሪያ መለያ" : "Verified Personal Learning Account"}
              </span>
            </div>

            <div className="flex items-center justify-center lg:justify-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#4F46E5] text-white flex items-center justify-center shadow-sm shrink-0">
                <Zap className="w-6 h-6" />
              </div>
              <span
                className={`text-2xl font-bold tracking-tight ${
                  isDark ? "text-white" : "text-[#0F172A]"
                }`}
              >
                SkillVolt
              </span>
            </div>

            <h1
              className={`text-2xl sm:text-4xl font-bold tracking-tight leading-tight ${
                isDark ? "text-white" : "text-[#0F172A]"
              }`}
            >
              {isAm
                ? "ከSkillVolt ጋር መማርዎን ለመቀጠል ይግቡ።"
                : "Sign in to continue learning with SkillVolt."}
            </h1>

            <p
              className={`text-sm sm:text-base leading-relaxed ${
                isDark ? "text-zinc-300" : "text-slate-600"
              }`}
            >
              {isAm
                ? "ውይይቶችዎን፣ የርዕስ እድገትዎን፣ የፈተና ውጤቶችዎን እና የቋንቋ ምርጫዎን ለማስቀመጥ በግል የGoogle መለያዎ ይግቡ።"
                : "Sign in with your Google account to access the AI Tech Tutor, structured lessons, practice quizzes, voice tools, and your personal progress across sessions."}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-left">
              <div
                className={`p-3.5 rounded-2xl border ${
                  isDark
                    ? "bg-[#191919] border-[#2a2a2a]"
                    : "bg-[#F8FAFC] border-slate-200"
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#4F46E5]">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{isAm ? "የAI የቴክኖሎጂ መምህር" : "AI Tutor & Visual Help"}</span>
                </div>
                <p
                  className={`mt-1 text-xs leading-relaxed ${
                    isDark ? "text-zinc-400" : "text-slate-600"
                  }`}
                >
                  {isAm
                    ? "ጽሑፍ፣ ድምጽ እና የስክሪንሾት ማብራሪያዎች።"
                    : "Interactive Q&A, voice input, read-aloud audio, and screenshot explanations."}
                </p>
              </div>

              <div
                className={`p-3.5 rounded-2xl border ${
                  isDark
                    ? "bg-[#191919] border-[#2a2a2a]"
                    : "bg-[#F8FAFC] border-slate-200"
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#4F46E5]">
                  <Globe className="w-4 h-4 shrink-0" />
                  <span>{isAm ? "ባለብዙ ቋንቋ እድገት" : "Saved Multilingual Progress"}</span>
                </div>
                <p
                  className={`mt-1 text-xs leading-relaxed ${
                    isDark ? "text-zinc-400" : "text-slate-600"
                  }`}
                >
                  {isAm
                    ? "English, አማርኛ, Afaan Oromo, ትግርኛ, Sidaamu Afoo።"
                    : "Learn in English, Amharic, Afaan Oromo, Tigrinya, or Sidaamu Afoo."}
                </p>
              </div>
            </div>
          </div>

          {/* Right Sign-In Card */}
          <div className="lg:col-span-6">
            <div
              className={`rounded-3xl border p-6 sm:p-8 shadow-sm space-y-6 ${
                isDark
                  ? "bg-[#171717] border-[#2a2a2a] text-white"
                  : "bg-white border-slate-200 text-[#0F172A]"
              }`}
            >
              <div className="space-y-2 text-center sm:text-left">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{isAm ? "መግቢያ" : "Required Authentication"}</span>
                </div>
                <h2
                  className={`text-xl sm:text-2xl font-bold ${
                    isDark ? "text-white" : "text-[#0F172A]"
                  }`}
                >
                  {isAm ? "በGoogle ይቀጥሉ" : "Continue to SkillVolt"}
                </h2>
                <p
                  className={`text-xs sm:text-sm ${
                    isDark ? "text-zinc-400" : "text-slate-600"
                  }`}
                >
                  {isAm
                    ? `ከገቡ በኋላ መድረሻ፡ ${destinationLabel}`
                    : `After signing in, you will continue to: ${destinationLabel}`}
                </p>
              </div>

              {errorBannerText && (
                <div
                  role="alert"
                  className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs sm:text-sm ${
                    authError === "cancelled"
                      ? isDark
                        ? "bg-amber-500/15 border-amber-500/30 text-amber-200"
                        : "bg-amber-50 border-amber-200 text-amber-900"
                      : isDark
                        ? "bg-rose-500/15 border-rose-500/30 text-rose-200"
                        : "bg-rose-50 border-rose-200 text-rose-800"
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorBannerText}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleContinueWithGoogle}
                disabled={redirecting || (!checkingConfig && !oauthEnabled)}
                className={`w-full inline-flex items-center justify-center gap-3 rounded-2xl border px-5 py-3.5 text-sm sm:text-base font-semibold shadow-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed ${
                  isDark
                    ? "bg-white text-[#0F172A] border-white hover:bg-slate-100"
                    : "bg-white text-[#0F172A] border-slate-300 hover:bg-[#F8FAFC] hover:border-[#4F46E5]"
                }`}
              >
                {redirecting ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#4F46E5]" />
                ) : (
                  <GoogleLogo className="w-5 h-5 shrink-0" />
                )}
                <span>
                  {redirecting
                    ? isAm
                      ? "ወደ Google በመሄድ ላይ..."
                      : "Redirecting to Google..."
                    : isAm
                      ? "በGoogle ይቀጥሉ"
                      : "Continue with Google"}
                </span>
              </button>

              <div
                className={`rounded-2xl p-4 text-xs leading-relaxed border ${
                  isDark
                    ? "bg-[#121212] border-[#262626] text-zinc-400"
                    : "bg-[#EEF2FF]/70 border-indigo-100 text-slate-700"
                }`}
              >
                <div className="font-semibold text-[#4F46E5] mb-1">
                  {isAm ? "ደህንነቱ የተጠበቀ መግቢያ" : "Protected by Google OAuth 2.0 & OpenID Connect"}
                </div>
                <p>
                  {isAm
                    ? "SkillVolt የGoogle የይለፍ ቃልዎን አይጠይቅም ወይም አያስቀምጥም። ማረጋገጫ የሚካሄደው በGoogle በኩል ብቻ ነው።"
                    : "SkillVolt never sees or stores your Google password. Authentication is verified directly through Google's official sign-in flow."}
                </p>
              </div>

              <div
                className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                  isDark
                    ? "border-[#262626] text-zinc-400"
                    : "border-slate-100 text-slate-500"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onNavigate("landing")}
                  className="hover:text-[#4F46E5] font-medium transition"
                >
                  {isAm ? "← ወደ መነሻ ገጽ" : "← Back to Home"}
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate("about")}
                    className="inline-flex items-center gap-1 hover:text-[#4F46E5] font-medium transition"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{isAm ? "ስለ እኛ" : "About Us"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("contact")}
                    className="hover:text-[#4F46E5] font-medium transition"
                  >
                    {isAm ? "ያግኙን" : "Contact Us"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer
        language={language}
        onNavigate={onNavigate}
        onStartLearning={() => (user ? onNavigate("learn") : handleContinueWithGoogle())}
        contactInfo={contactInfo}
      />
    </div>
  );
}

