import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Bug,
  CheckCircle2,
  Globe,
  Lightbulb,
  Loader2,
  MessageSquare,
  Send,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { api } from "../services/api";

const CATEGORIES = [
  {
    id: "suggestion",
    labelEn: "General Suggestion",
    labelAm: "አጠቃላይ ሀሳብ",
    icon: Lightbulb,
  },
  {
    id: "language_quality",
    labelEn: "Language Quality",
    labelAm: "የቋንቋ ጥራት",
    icon: Globe,
  },
  {
    id: "topic_request",
    labelEn: "Topic Request",
    labelAm: "አዲስ ርዕስ መጠየቅ",
    icon: BookOpen,
  },
  {
    id: "bug_report",
    labelEn: "Bug / Error",
    labelAm: "ስህተት ሪፖርት",
    icon: Bug,
  },
];

const CATEGORY_LABEL_MAP = {
  ai_answer: "AI Answer",
  language_quality: "Language Quality",
  topic_request: "Topic Request",
  bug_report: "Bug Report",
  suggestion: "General Suggestion",
};

export default function FeedbackModal({
  open = false,
  onClose,
  language = "en",
  theme = "light",
  user = null,
}) {
  const isAm = language === "am";
  const isDark = theme === "dark";

  const [tab, setTab] = useState("send");
  const [category, setCategory] = useState("suggestion");
  const [rating, setRating] = useState("helpful");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [historyItems, setHistoryItems] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await api.getMyFeedback();
      setHistoryItems(res.feedback || []);
    } catch {
      setHistoryItems([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      setError("");
      setSubmitted(false);
      setTab("send");
      loadHistory();
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const clean = comment.trim();
    if (clean.length < 5) {
      setError(
        isAm
          ? "እባክዎ ቢያንስ 5 ፊደላት ያለው አስተያየት ይጻፉ።"
          : "Please enter at least 5 characters explaining your feedback."
      );
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await api.submitFeedback({
        category,
        rating,
        comment: clean,
      });
      setSubmitted(true);
      setComment("");
      loadHistory();
    } catch (err) {
      setError(
        err?.message ||
          (isAm
            ? "አስተያየትዎን ማስቀመጥ አልተቻለም። እባክዎ እንደገና ይሞክሩ።"
            : "Could not send your feedback right now. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const replyCount = historyItems.filter((item) => Boolean(item.admin_reply)).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
        onClick={onClose}
      />

      <div
        className={`relative w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isDark
            ? "bg-[#151515] border-[#2a2a2a] text-white"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            isDark ? "border-[#262626]" : "border-slate-100"
          }`}
        >
          <div>
            <h2 id="feedback-modal-title" className="text-base sm:text-lg font-bold">
              {isAm ? "ለSkillVolt ግብረመልስ" : "SkillVolt Feedback"}
            </h2>
            <p
              className={`text-xs mt-0.5 ${
                isDark ? "text-zinc-400" : "text-slate-500"
              }`}
            >
              {isAm
                ? "አስተያየት ይላኩ ወይም የቡድኑን ምላሾች ይመልከቱ።"
                : "Share feedback with the SkillVolt team or read responses to your submissions."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className={`p-2 rounded-xl border transition ${
              isDark
                ? "border-[#2e2e2e] bg-[#1e1e1e] text-zinc-200 hover:bg-[#262626]"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          className={`px-5 pt-3 border-b flex items-center gap-2 ${
            isDark ? "border-[#262626]" : "border-slate-100"
          }`}
        >
          <button
            type="button"
            onClick={() => setTab("send")}
            className={`px-3 py-2 text-xs sm:text-sm font-semibold border-b-2 transition ${
              tab === "send"
                ? "border-indigo-600 text-indigo-600"
                : isDark
                  ? "border-transparent text-zinc-400 hover:text-zinc-200"
                  : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {isAm ? "ግብረመልስ ላክ" : "Send Feedback"}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("history");
              loadHistory();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold border-b-2 transition ${
              tab === "history"
                ? "border-indigo-600 text-indigo-600"
                : isDark
                  ? "border-transparent text-zinc-400 hover:text-zinc-200"
                  : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>{isAm ? "የእኔ ግብረመልስ" : "My Feedback & Replies"}</span>
            {historyItems.length > 0 && (
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                  replyCount > 0
                    ? "bg-indigo-100 text-indigo-700"
                    : isDark
                      ? "bg-[#262626] text-zinc-300"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                {historyItems.length}
              </span>
            )}
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto">
          {tab === "history" ? (
            <div className="space-y-3">
              {loadingHistory ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs sm:text-sm opacity-75">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>{isAm ? "በመጫን ላይ..." : "Loading your feedback..."}</span>
                </div>
              ) : historyItems.length === 0 ? (
                <div
                  className={`rounded-xl p-6 text-center text-xs sm:text-sm ${
                    isDark ? "bg-[#1a1a1a] text-zinc-400" : "bg-slate-50 text-slate-500"
                  }`}
                >
                  {isAm
                    ? "ገና ምንም ግብረመልስ አልላኩም።"
                    : "You haven't submitted any feedback yet."}
                </div>
              ) : (
                historyItems.map((item) => (
                  <article
                    key={item.id}
                    className={`rounded-xl border p-4 space-y-2.5 ${
                      isDark
                        ? "bg-[#1a1a1a] border-[#282828]"
                        : "bg-slate-50/70 border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                            isDark
                              ? "bg-[#242424] border-[#333333] text-zinc-200"
                              : "bg-white border-slate-200 text-slate-700"
                          }`}
                        >
                          {CATEGORY_LABEL_MAP[item.category] || item.category}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            item.status === "reviewed"
                              ? isDark
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-emerald-50 text-emerald-700"
                              : isDark
                                ? "bg-indigo-500/20 text-indigo-200"
                                : "bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          {item.status === "reviewed" ? "Reviewed" : "Pending"}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] ${
                          isDark ? "text-zinc-500" : "text-slate-400"
                        }`}
                      >
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    {item.comment && (
                      <p className="text-xs sm:text-sm leading-relaxed break-words">
                        {item.comment}
                      </p>
                    )}

                    {item.admin_reply && (
                      <div
                        className={`p-3 rounded-xl border text-xs sm:text-sm space-y-1 ${
                          isDark
                            ? "bg-indigo-500/15 border-indigo-500/30 text-indigo-100"
                            : "bg-indigo-50 border-indigo-200 text-indigo-950"
                        }`}
                      >
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{isAm ? "የSkillVolt ቡድን ምላሽ" : "SkillVolt Team Reply"}</span>
                        </div>
                        <p className="leading-relaxed break-words">{item.admin_reply}</p>
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>
          ) : submitted ? (
            <div className="space-y-4 text-center py-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold">
                  {isAm ? "ግብረመልስዎ ደርሷል!" : "Thank you for your feedback!"}
                </h3>
                <p
                  className={`text-xs sm:text-sm ${
                    isDark ? "text-zinc-400" : "text-slate-600"
                  }`}
                >
                  {isAm
                    ? "ቡድናችን ሲመልስልዎ እዚህ መልስ ማየት ይችላሉ።"
                    : "You can check back under 'My Feedback & Replies' anytime to see the team's response."}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTab("history")}
                  className={`px-4 py-2 rounded-xl border text-xs sm:text-sm font-medium transition ${
                    isDark
                      ? "border-[#2e2e2e] hover:bg-[#222222]"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {isAm ? "ምላሾችን ይመልከቱ" : "View my feedback"}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold transition"
                >
                  {isAm ? "ዝጋ" : "Done"}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {user && (
                <div
                  className={`text-xs px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                    isDark
                      ? "bg-[#1a1a1a] border-[#262626] text-zinc-300"
                      : "bg-slate-50 border-slate-200 text-slate-600"
                  }`}
                >
                  <span className="truncate">
                    {isAm ? "መለያ፡" : "Signed in as"}{" "}
                    <strong className={isDark ? "text-white" : "text-slate-900"}>
                      {user.full_name || user.email}
                    </strong>
                  </span>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider opacity-80">
                  {isAm ? "የግብረመልስ አይነት" : "Feedback Category"}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIES.map((item) => {
                    const Icon = item.icon;
                    const active = category === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCategory(item.id)}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium transition text-left ${
                          active
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : isDark
                              ? "bg-[#1a1a1a] border-[#2a2a2a] text-zinc-200 hover:bg-[#222222]"
                              : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          {isAm ? item.labelAm : item.labelEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider opacity-80">
                  {isAm ? "አጠቃላይ ተሞክሮ" : "Overall Experience"}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRating("helpful")}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs sm:text-sm font-medium transition ${
                      rating === "helpful"
                        ? isDark
                          ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-200"
                          : "bg-emerald-50 border-emerald-300 text-emerald-800"
                        : isDark
                          ? "bg-[#1a1a1a] border-[#2a2a2a] text-zinc-300 hover:bg-[#222222]"
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <ThumbsUp className="w-4 h-4" />
                    <span>{isAm ? "ጥሩ ነው" : "Helpful / Good"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRating("not_helpful")}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs sm:text-sm font-medium transition ${
                      rating === "not_helpful"
                        ? isDark
                          ? "bg-rose-500/20 border-rose-500/50 text-rose-200"
                          : "bg-rose-50 border-rose-300 text-rose-800"
                        : isDark
                          ? "bg-[#1a1a1a] border-[#2a2a2a] text-zinc-300 hover:bg-[#222222]"
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <ThumbsDown className="w-4 h-4" />
                    <span>{isAm ? "ማሻሻል ይፈልጋል" : "Needs Work"}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="platform-feedback-note"
                  className="block text-xs font-semibold uppercase tracking-wider opacity-80"
                >
                  {isAm ? "አስተያየትዎ" : "Your Feedback"}
                </label>
                <textarea
                  id="platform-feedback-note"
                  rows={4}
                  maxLength={1000}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder={
                    isAm
                      ? "ቋንቋ፣ የAI መልስ፣ አዲስ ርዕስ ወይም ስላጋጠመዎት ችግር ይጻፉ..."
                      : "Share what we can improve—language accuracy, new tech topics, audio speed, or any bug you spotted..."
                  }
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600 resize-y ${
                    isDark
                      ? "bg-[#1a1a1a] border-[#2e2e2e] text-white placeholder:text-zinc-500"
                      : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
                  }`}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl border flex items-start gap-2 text-xs ${
                    isDark
                      ? "bg-rose-500/15 border-rose-500/30 text-rose-200"
                      : "bg-rose-50 border-rose-200 text-rose-800"
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className={`px-4 py-2 rounded-xl border text-xs sm:text-sm font-medium transition ${
                    isDark
                      ? "border-[#2e2e2e] hover:bg-[#222222]"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {isAm ? "ሰርዝ" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isAm ? "በመላክ ላይ..." : "Sending..."}</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>{isAm ? "ግብረመልስ ላክ" : "Submit Feedback"}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
