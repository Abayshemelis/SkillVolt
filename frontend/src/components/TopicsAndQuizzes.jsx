import React, { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, CheckCircle2, ExternalLink, HelpCircle, MessageSquare } from "lucide-react";
import { api } from "../services/api";
import Footer from "./Footer";
import ThemeToggle from "./ThemeToggle";

export default function TopicsAndQuizzes({
  language,
  onBackHome,
  onAskTopicQuestion,
  onNavigate,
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
      if (res.correct && quiz?.topic_id && localStorage.getItem("skillvolt_token")) {
        api.updateProgress(quiz.topic_id, "completed").catch(() => {});
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-emerald-700 shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          {isAm ? "ወደ ዋናው ገጽ ተመለስ" : "Back to Home"}
        </button>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-bold text-slate-900 text-sm sm:text-base truncate">
            {isAm ? "የትምህርት ርዕሶች እና ፈተናዎች" : "Learning Topics & Practice Quizzes"}
          </span>
          {onToggleTheme && (
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          )}
        </div>
      </header>

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-12">
        <section>
          <div className="flex items-center gap-2 mb-5">
            <BookOpen className="w-5 h-5 text-emerald-600" />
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
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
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
                      {topic.resources.map((r) => (
                        <a
                          key={r.source_url}
                          href={r.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline"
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
                  className="mt-4 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 py-2 px-3.5 rounded-xl transition"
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
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-sm transition ${
                          answers[quiz.id] === opt
                            ? "border-emerald-500 bg-emerald-50/50"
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
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleSubmitQuiz(quiz.id)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition"
                    >
                      {isAm ? "መልስ አረጋግጥ" : "Check Answer"}
                    </button>

                    {res && (
                      <div
                        className={`flex items-center gap-2 text-sm font-medium ${
                          res.correct ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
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
        contactInfo={contactInfo}
      />
    </div>
  );
}

