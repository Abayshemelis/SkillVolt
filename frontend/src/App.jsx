import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Loader2, Zap } from "lucide-react";
import LandingPage from "./components/LandingPage";
import ThemeToggle from "./components/ThemeToggle";
import { api, setUnauthorizedHandler } from "./services/api";

const AboutPage = lazy(() => import("./components/AboutPage"));
const FeaturesPage = lazy(() => import("./components/FeaturesPage"));
const ContactPage = lazy(() => import("./components/ContactPage"));
const LoginPage = lazy(() => import("./components/LoginPage"));
const LearningInterface = lazy(() => import("./components/LearningInterface"));
const TopicsAndQuizzes = lazy(() => import("./components/TopicsAndQuizzes"));
const Dashboard = lazy(() => import("./components/Dashboard"));
const AdminPanel = lazy(() => import("./components/AdminPanel"));
const FeedbackModal = lazy(() => import("./components/FeedbackModal"));

// Map URL path <-> view name
const PATH_TO_VIEW = {
  "/": "landing",
  "/about": "about",
  "/features": "features",
  "/contact": "contact",
  "/login": "login",
  "/learn": "learn",
  "/topics": "topics",
  "/dashboard": "dashboard",
  "/admin": "admin",
};
const VIEW_TO_PATH = Object.fromEntries(
  Object.entries(PATH_TO_VIEW).map(([p, v]) => [v, p])
);
const PROTECTED_VIEWS = new Set(["learn", "topics", "dashboard", "admin"]);
const PUBLIC_SEO_META = {
  landing: {
    title: "SkillVolt — Multilingual AI-Powered Technology Learning",
    description:
      "Learn technology clearly in Amharic, English, Afaan Oromo, Tigrinya, Somali, and Sidama through text, voice, and screenshots with SkillVolt.",
  },
  about: {
    title: "About SkillVolt — Multilingual AI Tech Learning Platform",
    description:
      "Discover SkillVolt's mission to remove language barriers in technology education with accessible, interactive AI tutoring and Ethiopian language support.",
  },
  features: {
    title: "SkillVolt Features — AI Tutor, Voice Input, TTS & Screenshot Help",
    description:
      "Explore SkillVolt features: adaptive Beginner-to-Advanced AI explanations, voice input, read-aloud audio playback, screenshot analysis, quizzes, and 6-language support.",
  },
  contact: {
    title: "Contact SkillVolt — Team Support & Feedback",
    description:
      "Contact the SkillVolt team for learning support, language feedback, accessibility questions, or educational partnerships.",
  },
};
const PRIVATE_TITLES = {
  login: "Sign In — SkillVolt",
  learn: "AI Tech Tutor — SkillVolt",
  topics: "Topics & Quizzes — SkillVolt",
  dashboard: "Learning Dashboard — SkillVolt",
  admin: "Admin Workspace — SkillVolt",
  notfound: "Page Not Found — SkillVolt",
};
const ALLOWED_NEXT_PATHS = new Set([
  "/",
  "/learn",
  "/topics",
  "/dashboard",
  "/admin",
  "/about",
  "/features",
  "/contact",
]);
const PENDING_QUESTION_KEY = "skillvolt_pending_question";
const PENDING_FEEDBACK_KEY = "skillvolt_pending_feedback";

/** Resolve the initial view from the current browser URL. */
function viewFromPath(pathname) {
  const clean = (pathname || "/").replace(/\/$/, "") || "/";
  return PATH_TO_VIEW[clean] ?? null; // null = unknown -> 404
}

function sanitizeNextPath(rawNext, fallback = "/dashboard") {
  if (!rawNext || typeof rawNext !== "string") return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  const pathOnly = trimmed.split("?")[0].split("#")[0].replace(/\/$/, "") || "/";
  return ALLOWED_NEXT_PATHS.has(pathOnly) ? trimmed : fallback;
}

