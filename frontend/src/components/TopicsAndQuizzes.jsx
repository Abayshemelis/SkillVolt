import React, { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, ExternalLink, HelpCircle, MessageSquare, ThumbsUp } from "lucide-react";
import { api } from "../services/api";
import Footer from "./Footer";
import PublicNavbar from "./PublicNavbar";

function safeExternalHref(url) {
  const clean = String(url || "").trim();
  return clean.startsWith("https://") || clean.startsWith("http://") ? clean : "#";
}

export default function TopicsAndQuizzes({
  language,
  onLanguageChange,
  languages = [],
  onBackHome,
  onAskTopicQuestion,
  onOpenFeedback,
  onOpenAdminSection = null,
  onNavigate,
  user = null,
  contactInfo = null,
  theme = "light",
  onToggleTheme,
}) {
  const isAm = language === "am";
  const [topics, setTopics] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState({});

  useEffect(() => {
    api.getTopics().then((res) => setTopics(res.topics || [])).catch(() => {});
    api.getQuizzes().then((res) => setQuizzes(res.quizzes || [])).catch(() => {});
    api.trackEvent("CourseOpened", "courses", language);
  }, []);

  const handleSubmitQuiz = async (quizId) => {
    const selected = answers[quizId];
    if (!selected) return;
    try {
      const res = await api.submitQuizAttempt(quizId, selected);
      setResults((prev) => ({ ...prev, [quizId]: res }));
      const quiz = quizzes.find((q) => q.id === quizId);
      if (res.correct && quiz?.topic_id && user) {
        api.updateProgress(quiz.topic_id, "completed").catch(() => {});
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 overflow-x-hidden">
      <PublicNavbar
        activeView="topics"
        fullWidth
        language={language}
        onLanguageChange={onLanguageChange}
        languages={languages}
        onNavigate={
          onNavigate ||
          ((view) => {
            if (view === "landing") onBackHome?.();
          })
        }
        onStartLearning={() => onAskTopicQuestion?.("", language)}
        onOpenAdminSection={onOpenAdminSection}
        user={user}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-10 sm:space-y-12">
        <section>
          <div className="flex items-center gap-2 mb-5">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            <h2 className="text-xl font-bold text-slate-900">
              {isAm ? "የቴክኖሎጂ ርዕሶች" : "Technology Learning Topics"}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {topics.map((topic) => (
              <div
                key={topic.id}
                className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                    {topic.category}
                  </span>
                  <h3 className="mt-2.5 font-bold text-lg text-slate-900">
                    {isAm ? topic.title_am : topic.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600">
                    {isAm ? topic.description_am : topic.description}
                  </p>

                  {topic.resources?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {topic.resources
                        .filter((r) => safeExternalHref(r.source_url) !== "#")
                        .map((r) => (
                          <a
                            key={r.source_url}
                            href={safeExternalHref(r.source_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            {r.title}
                          </a>
                        ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    api.trackEvent("LessonOpened", "lessons", language, {
                      topic_id: topic.id,
                    });
                    onAskTopicQuestion(
                      isAm ? topic.sample_question_am : topic.sample_question,
                      language
                    );
                  }}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 py-2 px-3.5 rounded-xl transition"
                >
                  <MessageSquare className="w-4 h-4" />
                  {isAm ? "በAI መምህር ተማር" : "Learn with AI Tutor"}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="flex items-center gap-2 mb-5">
            <HelpCircle className="w-5 h-5 text-amber-600" />
            <h2 className="text-xl font-bold text-slate-900">
              {isAm ? "የልምምድ ጥያቄዎች" : "Practice Quizzes"}
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {quizzes.map((quiz) => {
              const res = results[quiz.id];
              return (
                <div
                  key={quiz.id}
                  className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs"
                >
                  <h3 className="font-semibold text-slate-900">
                    {isAm ? quiz.question_am : quiz.question}
                  </h3>
                  <div className="mt-3 space-y-2">
                    {quiz.options.map((opt) => (
                      <label
                        key={opt}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer text-sm transition ${
                          answers[quiz.id] === opt
                            ? "border-indigo-500 bg-indigo-50/50"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name={quiz.id}
                          value={opt}
                          checked={answers[quiz.id] === opt}
                          onChange={() =>
                            setAnswers((prev) => ({ ...prev, [quiz.id]: opt }))
                          }
                          className="mt-1 shrink-0"
                        />
                        <span className="min-w-0 break-words">{opt}</span>
                      </label>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleSubmitQuiz(quiz.id)}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition"
                    >
                      {isAm ? "መልስ አረጋግጥ" : "Check Answer"}
                    </button>

                    {res && (
                      <div
                        className={`flex items-start gap-2 text-sm font-medium min-w-0 ${
                          res.correct ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span className="break-words">
                          {res.correct
                            ? "Correct! "
                            : `Not quite (Answer: ${res.correct_answer}). `}
                          {res.explanation}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {user && onOpenFeedback && (
          <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {isAm ? "አዲስ ርዕስ ይጠይቁ ወይም ግብረመልስ ይስጡ" : "Request a Topic or Share Learning Feedback"}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                {isAm
                  ? "ተጨማሪ የቴክኖሎጂ ርዕሶች፣ ጥያቄዎች ወይም የቋንቋ ማሻሻያ ሀሳብ ካለዎት ያካፍሉን።"
                  : "Want more technology lessons, language improvements, or quiz topics? Tell the SkillVolt team directly."}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenFeedback}
              className="shrink-0 inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition"
            >
              <ThumbsUp className="w-4 h-4" />
              <span>{isAm ? "ግብረመልስ ስጥ" : "Send Feedback"}</span>
            </button>
          </section>
        )}
      </main>

      <Footer
        fullWidth
        language={language}
        onNavigate={
          onNavigate ||
          ((view) => {
            if (view === "landing") onBackHome?.();
          })
        }
        onStartLearning={() => onAskTopicQuestion?.("", language)}
        onOpenFeedback={onOpenFeedback}
        onOpenAdminSection={onOpenAdminSection}
        user={user}
        contactInfo={contactInfo}
      />
    </div>
  );
}

