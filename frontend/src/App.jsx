import React, { useEffect, useState } from "react";
import LandingPage from "./components/LandingPage";
import AboutPage from "./components/AboutPage";
import ContactPage from "./components/ContactPage";
import LearningInterface from "./components/LearningInterface";
import TopicsAndQuizzes from "./components/TopicsAndQuizzes";
import Dashboard from "./components/Dashboard";
import AdminPanel from "./components/AdminPanel";
import ThemeToggle from "./components/ThemeToggle";
import { api } from "./services/api";

// Map URL path <-> view name
const PATH_TO_VIEW = {
  "/": "landing",
  "/about": "about",
  "/contact": "contact",
  "/learn": "learn",
  "/topics": "topics",
  "/dashboard": "dashboard",
  "/admin": "admin",
};
const VIEW_TO_PATH = Object.fromEntries(
  Object.entries(PATH_TO_VIEW).map(([p, v]) => [v, p])
);

/** Resolve the initial view from the current browser URL. */
function viewFromPath(pathname) {
  const clean = pathname.replace(/\/$/, "") || "/";
  return PATH_TO_VIEW[clean] ?? null; // null = unknown → 404
}

function buildFallbackContactInfo() {
  const email = (import.meta.env.VITE_CONTACT_EMAIL || "").trim() || null;
  const phone = (import.meta.env.VITE_CONTACT_PHONE || "").trim() || null;
  const location = (import.meta.env.VITE_CONTACT_LOCATION || "").trim() || null;
  return { email, phone, location, social_links: [] };
}

export default function App() {
  const [view, setViewRaw] = useState(() => {
    const fromPath = viewFromPath(window.location.pathname);
    // If path is unknown we'll show 404; use "notfound" sentinel
    return fromPath ?? "notfound";
  });
  const [language, setLanguage] = useState("en");
  const [learningLevel, setLearningLevel] = useState("beginner");
  const [techTermMode, setTechTermMode] = useState("mixed");
  const [initialQuestion, setInitialQuestion] = useState("");
  const [resumeConversationId, setResumeConversationId] = useState(null);
  const [languages, setLanguages] = useState([]);
  const [contactInfo, setContactInfo] = useState(buildFallbackContactInfo);
  const [user, setUser] = useState(null);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("skillvolt_theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("theme-espresso", theme === "dark");
    try {
      localStorage.setItem("skillvolt_theme", theme);
    } catch {}
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

  const scrollToTarget = (sectionId) => {
    if (!sectionId) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 60);
  };

  // Sync view -> URL (with optional in-page section anchor)
  const setView = (nextView, sectionId = null) => {
    setViewRaw(nextView);
    const basePath = VIEW_TO_PATH[nextView] ?? "/";
    const fullTarget = sectionId ? `${basePath}#${sectionId}` : basePath;
    if (`${window.location.pathname}${window.location.hash}` !== fullTarget) {
      window.history.pushState({ view: nextView, sectionId }, "", fullTarget);
    }
    scrollToTarget(sectionId);
  };

  // Handle browser back/forward
  useEffect(() => {
    const onPop = (e) => {
      const v = e.state?.view ?? viewFromPath(window.location.pathname) ?? "notfound";
      setViewRaw(v);
      const hashId = window.location.hash ? window.location.hash.slice(1) : e.state?.sectionId;
      scrollToTarget(hashId || null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (window.location.hash) {
      scrollToTarget(window.location.hash.slice(1));
    }

    api
      .getLanguages()
      .then((res) => setLanguages(res.languages || []))
      .catch(() => {});

    api
      .getContactInfo()
      .then((info) => {
        if (!info) return;
        setContactInfo((prev) => ({
          email: info.email || prev.email,
          phone: info.phone || prev.phone,
          location: info.location || prev.location,
          social_links:
            Array.isArray(info.social_links) && info.social_links.length > 0
              ? info.social_links
              : prev.social_links,
        }));
      })
      .catch(() => {});

    if (localStorage.getItem("skillvolt_token")) {
      api
        .getMe()
        .then((me) => setUser(me))
        .catch(() => localStorage.removeItem("skillvolt_token"));
    }
  }, []);

  // Periodic session heartbeat while user is active on a visible tab
  useEffect(() => {
    if (!user) return undefined;
    api.heartbeatSession(language);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        api.heartbeatSession(language);
      }
    }, 60000);
    return () => clearInterval(interval);
  }, [user, language]);

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    api.trackEvent("LanguageChanged", "language_selector", nextLang);
  };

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

  if (view === "notfound") {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-700 relative px-4 text-center">
        <div className="absolute top-4 right-4">
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
        <div className="text-6xl font-extrabold text-emerald-600 mb-4">404</div>
        <h1 className="text-2xl font-bold mb-2 text-slate-900">Page Not Found</h1>
        <p className="text-slate-500 mb-6">
          The page you're looking for doesn't exist.
        </p>
        <button
          type="button"
          onClick={() => setView("landing")}
          className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white font-medium hover:bg-emerald-700 transition"
        >
          Go Home
        </button>
      </div>
    );
  }

  if (view === "admin") {
    return (
      <AdminPanel
        language={language}
        onBackHome={() => setView("landing")}
        theme={theme}
        onToggleTheme={toggleTheme}
        user={user}
        onUserChange={setUser}
      />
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
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  if (view === "about") {
    return (
      <AboutPage
        language={language}
        onLanguageChange={handleLanguageChange}
        languages={languages}
        onNavigate={setView}
        onStartLearning={handleStartLearning}
        user={user}
        theme={theme}
        onToggleTheme={toggleTheme}
        contactInfo={contactInfo}
      />
    );
  }

  if (view === "contact") {
    return (
      <ContactPage
        language={language}
        onLanguageChange={handleLanguageChange}
        languages={languages}
        onNavigate={setView}
        onStartLearning={handleStartLearning}
        user={user}
        theme={theme}
        onToggleTheme={toggleTheme}
        contactInfo={contactInfo}
      />
    );
  }

  if (view === "topics") {
    return (
      <TopicsAndQuizzes
        language={language}
        onLanguageChange={handleLanguageChange}
        languages={languages}
        onBackHome={() => setView("landing")}
        onAskTopicQuestion={handleStartLearning}
        onNavigate={setView}
        user={user}
        contactInfo={contactInfo}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  if (view === "learn") {
    return (
      <LearningInterface
        language={language}
        onLanguageChange={handleLanguageChange}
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
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <LandingPage
      language={language}
      onLanguageChange={handleLanguageChange}
      onStartLearning={handleStartLearning}
      onNavigate={setView}
      onOpenTopics={() => setView("topics")}
      onOpenDashboard={() => setView("dashboard")}
      onOpenAdmin={() => setView("admin")}
      languages={languages}
      contactInfo={contactInfo}
      user={user}
      theme={theme}
      onToggleTheme={toggleTheme}
    />
  );
}