function readLoginQuery() {
  try {
    const params = new URLSearchParams(window.location.search);
    return {
      next: sanitizeNextPath(params.get("next"), "/dashboard"),
      error: params.get("error") || "",
      reason: params.get("reason") || "",
    };
  } catch {
    return { next: "/dashboard", error: "", reason: "" };
  }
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
    return fromPath ?? "notfound";
  });
  const [loginMeta, setLoginMeta] = useState(() => readLoginQuery());
  const [language, setLanguage] = useState("en");
  const [learningLevel, setLearningLevel] = useState("beginner");
  const [techTermMode, setTechTermMode] = useState("mixed");
  const [initialQuestion, setInitialQuestion] = useState("");
  const [resumeConversationId, setResumeConversationId] = useState(null);
  const [languages, setLanguages] = useState([]);
  const [contactInfo, setContactInfo] = useState(buildFallbackContactInfo);
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [adminTab, setAdminTab] = useState("analytics");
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

  // Synchronize per-route SEO metadata (index public pages only; noindex private/auth/404 views)
  useEffect(() => {
    const publicMeta = PUBLIC_SEO_META[view];
    const isPublicIndexable = Boolean(publicMeta);

    document.title = publicMeta
      ? publicMeta.title
      : PRIVATE_TITLES[view] || "SkillVolt";

    let robotsTag = document.querySelector('meta[name="robots"]');
    if (!robotsTag) {
      robotsTag = document.createElement("meta");
      robotsTag.setAttribute("name", "robots");
      document.head.appendChild(robotsTag);
    }
    robotsTag.setAttribute(
      "content",
      isPublicIndexable ? "index, follow" : "noindex, nofollow, noarchive"
    );

    let descTag = document.querySelector('meta[name="description"]');
    if (publicMeta) {
      if (!descTag) {
        descTag = document.createElement("meta");
        descTag.setAttribute("name", "description");
        document.head.appendChild(descTag);
      }
      descTag.setAttribute("content", publicMeta.description);
    }

    let canonicalTag = document.querySelector('link[rel="canonical"]');
    const canonicalPath = VIEW_TO_PATH[view] || "/";
    const canonicalHref = `${window.location.origin}${canonicalPath}`;
    if (isPublicIndexable) {
      if (!canonicalTag) {
        canonicalTag = document.createElement("link");
        canonicalTag.setAttribute("rel", "canonical");
        document.head.appendChild(canonicalTag);
      }
      canonicalTag.setAttribute("href", canonicalHref);
    } else if (canonicalTag) {
      canonicalTag.remove();
    }

    const syncMetaProperty = (attr, key, value) => {
      let tag = document.querySelector(`meta[${attr}="${key}"]`);
      if (isPublicIndexable && value) {
        if (!tag) {
          tag = document.createElement("meta");
          tag.setAttribute(attr, key);
          document.head.appendChild(tag);
        }
        tag.setAttribute("content", value);
      } else if (tag) {
        tag.remove();
      }
    };
    syncMetaProperty("property", "og:title", publicMeta?.title);
    syncMetaProperty("property", "og:description", publicMeta?.description);
    syncMetaProperty("property", "og:url", canonicalHref);
    syncMetaProperty("name", "twitter:title", publicMeta?.title);
    syncMetaProperty("name", "twitter:description", publicMeta?.description);
  }, [view]);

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

  const navigateToLogin = useCallback(
    (intendedPath = "/dashboard", { reason = "", error = "", replace = false } = {}) => {
      const safeNext = sanitizeNextPath(intendedPath, "/dashboard");
      const params = new URLSearchParams({ next: safeNext });
      if (reason) params.set("reason", reason);
      if (error) params.set("error", error);
      const loginUrl = `/login?${params.toString()}`;
      setLoginMeta({ next: safeNext, reason, error });
      setViewRaw("login");
      if (replace) {
        window.history.replaceState({ view: "login" }, "", loginUrl);
      } else if (`${window.location.pathname}${window.location.search}` !== loginUrl) {
        window.history.pushState({ view: "login" }, "", loginUrl);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    []
  );

  // Sync view -> URL (preserving intended destination on protected views when logged out)
  const setView = useCallback(
    (nextView, sectionId = null) => {
      const targetPath = VIEW_TO_PATH[nextView] ?? "/";
      if (PROTECTED_VIEWS.has(nextView) && !user) {
        navigateToLogin(targetPath);
        return;
      }
      if (nextView === "login") {
        if (user) {
          const fallbackView = user.role === "admin" ? "admin" : "dashboard";
          const fallbackPath = fallbackView === "admin" ? "/admin" : "/dashboard";
          setViewRaw(fallbackView);
          window.history.replaceState({ view: fallbackView }, "", fallbackPath);
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        navigateToLogin("/dashboard");
        return;
      }
      setViewRaw(nextView);
      const fullTarget = sectionId ? `${targetPath}#${sectionId}` : targetPath;
      if (`${window.location.pathname}${window.location.hash}` !== fullTarget) {
        window.history.pushState({ view: nextView, sectionId }, "", fullTarget);
      }
      scrollToTarget(sectionId);
    },
    [user, navigateToLogin]
  );

  // Register global 401 session-expiry redirect handler
  useEffect(() => {
    setUnauthorizedHandler((failedPath) => {
      setUser(null);
      const currentView = viewFromPath(window.location.pathname);
      const intended =
        currentView && PROTECTED_VIEWS.has(currentView)
          ? window.location.pathname
          : failedPath?.startsWith("/admin")
            ? "/admin"
            : "/dashboard";
      navigateToLogin(intended, { reason: "expired", replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigateToLogin]);

  // Handle browser back/forward while enforcing route guards cleanly
  useEffect(() => {
    const onPop = (e) => {
      const urlView = viewFromPath(window.location.pathname);
      const nextView = e.state?.view ?? urlView ?? "notfound";
      if (nextView === "login") {
        if (user) {
          const fallbackView = user.role === "admin" ? "admin" : "dashboard";
          const fallbackPath = fallbackView === "admin" ? "/admin" : "/dashboard";
          setViewRaw(fallbackView);
          window.history.replaceState({ view: fallbackView }, "", fallbackPath);
          return;
        }
        setLoginMeta(readLoginQuery());
        setViewRaw("login");
        return;
      }
      if (PROTECTED_VIEWS.has(nextView) && authChecked && !user) {
        navigateToLogin(VIEW_TO_PATH[nextView] || "/dashboard", { replace: true });
        return;
      }
      setViewRaw(nextView);
      const hashId = window.location.hash ? window.location.hash.slice(1) : e.state?.sectionId;
      scrollToTarget(hashId || null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [user, authChecked, navigateToLogin]);

  // Startup initialization: restore cookie session, languages, and contact info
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

    let cancelled = false;
    api
      .getSession()
      .then((session) => {
        if (cancelled) return;
        if (session?.authenticated && session?.user) {
          setUser(session.user);
          // Restore any pending sample question triggered before Google redirect
          try {
            const rawPending = sessionStorage.getItem(PENDING_QUESTION_KEY);
            if (rawPending) {
              sessionStorage.removeItem(PENDING_QUESTION_KEY);
              const parsed = JSON.parse(rawPending);
              if (parsed?.lang) setLanguage(parsed.lang);
              if (parsed?.question) setInitialQuestion(parsed.question);
            }
            if (sessionStorage.getItem(PENDING_FEEDBACK_KEY) === "1") {
              sessionStorage.removeItem(PENDING_FEEDBACK_KEY);
              setFeedbackOpen(true);
            }
          } catch {}
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecked(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Load saved preferences whenever user becomes authenticated
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    api
      .getPreferences()
      .then((prefs) => {
        if (!active || !prefs) return;
        if (prefs.language_code) setLanguage(prefs.language_code);
        if (prefs.learning_level) setLearningLevel(prefs.learning_level);
        if (prefs.technical_term_mode) setTechTermMode(prefs.technical_term_mode);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  // Enforce auth guard once startup session check finishes
  useEffect(() => {
    if (!authChecked) return;
    if (PROTECTED_VIEWS.has(view) && !user) {
      navigateToLogin(VIEW_TO_PATH[view] || "/dashboard", { replace: true });
      return;
    }
    if (view === "login" && user && !loginMeta.error) {
      const targetView = viewFromPath(loginMeta.next) || "dashboard";
      const safeView =
        targetView === "login"
          ? user.role === "admin"
            ? "admin"
            : "dashboard"
          : user.role === "admin" && targetView === "dashboard"
            ? "admin"
            : targetView;
      const safePath = VIEW_TO_PATH[safeView] || "/dashboard";
      setViewRaw(safeView);
      window.history.replaceState({ view: safeView }, "", safePath);
    }
  }, [authChecked, view, user, loginMeta, navigateToLogin]);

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
    if (user) {
      api.trackEvent("LanguageChanged", "language_selector", nextLang);
    }
  };

  const handleStartLearning = (question = "", langOverride = null) => {
    if (langOverride) {
      setLanguage(langOverride);
    }
    if (!user) {
      if (question || langOverride) {
        try {
          sessionStorage.setItem(
            PENDING_QUESTION_KEY,
            JSON.stringify({ question: question || "", lang: langOverride || language })
          );
        } catch {}
      }
      navigateToLogin("/learn");
      return;
    }
    if (question) {
      setInitialQuestion(question);
    }
    setResumeConversationId(null);
    setView("learn");
  };

  const handleResumeConversation = (conversationId) => {
    if (!user) {
      navigateToLogin("/learn");
      return;
    }
    setResumeConversationId(conversationId);
    setInitialQuestion("");
    setView("learn");
  };

  const openAdminSection = useCallback(
    (sectionId = "analytics") => {
      setAdminTab(sectionId);
      setView("admin");
    },
    [setView]
  );

  const handleOpenFeedback = () => {
    if (!user) {
      try {
        sessionStorage.setItem(PENDING_FEEDBACK_KEY, "1");
      } catch {}
      const targetNext =
        view === "login"
          ? loginMeta.next || "/dashboard"
          : VIEW_TO_PATH[view] || "/";
      navigateToLogin(targetNext);
      return;
    }
    if (user.role === "admin") {
      openAdminSection("feedback");
      return;
    }
    setFeedbackOpen(true);
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setFeedbackOpen(false);
    setInitialQuestion("");
    setResumeConversationId(null);
    try {
      sessionStorage.removeItem(PENDING_QUESTION_KEY);
      sessionStorage.removeItem(PENDING_FEEDBACK_KEY);
    } catch {}
    navigateToLogin("/dashboard", { replace: true });
  };

  // Show neutral verifying screen while restoring cookie session on protected URLs
  if (PROTECTED_VIEWS.has(view) && !authChecked) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-[#0F172A] px-4">
        <div className="w-11 h-11 rounded-2xl bg-[#4F46E5] text-white flex items-center justify-center mb-4 shadow-sm">
          <Zap className="w-5 h-5" />
        </div>
        <div className="inline-flex items-center gap-2 text-sm font-medium text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
          <span>Verifying your SkillVolt session...</span>
        </div>
      </div>
    );
  }

  const routeFallback = (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white text-[#0F172A] px-4">
      <div className="w-11 h-11 rounded-2xl bg-[#4F46E5] text-white flex items-center justify-center mb-4 shadow-sm">
        <Zap className="w-5 h-5" />
      </div>
      <div className="inline-flex items-center gap-2 text-sm font-medium text-slate-600">
        <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
        <span>Loading SkillVolt...</span>
      </div>
    </div>
  );

  const feedbackModal =
    user && feedbackOpen ? (
      <Suspense fallback={null}>
        <FeedbackModal
          open={feedbackOpen}
          onClose={() => setFeedbackOpen(false)}
          language={language}
          theme={theme}
          user={user}
        />
      </Suspense>
    ) : null;

  const renderActivePage = () => {
    // Protected route fallback guard — render LoginPage immediately if not authenticated
    if ((PROTECTED_VIEWS.has(view) && !user) || view === "login") {
      const query = view === "login" ? loginMeta : { next: VIEW_TO_PATH[view] || "/dashboard", error: "", reason: "" };
      return (
        <Suspense fallback={routeFallback}>
          <LoginPage
            language={language}
            onLanguageChange={handleLanguageChange}
            languages={languages}
            onNavigate={setView}
            nextPath={query.next}
            authError={query.error}
            reason={query.reason}
            user={user}
            theme={theme}
            onToggleTheme={toggleTheme}
            contactInfo={contactInfo}
            onOpenFeedback={handleOpenFeedback}
            onOpenAdminSection={openAdminSection}
          />
        </Suspense>
      );
    }

    if (view === "notfound") {
      return (
        <div className="h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-700 relative px-4 text-center">
          <div className="absolute top-4 right-4">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </div>
          <div className="text-6xl font-extrabold text-indigo-600 mb-4">404</div>
          <h1 className="text-2xl font-bold mb-2 text-slate-900">Page Not Found</h1>
          <p className="text-slate-500 mb-6">
            The page you're looking for doesn't exist.
          </p>
          <button
            type="button"
            onClick={() => setView("landing")}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-medium hover:bg-indigo-700 transition"
          >
            Go Home
          </button>
        </div>
      );
    }

    if (view === "admin") {
      return (
        <Suspense fallback={routeFallback}>
          <AdminPanel
            language={language}
            onBackHome={() => setView("landing")}
            onOpenDashboard={() => setView("dashboard")}
            onLogout={handleLogout}
            theme={theme}
            onToggleTheme={toggleTheme}
            user={user}
            initialTab={adminTab}
            onTabChange={setAdminTab}
          />
        </Suspense>
      );
    }

    if (view === "dashboard") {
      return (
        <Suspense fallback={routeFallback}>
          <Dashboard
            language={language}
            onBackHome={() => setView("landing")}
            onOpenLearn={handleStartLearning}
            onOpenTopics={() => setView("topics")}
            onOpenAdmin={(sectionId) => openAdminSection(sectionId || "analytics")}
            onResumeConversation={handleResumeConversation}
            onLogout={handleLogout}
            user={user}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        </Suspense>
      );
    }

    if (view === "about") {
      return (
        <Suspense fallback={routeFallback}>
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
            onOpenFeedback={handleOpenFeedback}
            onOpenAdminSection={openAdminSection}
          />
        </Suspense>
      );
    }

    if (view === "features") {
      return (
        <Suspense fallback={routeFallback}>
          <FeaturesPage
            language={language}
            onLanguageChange={handleLanguageChange}
            languages={languages}
            onNavigate={setView}
            onStartLearning={handleStartLearning}
            user={user}
            theme={theme}
            onToggleTheme={toggleTheme}
            contactInfo={contactInfo}
            onOpenFeedback={handleOpenFeedback}
            onOpenAdminSection={openAdminSection}
          />
        </Suspense>
      );
    }

    if (view === "contact") {
      return (
        <Suspense fallback={routeFallback}>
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
            onOpenFeedback={handleOpenFeedback}
            onOpenAdminSection={openAdminSection}
          />
        </Suspense>
      );
    }

    if (view === "topics") {
      return (
        <Suspense fallback={routeFallback}>
          <TopicsAndQuizzes
            language={language}
            onLanguageChange={handleLanguageChange}
            languages={languages}
            onBackHome={() => setView("landing")}
            onAskTopicQuestion={handleStartLearning}
            onOpenFeedback={handleOpenFeedback}
            onOpenAdminSection={openAdminSection}
            onNavigate={setView}
            user={user}
            contactInfo={contactInfo}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        </Suspense>
      );
    }

    if (view === "learn") {
      return (
        <Suspense fallback={routeFallback}>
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
            onOpenAdmin={() => openAdminSection("analytics")}
            onOpenFeedback={handleOpenFeedback}
            onLogout={handleLogout}
            user={user}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        </Suspense>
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
        onOpenAdmin={() => openAdminSection("analytics")}
        onOpenAdminSection={openAdminSection}
        languages={languages}
        contactInfo={contactInfo}
        user={user}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenFeedback={handleOpenFeedback}
      />
    );
  };

  return (
    <>
      {renderActivePage()}
      {feedbackModal}
    </>
  );
}
