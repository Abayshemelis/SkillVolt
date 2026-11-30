import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  History,
  Lightbulb,
  Loader2,
  MessageSquare,
  Sparkles,
  Trophy,
} from "lucide-react";
import { api } from "../services/api";
import ThemeToggle from "./ThemeToggle";

export default function Dashboard({
  language,
  onBackHome,
  onOpenLearn,
  onOpenTopics,
  onResumeConversation,
  theme = "light",
  onToggleTheme,
}) {
  const isAm = language === "am";
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getDashboard()
      .then(setData)
      .catch((err) => setError(err.message || "Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  const markComplete = async (topicId) => {
    try {
      await api.updateProgress(topicId, "completed");
      const refreshed = await api.getDashboard();
      setData(refreshed);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-emerald-700 shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          {isAm ? "ወደ ዋናው ገጽ" : "Back to Home"}
        </button>
        <span className="font-bold text-slate-900 text-sm sm:text-base truncate">
          {isAm ? "የመማር ዳሽቦርድ" : "Learning Dashboard"}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {onToggleTheme && (
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          )}
          <button
            type="button"
            onClick={onOpenLearn}
            className="text-sm font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg"
          >
            {isAm ? "ተማር" : "Learn"}
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {loading && (
          <div className="flex items-center justify-center gap-2 text-slate-600 py-16">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            {isAm ? "በመጫን ላይ..." : "Loading your progress..."}
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        {data && (
          <>
            <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                {
                  label: isAm ? "የተጠናቀቁ ርዕሶች" : "Completed topics",
                  value: data.stats.completed_topics,
                  icon: Trophy,
                },
                {
                  label: isAm ? "ውይይቶች" : "Conversations",
                  value: data.stats.conversation_count,
                  icon: MessageSquare,
                },
                {
                  label: isAm ? "የፈተና ሙከራዎች" : "Quiz attempts",
                  value: data.stats.quiz_attempts,
                  icon: CheckCircle2,
                },
                {
                  label: isAm ? "የተከታተሉ ርዕሶች" : "Tracked topics",
                  value: data.stats.tracked_topics,
                  icon: BookOpen,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white border border-slate-200 rounded-2xl p-4"
                >
                  <stat.icon className="w-4 h-4 text-emerald-600 mb-2" />
                  <div className="text-2xl font-bold text-slate-900">{stat.value}</div>
                  <div className="text-xs text-slate-500 mt-1">{stat.label}</div>
                </div>
              ))}
            </section>

            <section>
              <div className="flex items-center gap-2 mb-4">
                <Lightbulb className="w-5 h-5 text-amber-600" />
                <h2 className="text-lg font-bold text-slate-900">
                  {isAm ? "የሚመከሩ ርዕሶች" : "Recommended Topics"}
                </h2>
              </div>
              {data.recommendations.length === 0 ? (
                <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-2xl p-4">
                  {isAm
                    ? "ሁሉንም ርዕሶች አጠናቀዋል! ጥያቄዎችን መጠየቅዎን ይቀጥሉ።"
                    : "You have completed the tracked topics. Keep asking follow-up questions!"}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {data.recommendations.map((rec) => (
                    <div
                      key={rec.topic_id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col gap-3"
                    >
                      <div>
                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          {rec.category}
                        </span>
                        <h3 className="mt-2 font-bold text-slate-900">{rec.title}</h3>
                        <p className="text-xs text-slate-500 mt-1">{rec.reason}</p>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-auto">
                        <button
                          type="button"
                          onClick={() => onOpenLearn(rec.sample_question)}
                          className="text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-lg"
                        >
                          {isAm ? "ስለዚህ ጠይቅ" : "Ask about this"}
                        </button>
                        <button
                          type="button"
                          onClick={() => markComplete(rec.topic_id)}
                          className="text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg"
                        >
                          {isAm ? "እንደተጠናቀቀ ምልክት" : "Mark complete"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <History className="w-5 h-5 text-slate-600" />
                  <h2 className="text-lg font-bold text-slate-900">
                    {isAm ? "የቅርብ ጊዜ ውይይቶች" : "Recent Conversations"}
                  </h2>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                  {data.recent_conversations.length === 0 ? (
                    <p className="text-sm text-slate-500 p-4">
                      {isAm ? "ገና ውይይት የለም።" : "No conversations yet."}
                    </p>
                  ) : (
                    data.recent_conversations.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onResumeConversation?.(c.id)}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50 transition"
                      >
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {c.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {new Date(c.created_at).toLocaleString()}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-600" />
                    <h2 className="text-lg font-bold text-slate-900">
                      {isAm ? "የፈተና ውጤቶች" : "Quiz Results"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenTopics}
                    className="text-xs font-semibold text-emerald-700"
                  >
                    {isAm ? "ተጨማሪ ፈተና" : "More quizzes"}
                  </button>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                  {data.quiz_results.length === 0 ? (
                    <p className="text-sm text-slate-500 p-4">
                      {isAm
                        ? "ገና ፈተና አልወሰዱም።"
                        : "No quiz attempts yet. Try the Topics & Quizzes page."}
                    </p>
                  ) : (
                    data.quiz_results.map((q) => (
                      <div key={q.id} className="px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-slate-900 truncate">
                            {q.question || q.quiz_id}
                          </span>
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              q.correct
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {q.score}%
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>

            {data.progress.length > 0 && (
              <section>
                <h2 className="text-lg font-bold text-slate-900 mb-4">
                  {isAm ? "የትምህርት ሂደት" : "Learning Progress"}
                </h2>
                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                  {data.progress.map((p) => (
                    <div
                      key={p.topic_id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-900">{p.title}</div>
                        <div className="text-xs text-slate-500">
                          {new Date(p.updated_at).toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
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
          </>
        )}
      </main>
    </div>
  );
}
