import React, { useEffect, useState } from "react";
import LandingPage from "./components/LandingPage";
import LearningInterface from "./components/LearningInterface";
import TopicsAndQuizzes from "./components/TopicsAndQuizzes";
import Dashboard from "./components/Dashboard";
import AdminPanel from "./components/AdminPanel";
import { api } from "./services/api";

export default function App() {
  const [view, setView] = useState("landing"); // landing | learn | topics | dashboard | admin
  const [language, setLanguage] = useState("en");
  const [learningLevel, setLearningLevel] = useState("beginner");
  const [techTermMode, setTechTermMode] = useState("mixed");
  const [initialQuestion, setInitialQuestion] = useState("");
  const [resumeConversationId, setResumeConversationId] = useState(null);
  const [languages, setLanguages] = useState([]);
  const [user, setUser] = useState(null);

  useEffect(() => {
    api
      .getLanguages()
      .then((res) => setLanguages(res.languages || []))
      .catch(() => {});

    if (localStorage.getItem("skillvolt_token")) {
      api
        .getMe()
        .then((me) => setUser(me))
        .catch(() => localStorage.removeItem("skillvolt_token"));
    }
  }, []);

  const handleStartLearning = (question = "", langOverride = null) => {
    if (langOverride) {
      setLanguage(langOverride);
    }
    if (question) {
      setInitialQuestion(question);
    }
    setResumeConversationId(null);
    setView("learn");
  };

  const handleResumeConversation = (conversationId) => {
    setResumeConversationId(conversationId);
    setInitialQuestion("");
    setView("learn");
  };

  if (view === "admin") {
    return (
      <AdminPanel language={language} onBackHome={() => setView("landing")} />
    );
  }

  if (view === "dashboard") {
    return (
      <Dashboard
        language={language}
        onBackHome={() => setView("landing")}
        onOpenLearn={handleStartLearning}
        onOpenTopics={() => setView("topics")}
        onResumeConversation={handleResumeConversation}
      />
    );
  }

  if (view === "topics") {
    return (
      <TopicsAndQuizzes
        language={language}
        onBackHome={() => setView("landing")}
        onAskTopicQuestion={handleStartLearning}
      />
    );
  }

  if (view === "learn") {
    return (
      <LearningInterface
        language={language}
        onLanguageChange={setLanguage}
        learningLevel={learningLevel}
        onLearningLevelChange={setLearningLevel}
        techTermMode={techTermMode}
        onTechTermModeChange={setTechTermMode}
        initialQuestion={initialQuestion}
        onClearInitialQuestion={() => setInitialQuestion("")}
        languages={languages}
        resumeConversationId={resumeConversationId}
        onClearResumeConversation={() => setResumeConversationId(null)}
        onBackHome={() => setView("landing")}
        onOpenTopics={() => setView("topics")}
        onOpenDashboard={() => setView("dashboard")}
        onOpenAdmin={() => setView("admin")}
        user={user}
        onUserChange={setUser}
      />
    );
  }

  return (
    <LandingPage
      language={language}
      onLanguageChange={setLanguage}
      onStartLearning={handleStartLearning}
      onOpenTopics={() => setView("topics")}
      onOpenDashboard={() => setView("dashboard")}
      onOpenAdmin={() => setView("admin")}
      languages={languages}
      user={user}
    />
  );
}
