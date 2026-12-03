import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Loader2,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  RefreshCw,
  Shield,
  X,
  Zap,
} from "lucide-react";
import { api } from "../services/api";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";

function formatFriendlyDate(isoStr) {
  if (!isoStr) return "";
  try {
    const date = new Date(isoStr);
    const now = new Date();
    const sameDay =
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate();
    if (sameDay) {
      return `Today, ${date.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      })}`;
    }
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
  } catch {
    return isoStr;
  }
}

function formatLearnerName(email = "") {
  const local = String(email).split("@")[0] || "";
  if (!local) return "";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function TeamReplyBox({ reply, repliedAt, isAm, isDark }) {
  if (!reply) return null;
  return (
    <div
      className={`rounded-xl border p-3 space-y-1 ${
        isDark ? "border-indigo-500/30 bg-indigo-500/10" : "border-indigo-200 bg-indigo-50/70"
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-indigo-700">
        <span className="inline-flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5" />
          <span>{isAm ? "የSkillVolt ቡድን መልስ" : "SkillVolt Team Reply"}</span>
        </span>
        {repliedAt && (
          <span className="font-normal text-indigo-600/80">
            {formatFriendlyDate(repliedAt)}
          </span>
        )}
      </div>
      <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
        {reply}
      </p>
    </div>
  );
}

export default function Dashboard({
  language,
  onBackHome,
  onOpenLearn,
  onOpenTopics,
  onOpenAdmin = null,
  onResumeConversation,
  onLogout,
  user = null,
  theme = "light",
  onToggleTheme,
}) {
  const isAm = language === "am";
  const isDark = theme === "dark";
  const isAdmin = (user?.role || data?.user?.role) === "admin";
  const [data, setData] = useState(null);
  const [myFeedback, setMyFeedback] = useState([]);
  const [myContactMessages, setMyContactMessages] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [markingId, setMarkingId] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadDashboard = () => {
    setLoading(true);
    setError("");
    return Promise.all([
      api.getDashboard(),
      api.getMyFeedback().catch(() => ({ feedback: [] })),
      api.getMyContactMessages().catch(() => ({ messages: [] })),
    ])
      .then(([dashData, fbRes, contactRes]) => {
        setData(dashData);
        setMyFeedback(fbRes?.feedback || []);
        setMyContactMessages(contactRes?.messages || []);
      })
      .catch((err) => setError(err.message || "Could not load your learning progress."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, []);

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

  const markComplete = async (topicId) => {
    if (markingId) return;
    setMarkingId(topicId);
    try {
      await api.updateProgress(topicId, "completed");
      const refreshed = await api.getDashboard();
      setData(refreshed);
    } catch (err) {
      setError(err.message || "Could not update topic progress.");
    } finally {
      setMarkingId(null);
    }
  };

  const learnerName = data?.user?.full_name || formatLearnerName(data?.user?.email);
  const pictureUrl = data?.user?.picture_url || null;
  const stats = data?.stats || {};
  const completedTopics = Number(stats.completed_topics || 0);
  const trackedTopics = Number(stats.tracked_topics || 0);
  const recommendations = data?.recommendations || [];
  const totalKnownPool = Math.max(1, completedTopics + recommendations.length);
  const masteryPct = Math.min(100, Math.round((completedTopics / totalKnownPool) * 100));

  const quizResults = data?.quiz_results || [];
  const passedQuizzes = quizResults.filter((q) => q.correct).length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 overflow-x-hidden">
      {/* Clean Sticky Full-Width Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 w-full">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              aria-label={isAm ? "ወደ ዋናው ገጽ" : "Back to Home"}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isAm ? "መነሻ" : "Home"}</span>
            </button>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <div className="inline-flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white inline-flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </span>
              <span className="font-semibold text-slate-900 text-sm sm:text-base truncate">
                {isAm ? "የመማር ዳሽቦርድ" : "My Learning"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={loadDashboard}
              title={isAm ? "አድስ" : "Refresh"}
              aria-label="Refresh dashboard"
              className="hidden sm:inline-flex p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            {onToggleTheme && <ThemeToggle theme={theme} onToggle={onToggleTheme} />}
            <NotificationBell
              user={user || data?.user}
              language={language}
              theme={theme}
              onSelectNotification={(item) => {
                if (isAdmin && onOpenAdmin) {
                  onOpenAdmin(item?.target_section || "analytics");
                  return;
                }
                loadDashboard();
                const targetId =
                  item?.target_section === "contact_replies"
                    ? "dashboard-contact-replies"
                    : "dashboard-feedback-replies";
                setTimeout(() => {
                  document
                    .getElementById(targetId)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 120);
              }}
            />
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => onOpenAdmin("analytics")}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs sm:text-sm font-semibold text-indigo-700 transition"
              >
                <Shield className="w-4 h-4 text-indigo-600" />
                <span>{isAm ? "የአስተዳዳሪ ማዕከል" : "Admin Console"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenTopics}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 transition"
            >
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <span>{isAm ? "ርዕሶች" : "Topics"}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLearn()}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3 sm:px-3.5 py-2 rounded-xl transition"
            >
              <MessageSquare className="w-4 h-4" />
              <span>{isAm ? "ተማር" : "Ask Tutor"}</span>
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title={isAm ? "ውጣ" : "Sign out"}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isAm ? "ውጣ" : "Sign out"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open learning menu"
              aria-expanded={mobileMenuOpen}
              className={`md:hidden inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition shrink-0 ${
                isDark
                  ? "border-[#2e2e2e] bg-[#1a1a1a] text-zinc-100 hover:bg-[#242424]"
                  : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              <Menu className="w-4 h-4" />
              <span>{isAm ? "ሜኑ" : "Menu"}</span>
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Learning menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav
            aria-label="Learning navigation"
            className={`relative w-full max-w-[320px] h-full flex flex-col border-l shadow-2xl overflow-y-auto ${
              isDark
                ? "bg-[#111111] border-[#262626] text-white"
                : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div
              className={`px-4 py-4 border-b flex items-center justify-between gap-2 ${
                isDark ? "border-[#262626]" : "border-slate-100"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-base truncate">
                    {isAm ? "የመማር ዳሽቦርድ" : "My Learning"}
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      isDark ? "text-zinc-400" : "text-slate-500"
                    }`}
                  >
                    SkillVolt
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className={`p-2 rounded-xl border transition ${
                  isDark
                    ? "border-[#2e2e2e] bg-[#1a1a1a] text-zinc-200 hover:bg-[#242424]"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {data?.user?.email && (
              <div
                className={`mx-4 mt-4 p-3 rounded-2xl border flex items-center gap-2.5 ${
                  isDark
                    ? "bg-[#191919] border-[#2a2a2a]"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                {pictureUrl && (
                  <img
                    src={pictureUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {learnerName || data.user.email}
                  </div>
                  <div
                    className={`text-[11px] truncate mt-0.5 ${
                      isDark ? "text-zinc-400" : "text-slate-500"
                    }`}
                  >
                    {data.user.email}
                  </div>
                </div>
              </div>
            )}

            <div className="p-4 space-y-2 flex-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onBackHome();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border text-sm font-medium transition text-left ${
                  isDark
                    ? "bg-[#171717] border-[#262626] text-zinc-200 hover:bg-[#1f1f1f]"
                    : "bg-white border-slate-100 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isDark ? "bg-slate-800 text-slate-200" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </span>
                  <span className="truncate">{isAm ? "ወደ ዋናው ገጽ" : "Back to Home"}</span>
                </span>
                <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenTopics();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border text-sm font-medium transition text-left ${
                  isDark
                    ? "bg-[#171717] border-[#262626] text-zinc-200 hover:bg-[#1f1f1f]"
                    : "bg-white border-slate-100 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isDark ? "bg-indigo-500/20 text-indigo-300" : "bg-indigo-50 text-indigo-600"
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                  </span>
                  <span className="truncate">{isAm ? "ርዕሶች እና ፈተናዎች" : "Topics & Quizzes"}</span>
                </span>
                <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
              </button>

              {isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border text-sm font-medium transition text-left ${
                    isDark
                      ? "bg-indigo-500/15 border-indigo-500/30 text-indigo-200 hover:bg-indigo-500/25"
                      : "bg-indigo-50 border-indigo-200 text-indigo-800 hover:bg-indigo-100"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isDark ? "bg-indigo-500/25 text-indigo-200" : "bg-indigo-600 text-white"
                      }`}
                    >
                      <Shield className="w-4 h-4" />
                    </span>
                    <span className="truncate">{isAm ? "የአስተዳዳሪ ማዕከል" : "Admin Console"}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  loadDashboard();
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border text-sm font-medium transition text-left ${
                  isDark
                    ? "bg-[#171717] border-[#262626] text-zinc-200 hover:bg-[#1f1f1f]"
                    : "bg-white border-slate-100 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isDark ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-50 text-emerald-600"
                    }`}
                  >
                    <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                  </span>
                  <span className="truncate">{isAm ? "ሂደትን አድስ" : "Refresh Progress"}</span>
                </span>
                <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
              </button>
            </div>

            <div
              className={`p-4 border-t space-y-2 ${
                isDark
                  ? "border-[#262626] bg-[#141414]"
                  : "border-slate-100 bg-slate-50/70"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenLearn();
                }}
                className="w-full inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-3 rounded-2xl shadow-sm transition"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{isAm ? "AI መምህርን ጠይቅ" : "Ask AI Tutor"}</span>
              </button>
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className={`w-full inline-flex items-center justify-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-2xl border transition ${
                    isDark
                      ? "border-rose-500/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                      : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                  }`}
                >
                  <LogOut className="w-4 h-4" />
                  <span>{isAm ? "ውጣ" : "Sign out"}</span>
                </button>
              )}
            </div>
          </nav>
        </div>
      )}

      <main className="flex-1 w-full flex flex-col bg-white">
        {loading && !data ? (
          <div className="flex-1 flex items-center justify-center gap-2 text-sm text-slate-600 py-20">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
            <span>{isAm ? "የመማር ሂደትዎን በመጫን ላይ..." : "Loading your learning space..."}</span>
          </div>
        ) : error && !data ? (
          <div className="flex-1 flex items-center justify-center px-4 py-12">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-lg w-full text-center space-y-4">
              <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
                {error}
              </div>
              <p className="text-sm text-slate-600">
                {isAm
                  ? "የግል የመማር ታሪክዎን ለማየት በGoogle መለያዎ ይግቡ።"
                  : "Sign in with your Google account to view your saved progress, quiz scores, and conversations."}
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenLearn()}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
                >
                  {isAm ? "ወደ መማሪያ ሂድ" : "Open SkillVolt Tutor"}
                </button>
                <button
                  type="button"
                  onClick={onBackHome}
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
                >
                  {isAm ? "ወደ ዋናው ገጽ" : "Back Home"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          data && (
            /* Full-Window Canvas — spans 100% width and height with borderless inner sections */
            <div className="flex-1 w-full bg-white divide-y divide-slate-100">
              {error && (
                <div className="px-5 sm:px-7 py-3 bg-rose-50 text-rose-800 text-xs sm:text-sm">
                  {error}
                </div>
              )}

              {isAdmin && onOpenAdmin && (
                <div className="px-5 sm:px-7 py-3.5 bg-indigo-50/70 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700">
                    <Shield className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>
                      {isAm
                        ? "በአስተዳዳሪ መለያ የተማሪ እይታ ላይ ነዎት።"
                        : "You are previewing the Learner Dashboard as an Administrator."}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAdmin("analytics")}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-lg transition"
                  >
                    <span>{isAm ? "ወደ አስተዳዳሪ ማዕከል" : "Open Admin Console"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Welcome & Progress Summary Row */}
              <section className="px-5 sm:px-7 py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-1.5 min-w-0">
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    {isAm ? "የግል የመማር ማዕከል" : "Personal Study Space"}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 break-words">
                    {isAm
                      ? `እንኳን ደህና መጡ${learnerName ? `፣ ${learnerName}` : ""}`
                      : `Welcome back${learnerName ? `, ${learnerName}` : ""}`}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500">
                    {isAm
                      ? "ውይይቶችዎን ይቀጥሉ፣ የሚቀጥሉትን ርዕሶች ይመልከቱ እና ውጤትዎን ይከታተሉ።"
                      : "Pick up where you left off, explore next steps, and track steady progress."}
                  </p>
                </div>

                {/* Progress Bar Strip */}
                <div className="w-full lg:w-80 space-y-2 shrink-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">
                      {isAm ? "የርዕሶች ሽፋን" : "Topic Mastery"}
                    </span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {completedTopics}/{totalKnownPool} {isAm ? "ተጠናቋል" : "completed"} ({masteryPct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${masteryPct}%` }}
                    />
                  </div>
                </div>
              </section>

              {/* Borderless 4-Column Stat Strip */}
              <section className="px-5 sm:px-7 py-5 grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
                <div>
                  <div className="text-xs text-slate-500">
                    {isAm ? "የተጠናቀቁ ርዕሶች" : "Completed Topics"}
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 mt-1">
                    {completedTopics}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    {trackedTopics} {isAm ? "በክትትል ላይ" : "tracked overall"}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-500">
                    {isAm ? "የAI ውይይቶች" : "Study Conversations"}
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 mt-1">
                    {stats.conversation_count ?? 0}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {isAm ? "የተቀመጡ ክፍለ ጊዜዎች" : "Saved tutor sessions"}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-500">
                    {isAm ? "የፈተና ሙከራዎች" : "Quiz Practice"}
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 mt-1">
                    {stats.quiz_attempts ?? 0}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    {quizResults.length > 0
                      ? `${passedQuizzes}/${quizResults.length} passed`
                      : isAm
                        ? "ገና አልተጀመረም"
                        : "Ready when you are"}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-500">
                    {isAm ? "የሚቀጥሉ ምክሮች" : "Suggested Next"}
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold tabular-nums text-indigo-600 mt-1">
                    {recommendations.length}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {isAm ? "ለእርስዎ የተመረጡ" : "Tailored to your history"}
                  </div>
                </div>
              </section>

              {/* Recommended Next Steps */}
              <section className="px-5 sm:px-7 py-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                      {isAm ? "ቀጥሎ የሚመከሩ ርዕሶች" : "Next Up for You"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isAm
                        ? "በአጭር ጥያቄ ይጀምሩ ወይም የተማሩትን ምልክት ያድርጉ።"
                        : "Launch a guided tutor session or check off topics you already know."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenTopics}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>{isAm ? "ሁሉንም ርዕሶች ይመልከቱ" : "Browse all topics"}</span>
                  </button>
                </div>

                {recommendations.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-slate-600">
                      {isAm
                        ? "ሁሉንም የሚመከሩ ርዕሶች አጠናቀዋል! አዲስ ጥያቄ መጠየቅ ይችላሉ።"
                        : "You've completed every tracked topic—ask the AI Tutor anything new whenever you're curious."}
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenLearn()}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 rounded-xl transition"
                    >
                      <span>{isAm ? "አዲስ ጥያቄ ጠይቅ" : "Start new question"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {recommendations.map((rec) => {
                      const isMarking = markingId === rec.topic_id;
                      return (
                        <div
                          key={rec.topic_id}
                          className="rounded-xl bg-slate-50 p-4 sm:p-5 flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-1.5">
                            <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                              {rec.category}
                            </span>
                            <h3 className="font-semibold text-base text-slate-900">
                              {rec.title}
                            </h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {rec.reason}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenLearn(rec.sample_question)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 rounded-lg transition"
                            >
                              <span>{isAm ? "በAI መምህር ተማር" : "Ask about this"}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isMarking}
                              onClick={() => markComplete(rec.topic_id)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 disabled:opacity-50 px-3 py-2 rounded-lg transition"
                            >
                              {isMarking ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                              <span>{isAm ? "ተጠናቋል በል" : "Mark complete"}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Two-Column Conversations + Quiz Results */}
              <section className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                {/* Recent Conversations */}
                <div className="px-5 sm:px-7 py-6 space-y-4 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-slate-900">
                      {isAm ? "የቅርብ ጊዜ ውይይቶች" : "Recent Conversations"}
                    </h2>
                    <button
                      type="button"
                      onClick={() => onOpenLearn()}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      {isAm ? "+ አዲስ ውይይት" : "+ New chat"}
                    </button>
                  </div>

                  {data.recent_conversations.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 p-4 text-xs sm:text-sm text-slate-500">
                      {isAm
                        ? "ገና ውይይት የለም። በAI መምህር አንድ ጥያቄ ይጀምሩ።"
                        : "No saved conversations yet. Start a session with the AI Tutor."}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {data.recent_conversations.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onResumeConversation?.(c.id)}
                          className="w-full text-left py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 group hover:opacity-85 transition min-w-0"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 inline-flex items-center justify-center shrink-0">
                              <MessageSquare className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-slate-900 truncate group-hover:text-indigo-600 transition">
                                {c.title}
                              </div>
                              <div className="text-xs text-slate-400 mt-0.5">
                                {formatFriendlyDate(c.created_at)}
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 shrink-0 transition" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quiz Results */}
                <div className="px-5 sm:px-7 py-6 space-y-4 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-slate-900">
                      {isAm ? "የፈተና ውጤቶች" : "Quiz Results"}
                    </h2>
                    <button
                      type="button"
                      onClick={onOpenTopics}
                      className="text-xs font-medium text-indigo-600 hover:underline"
                    >
                      {isAm ? "ተጨማሪ ፈተና ውሰድ" : "Practice quizzes"}
                    </button>
                  </div>

                  {quizResults.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 p-4 text-xs sm:text-sm text-slate-500">
                      {isAm
                        ? "ገና ፈተና አልወሰዱም። ርዕሶች እና ፈተናዎች ገጽ ላይ ይሞክሩ።"
                        : "No quiz attempts yet. Head over to Topics & Quizzes to test yourself."}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {quizResults.map((q) => (
                        <div
                          key={q.id}
                          className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 min-w-0"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CheckCircle2
                              className={`w-4 h-4 shrink-0 ${
                                q.correct ? "text-emerald-600" : "text-amber-500"
                              }`}
                            />
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {q.question || q.quiz_id}
                            </span>
                          </div>
                          <span
                            className={`text-xs font-semibold tabular-nums px-2.5 py-0.5 rounded-full shrink-0 ${
                              q.correct
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {q.score}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Learning Progress Ledger */}
              {data.progress.length > 0 && (
                <section className="px-5 sm:px-7 py-6 space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">
                    {isAm ? "የትምህርት ሂደት መዝገብ" : "Learning Progress"}
                  </h2>
                  <div className="divide-y divide-slate-100">
                    {data.progress.map((p) => (
                      <div
                        key={p.topic_id}
                        className="py-3 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {p.title}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {formatFriendlyDate(p.updated_at)}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                            p.completion_status === "completed"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {p.completion_status === "completed"
                            ? isAm
                              ? "ተጠናቋል"
                              : "Completed"
                            : isAm
                              ? "በሂደት ላይ"
                              : "In progress"}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Your Feedback & Team Replies */}
              {!isAdmin && myFeedback.length > 0 && (
                <section id="dashboard-feedback-replies" className="px-5 sm:px-7 py-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-base font-semibold text-slate-900">
                      {isAm ? "የእርስዎ ግብረመልስ እና የቡድን መልሶች" : "Your Feedback & Team Replies"}
                    </h2>
                    <span className="text-xs font-medium text-slate-500">
                      {myFeedback.length} {isAm ? "ተልኳል" : myFeedback.length === 1 ? "entry" : "entries"}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {myFeedback.map((fb) => {
                      const catLabels = {
                        ai_answer: isAm ? "የAI መልስ" : "AI Answer",
                        language_quality: isAm ? "የቋንቋ ጥራት" : "Language Quality",
                        topic_request: isAm ? "የርዕስ ጥያቄ" : "Topic Request",
                        bug_report: isAm ? "የስህተት ሪፖርት" : "Bug Report",
                        suggestion: isAm ? "አስተያየት" : "Suggestion",
                      };
                      const isReviewed = fb.status === "reviewed";
                      return (
                        <article
                          key={fb.id}
                          className={`rounded-2xl border p-4 space-y-2.5 ${
                            isDark
                              ? "border-[#262626] bg-[#161616]"
                              : "border-slate-200 bg-slate-50/70"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {catLabels[fb.category] || fb.category}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  isReviewed
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-slate-100 text-slate-600 border border-slate-200"
                                }`}
                              >
                                {isReviewed
                                  ? isAm
                                    ? "ታይቷል"
                                    : "Reviewed"
                                  : isAm
                                    ? "በመጠባበቅ ላይ"
                                    : "Pending"}
                              </span>
                            </div>
                            <span className="text-xs text-slate-400">
                              {formatFriendlyDate(fb.created_at)}
                            </span>
                          </div>

                          {fb.conversation_title && (
                            <p className="text-xs text-slate-500">
                              {isAm ? "ርዕስ፡ " : "Topic: "}
                              <span className="font-medium text-slate-700">{fb.conversation_title}</span>
                            </p>
                          )}

                          {fb.comment && (
                            <p className="text-sm text-slate-800 leading-relaxed break-words">
                              {fb.comment}
                            </p>
                          )}

                          <TeamReplyBox
                            reply={fb.admin_reply}
                            repliedAt={fb.replied_at}
                            isAm={isAm}
                            isDark={isDark}
                          />
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Your Contact Inquiries & Team Replies */}
              {!isAdmin && myContactMessages.length > 0 && (
                <section id="dashboard-contact-replies" className="px-5 sm:px-7 py-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-base font-semibold text-slate-900">
                      {isAm ? "የእውቂያ መልዕክቶች እና የቡድን መልሶች" : "Your Contact Inquiries & Team Replies"}
                    </h2>
                    <span className="text-xs font-medium text-slate-500">
                      {myContactMessages.length}{" "}
                      {isAm ? "ተልኳል" : myContactMessages.length === 1 ? "inquiry" : "inquiries"}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {myContactMessages.map((msg) => (
                      <article
                        key={msg.id}
                        className={`rounded-2xl border p-4 space-y-2.5 ${
                          isDark
                            ? "border-[#262626] bg-[#161616]"
                            : "border-slate-200 bg-slate-50/70"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                              <Mail className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              <span>{msg.subject}</span>
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider ${
                                msg.status === "resolved"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : msg.status === "read"
                                    ? "bg-amber-50 text-amber-800 border border-amber-200"
                                    : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                              }`}
                            >
                              {msg.status}
                            </span>
                          </div>
                          <span className="text-xs text-slate-400">
                            {formatFriendlyDate(msg.created_at)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                          {msg.message}
                        </p>
                        <TeamReplyBox
                          reply={msg.admin_reply}
                          repliedAt={msg.replied_at}
                          isAm={isAm}
                          isDark={isDark}
                        />
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )
        )}
      </main>
    </div>
  );
}
