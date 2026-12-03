import React, { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Globe,
  Home,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Shield,
  ThumbsDown,
  ThumbsUp,
  Users,
  X,
} from "lucide-react";
import { api } from "../services/api";
import AnalyticsDashboard from "./AnalyticsDashboard";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";

const FEEDBACK_CATEGORY_LABELS = {
  ai_answer: "AI Answer",
  language_quality: "Language Quality",
  topic_request: "Topic Request",
  bug_report: "Bug Report",
  suggestion: "Suggestion",
};

function safeExternalHref(url) {
  const clean = String(url || "").trim();
  return clean.startsWith("https://") || clean.startsWith("http://") ? clean : "#";
}

function getInitials(email = "") {
  const local = String(email).split("@")[0] || "U";
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

const FOOTPRINT_LABELS = {
  users: { en: "Registered Accounts", am: "የተመዘገቡ መለያዎች" },
  conversations: { en: "Tutor Conversations", am: "የውይይት ክፍለ ጊዜዎች" },
  messages: { en: "Tutor Messages", am: "መልዕክቶች" },
  learning_progress_records: { en: "Lesson Records", am: "የትምህርት መዝገቦች" },
  quiz_attempts: { en: "Quiz Attempts", am: "የጥያቄ ሙከራዎች" },
  feedback_records: { en: "Learner Feedback", am: "ግብረመልሶች" },
  educational_resources: { en: "Curated Resources", am: "መርጃዎች" },
  active_languages: { en: "Enabled Languages", am: "ንቁ ቋንቋዎች" },
};

export default function AdminPanel({
  language,
  onBackHome,
  onOpenDashboard = null,
  onLogout,
  theme = "light",
  onToggleTheme,
  user = null,
  initialTab = "analytics",
  onTabChange = null,
}) {
  const isAm = language === "am";
  const isDark = theme === "dark";
  const [tab, setTab] = useState(initialTab || "analytics");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [monitoring, setMonitoring] = useState(null);
  const [users, setUsers] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [resources, setResources] = useState([]);
  const [contactMessages, setContactMessages] = useState([]);
  const [contactCounts, setContactCounts] = useState({ total: 0, new: 0, read: 0, resolved: 0 });
  const [contactFilter, setContactFilter] = useState("all");
  const [feedbackItems, setFeedbackItems] = useState([]);
  const [feedbackCounts, setFeedbackCounts] = useState({ total: 0, helpful: 0, not_helpful: 0, new: 0, reviewed: 0, ai_answer: 0, general: 0 });
  const [feedbackFilter, setFeedbackFilter] = useState("all");
  const [busyItemId, setBusyItemId] = useState(null);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [contactReplyDrafts, setContactReplyDrafts] = useState({});
  const [testingAlerts, setTestingAlerts] = useState(false);
  const [alertTestResult, setAlertTestResult] = useState(null);
  const [newResource, setNewResource] = useState({
    topic_id: "computer-fundamentals",
    title: "",
    source_url: "",
  });

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const selectTab = (nextTab) => {
    setTab(nextTab);
    onTabChange?.(nextTab);
  };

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

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const [mon, userRes, langRes, resourceRes, msgRes, fbRes] = await Promise.all([
        api.adminMonitoring(),
        api.adminUsers(),
        api.adminLanguages(),
        api.adminResources(),
        api.adminContactMessages(),
        api.adminFeedback(),
      ]);
      setMonitoring(mon);
      setUsers(userRes.users || []);
      setLanguages(langRes.languages || []);
      setResources(resourceRes.resources || []);
      setContactMessages(msgRes.messages || []);
      setContactCounts(msgRes.counts || { total: 0, new: 0, read: 0, resolved: 0 });
      setFeedbackItems(fbRes.feedback || []);
      setFeedbackCounts(fbRes.counts || { total: 0, helpful: 0, not_helpful: 0, new: 0, reviewed: 0, ai_answer: 0, general: 0 });
    } catch (err) {
      setError(err.message || "Could not load workspace data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === "admin") {
      loadAll();
    }
  }, [user]);

  const handleSignOut = async () => {
    if (onLogout) {
      await onLogout();
    } else {
      await api.logout();
      window.location.assign("/login");
    }
  };

  const toggleUser = async (targetUser, field, value) => {
    try {
      await api.adminUpdateUser(targetUser.id, { [field]: value });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleLanguage = async (code, isActive) => {
    try {
      await api.adminUpdateLanguage(code, isActive);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const createResource = async (e) => {
    e.preventDefault();
    try {
      await api.adminCreateResource(newResource);
      setNewResource({
        topic_id: "computer-fundamentals",
        title: "",
        source_url: "",
      });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleResource = async (resource) => {
    try {
      await api.adminUpdateResource(resource.id, { is_active: !resource.is_active });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const updateTriageRecord = async (itemId, requestFn, refreshFn, onReplySaved) => {
    setBusyItemId(itemId);
    setError("");
    try {
      await requestFn();
      await refreshFn();
      onReplySaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyItemId(null);
    }
  };

  const updateContactStatus = (messageId, nextStatus, replyText = null) => {
    const cleanReply = typeof replyText === "string" ? replyText.trim() : "";
    return updateTriageRecord(
      messageId,
      () => api.adminUpdateContactMessage(messageId, nextStatus, cleanReply || null),
      async () => {
        const msgRes = await api.adminContactMessages();
        setContactMessages(msgRes.messages || []);
        setContactCounts(msgRes.counts || { total: 0, new: 0, read: 0, resolved: 0 });
      },
      () => {
        if (cleanReply) {
          setContactReplyDrafts((prev) => ({ ...prev, [messageId]: "" }));
        }
      }
    );
  };

  const updateFeedbackStatus = (feedbackId, nextStatus, replyText = null) => {
    const cleanReply = typeof replyText === "string" ? replyText.trim() : "";
    return updateTriageRecord(
      feedbackId,
      () => api.adminUpdateFeedback(feedbackId, nextStatus, cleanReply || null),
      async () => {
        const fbRes = await api.adminFeedback();
        setFeedbackItems(fbRes.feedback || []);
        setFeedbackCounts(
          fbRes.counts || {
            total: 0,
            helpful: 0,
            not_helpful: 0,
            new: 0,
            reviewed: 0,
            ai_answer: 0,
            general: 0,
          }
        );
      },
      () => {
        if (cleanReply) {
          setReplyDrafts((prev) => ({ ...prev, [feedbackId]: "" }));
        }
      }
    );
  };

  const filteredContactMessages = contactMessages.filter((m) =>
    contactFilter === "all" ? true : m.status === contactFilter
  );

  const filteredFeedbackItems = feedbackItems.filter((f) => {
    if (feedbackFilter === "new") return f.status === "new";
    if (feedbackFilter === "general") return f.category && f.category !== "ai_answer";
    if (feedbackFilter === "ai_answer") return !f.category || f.category === "ai_answer";
    if (feedbackFilter === "helpful") return f.rating === "helpful";
    if (feedbackFilter === "not_helpful") return f.rating === "not_helpful";
    return true;
  });

  const navGroups = [
    {
      id: "overview",
      title: isAm ? "አጠቃላይ እይታ" : "Overview",
      items: [
        { id: "analytics", label: isAm ? "ትንታኔ" : "Analytics", icon: BarChart3 },
        { id: "monitoring", label: isAm ? "ሲስተም" : "System Health", icon: Activity },
      ],
    },
    {
      id: "triage",
      title: isAm ? "መልዕክቶች እና ግብረመልስ" : "Inbox & Triage",
      items: [
        {
          id: "inbox",
          label: isAm ? "የእውቂያ ሳጥን" : "Contact Inbox",
          count: contactCounts.new || contactCounts.total || null,
          urgentCount: contactCounts.new || 0,
          icon: Mail,
        },
        {
          id: "feedback",
          label: isAm ? "ግብረመልስ" : "Feedback Queue",
          count: feedbackCounts.new || feedbackCounts.total || null,
          urgentCount: feedbackCounts.new || 0,
          icon: ThumbsUp,
        },
      ],
    },
    {
      id: "management",
      title: isAm ? "አስተዳደር" : "Management",
      items: [
        {
          id: "users",
          label: isAm ? "ተጠቃሚዎች" : "Accounts",
          count: users.length || null,
          icon: Users,
        },
        {
          id: "languages",
          label: isAm ? "ቋንቋዎች" : "Languages",
          count: languages.length ? languages.filter((l) => l.is_active).length : null,
          icon: Globe,
        },
        {
          id: "resources",
          label: isAm ? "መርጃዎች" : "Resources",
          count: resources.length || null,
          icon: BookOpen,
        },
      ],
    },
  ];

  const tabs = navGroups.flatMap((group) => group.items);
  const activeTabItem = tabs.find((item) => item.id === tab) || tabs[0];

  // Top shell header for signed-out / non-admin screens OR mobile console bar
  const renderShellHeader = (showTabs = false) => (
    <>
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className={`${
                showTabs ? "hidden sm:inline-flex md:hidden" : "hidden sm:inline-flex"
              } items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition shrink-0`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isAm ? "ወደ ዋናው ገጽ" : "Main Page"}</span>
            </button>
            <span
              className={`text-slate-300 ${
                showTabs ? "hidden sm:inline md:hidden" : "hidden sm:inline"
              }`}
            >
              /
            </span>

            <div className="inline-flex items-center gap-2.5 min-w-0">
              <span
                className={`w-8 h-8 rounded-xl bg-indigo-600 text-white inline-flex items-center justify-center shrink-0 ${
                  showTabs ? "md:hidden" : ""
                }`}
              >
                <Shield className="w-4 h-4" />
              </span>
              {showTabs ? (
                <div className="min-w-0 flex items-center gap-2">
                  <span className="hidden md:inline-flex w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200/70 items-center justify-center shrink-0">
                    <activeTabItem.icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h1 className="font-semibold text-slate-900 text-sm sm:text-base truncate leading-tight">
                      {activeTabItem.label}
                    </h1>
                    <p className="hidden md:block text-[11px] text-slate-500 leading-tight">
                      {isAm ? "የSkillVolt አስተዳደር ማዕከል" : "SkillVolt Operations Console"}
                    </p>
                  </div>
                </div>
              ) : (
                <span className="font-semibold text-slate-900 text-sm sm:text-base truncate">
                  {isAm ? "የአስተዳዳሪ ማዕከል" : "SkillVolt Admin"}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {showTabs && (
              <button
                type="button"
                onClick={onBackHome}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                title={isAm ? "ወደ SkillVolt ዋና ገጽ ይሂዱ" : "Go to SkillVolt Main Page"}
              >
                <Home className="w-3.5 h-3.5 text-indigo-600" />
                <span>{isAm ? "ዋና ገጽ" : "Main Page"}</span>
              </button>
            )}
            {showTabs && tab !== "analytics" && (
              <button
                type="button"
                onClick={loadAll}
                title={isAm ? "አድስ" : "Refresh"}
                aria-label="Refresh admin data"
                className="hidden sm:inline-flex p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            )}
            {user && !showTabs && (
              <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-xs text-slate-700 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {user.email}
              </span>
            )}
            {onToggleTheme && <ThemeToggle theme={theme} onToggle={onToggleTheme} />}
            {showTabs && (
              <NotificationBell
                user={user}
                language={language}
                theme={theme}
                onSelectNotification={(item) => {
                  const validTabs = new Set([
                    "analytics",
                    "inbox",
                    "feedback",
                    "users",
                    "languages",
                    "resources",
                    "monitoring",
                  ]);
                  if (item?.target_section && validTabs.has(item.target_section)) {
                    selectTab(item.target_section);
                    loadAll();
                  }
                }}
              />
            )}
            {user && !showTabs && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                title={isAm ? "ውጣ" : "Sign out"}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isAm ? "ውጣ" : "Sign out"}</span>
              </button>
            )}
            {showTabs && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open admin menu"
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
            )}
          </div>
        </div>

        {showTabs && (
          <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 min-w-0 text-xs font-semibold text-slate-800">
              <activeTabItem.icon className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">{activeTabItem.label}</span>
              {activeTabItem.count !== null && activeTabItem.count !== undefined && (
                <span className="text-[11px] tabular-nums px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                  {activeTabItem.count}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 shrink-0"
            >
              <span>{isAm ? "ክፍል ቀይር" : "Sections"}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </header>

      {showTabs && mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav
            aria-label="Admin sections"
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
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onBackHome();
                }}
                className="flex items-center gap-2.5 min-w-0 text-left rounded-xl p-1 -ml-1 hover:bg-slate-50 transition"
                title={isAm ? "ወደ SkillVolt ዋና ገጽ" : "Go to SkillVolt Main Page"}
              >
                <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-base truncate">
                    {isAm ? "የአስተዳዳሪ ማዕከል" : "SkillVolt Admin"}
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      isDark ? "text-zinc-400" : "text-slate-500"
                    }`}
                  >
                    {isAm ? "ወደ ዋናው ገጽ ተመለስ" : "Back to Main Page"}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close admin menu"
                className={`p-2 rounded-xl border transition ${
                  isDark
                    ? "border-[#2e2e2e] bg-[#1a1a1a] text-zinc-200 hover:bg-[#242424]"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {user && (
              <div
                className={`mx-4 mt-4 p-3 rounded-2xl border ${
                  isDark
                    ? "bg-[#191919] border-[#2a2a2a]"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{user.email}</div>
                    <div
                      className={`text-[11px] truncate ${
                        isDark ? "text-zinc-400" : "text-slate-500"
                      }`}
                    >
                      Administrator
                    </div>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isDark ? "bg-emerald-400" : "bg-emerald-500"
                    }`}
                  />
                </div>
              </div>
            )}

            <div className="p-4 space-y-1.5 flex-1">
              <div
                className={`px-1 mb-2 text-[11px] font-semibold uppercase tracking-wider ${
                  isDark ? "text-zinc-400" : "text-slate-400"
                }`}
              >
                {isAm ? "ክፍሎች" : "Workspace Sections"}
              </div>
              {tabs.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      selectTab(t.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border text-sm font-medium transition text-left ${
                      active
                        ? isDark
                          ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-100"
                          : "bg-indigo-50 border-indigo-200 text-indigo-900"
                        : isDark
                          ? "bg-[#171717] border-[#262626] text-zinc-200 hover:bg-[#1f1f1f]"
                          : "bg-white border-slate-100 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? "bg-indigo-600 text-white"
                            : isDark
                              ? "bg-[#222222] text-zinc-300"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <t.icon className="w-4 h-4" />
                      </span>
                      <span className="truncate">{t.label}</span>
                    </span>
                    {t.count !== null && t.count !== undefined ? (
                      <span
                        className={`text-xs tabular-nums px-2 py-0.5 rounded-full shrink-0 ${
                          isDark
                            ? "bg-[#242424] text-zinc-200"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {t.count}
                      </span>
                    ) : (
                      <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
                    )}
                  </button>
                );
              })}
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
                  onBackHome();
                }}
                className={`w-full inline-flex items-center justify-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-2xl border transition ${
                  isDark
                    ? "border-[#2e2e2e] bg-[#1c1c1c] text-zinc-100 hover:bg-[#242424]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Home className="w-4 h-4 text-indigo-600" />
                <span>{isAm ? "ወደ ዋና ገጽ ተመለስ" : "Back to Main Page"}</span>
              </button>
              {onOpenDashboard && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenDashboard();
                  }}
                  className={`w-full inline-flex items-center justify-center gap-2 text-sm font-medium px-4 py-2.5 rounded-2xl border transition ${
                    isDark
                      ? "border-[#2e2e2e] bg-[#1c1c1c] text-zinc-100 hover:bg-[#242424]"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>{isAm ? "የተማሪ ዳሽቦርድ" : "Learner Dashboard"}</span>
                </button>
              )}
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOut();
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
    </>
  );

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50">
        {renderShellHeader(false)}
        <main className="max-w-md mx-auto px-4 py-14">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#4F46E5]">
                <Lock className="w-3.5 h-3.5" />
                <span>{isAm ? "የአስተዳዳሪ መግቢያ" : "Administrator Sign-In"}</span>
              </div>
              <h1 className="text-xl font-semibold text-slate-900">
                {isAm ? "ወደ አስተዳዳሪ ማዕከል ይግቡ" : "Sign in to SkillVolt Admin"}
              </h1>
              <p className="text-sm text-slate-500 leading-relaxed">
                {isAm
                  ? "የትንታኔ ዳሽቦርዱን እና የተጠቃሚ ቅንብሮችን ለማየት በአስተዳዳሪ Google መለያዎ ይግቡ።"
                  : "Sign in with an authorized Google administrator account to open platform analytics, accounts, and resources."}
              </p>
            </div>

            <button
              type="button"
              onClick={() => window.location.assign(api.getGoogleLoginUrl("/admin"))}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold py-2.5 transition"
            >
              <span>{isAm ? "በGoogle ይቀጥሉ" : "Continue with Google"}</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (user.role !== "admin") {
    return (
      <div className="min-h-screen bg-slate-50">
        {renderShellHeader(false)}
        <main className="max-w-md mx-auto px-4 py-14">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
              <Shield className="w-3.5 h-3.5" />
              <span>{isAm ? "የአስተዳዳሪ ፈቃድ ያስፈልጋል" : "Admin access needed"}</span>
            </div>
            <h1 className="text-lg font-semibold text-slate-900">
              {isAm ? "ይህ መለያ አስተዳዳሪ አይደለም" : "This account doesn't have admin access"}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isAm
                ? `አሁን በ ${user.email} (ተማሪ መለያ) ገብተዋል። የአስተዳዳሪ ዳሽቦርዱን ለመክፈት በአስተዳዳሪ መለያ ይግቡ።`
                : `You're signed in as ${user.email} (learner role). Sign out and log in with an administrator account to view this workspace.`}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
              >
                {isAm ? "መለያ ቀይር" : "Switch account"}
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition"
              >
                {isAm ? "ወደ ዋናው ገጽ" : "Go back home"}
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex overflow-x-clip">
      {/* Unified Elevated Desktop Operations Sidebar (supports Light & Soft Black themes seamlessly) */}
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col bg-white border-r border-slate-200 sticky top-0 h-screen">
        {/* Clickable Brand Header -> returns to Main Page */}
        <div className="px-4 h-16 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onBackHome}
            title={isAm ? "ወደ SkillVolt ዋና ገጽ ይሂዱ" : "Go to SkillVolt Main Page"}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl px-1.5 py-1.5 -ml-1.5 hover:bg-slate-50 transition group"
          >
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-700 text-white inline-flex items-center justify-center shadow-xs shrink-0">
              <Shield className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-slate-900 tracking-tight truncate">
                  SkillVolt
                </span>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[10px] font-bold uppercase tracking-wider text-indigo-700 shrink-0">
                  Admin
                </span>
              </div>
              <div className="text-[11px] text-slate-500 truncate group-hover:text-indigo-600 transition">
                {isAm ? "ወደ ዋና ገጽ ↗" : "Visit Main Page ↗"}
              </div>
            </div>
          </button>
        </div>

        {/* Dedicated Quick Navigation: Main Page + Learner View */}
        <div className="px-3 pt-3 pb-2 border-b border-slate-100 shrink-0">
          <div className={`grid gap-1.5 ${onOpenDashboard ? "grid-cols-2" : "grid-cols-1"}`}>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 text-xs font-semibold text-slate-700 transition"
            >
              <Home className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="truncate">{isAm ? "ዋና ገጽ" : "Main Page"}</span>
            </button>
            {onOpenDashboard && (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">{isAm ? "ተማሪ እይታ" : "Learner View"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Grouped Operations Navigation */}
        <nav aria-label="Admin sidebar navigation" className="flex-1 overflow-y-auto px-3 py-3.5 space-y-4">
          {navGroups.map((group) => (
            <div key={group.id} className="space-y-1">
              <div className="px-2.5 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </div>
              {group.items.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-sm font-medium border transition text-left ${
                      active
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200/80 font-semibold shadow-2xs"
                        : "bg-transparent border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <item.icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? "text-indigo-600" : "text-slate-400"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count !== null && item.count !== undefined && (
                      <span
                        className={`text-[11px] tabular-nums px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                          active
                            ? "bg-indigo-600 text-white"
                            : item.urgentCount > 0
                              ? "bg-amber-100 text-amber-800 border border-amber-200"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Clean Single-Row Admin Profile & Sign Out Footer */}
        <div className="p-3 border-t border-slate-100 shrink-0">
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.picture_url ? (
                <img
                  src={user.picture_url}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <span className="w-8 h-8 rounded-full bg-indigo-600 text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                  {getInitials(user.email)}
                </span>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {user.full_name || user.email}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title={isAm ? "ውጣ" : "Sign out"}
              aria-label="Sign out"
              className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {renderShellHeader(true)}

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-5">
        {error && tab !== "analytics" && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        {tab === "analytics" ? (
          <AnalyticsDashboard isAm={isAm} />
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            <span>{isAm ? "በመጫን ላይ..." : "Loading workspace..."}</span>
          </div>
        ) : (
          <>
            {tab === "inbox" && (
              <section className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-semibold text-slate-900 text-base">
                      {isAm ? "የእውቂያ መልዕክቶች ሳጥን" : "Team Contact Inbox"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isAm
                        ? "ከያግኙን ገጽ የተላኩ የተጠቃሚ ጥያቄዎች እና መረጃዎች።"
                        : "Incoming inquiries from the Contact Us page with sender details and linked accounts."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { id: "all", label: isAm ? "ሁሉም" : `All (${contactCounts.total})` },
                      { id: "new", label: isAm ? "አዲስ" : `New (${contactCounts.new})` },
                      { id: "read", label: isAm ? "የተነበበ" : `Read (${contactCounts.read})` },
                      { id: "resolved", label: isAm ? "የተፈታ" : `Resolved (${contactCounts.resolved})` },
                    ].map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setContactFilter(chip.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                          contactFilter === chip.id
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={loadAll}
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
                      title={isAm ? "አድስ" : "Refresh"}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                    </button>
                  </div>
                </div>

                {filteredContactMessages.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                    {isAm ? "ምንም መልዕክት የለም።" : "No contact messages in this filter yet."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredContactMessages.map((msg) => (
                      <article
                        key={msg.id}
                        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold text-slate-900 text-sm sm:text-base break-words">
                                {msg.subject}
                              </h3>
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                                  msg.status === "new"
                                    ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                    : msg.status === "read"
                                      ? "bg-amber-50 text-amber-800 border border-amber-200"
                                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                }`}
                              >
                                {msg.status}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                              <span className="font-medium text-slate-800">{msg.full_name}</span>
                              <span>·</span>
                              <a
                                href={`mailto:${msg.email}`}
                                className="text-indigo-600 hover:underline break-all"
                              >
                                {msg.email}
                              </a>
                              <span>·</span>
                              <span>{new Date(msg.created_at).toLocaleString()}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {msg.account ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-800">
                                {msg.account.picture_url && (
                                  <img
                                    src={msg.account.picture_url}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    className="w-4 h-4 rounded-full object-cover"
                                  />
                                )}
                                <span>Signed-in: {msg.account.email}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-medium text-slate-600">
                                Public visitor
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="text-sm text-slate-700 whitespace-pre-wrap break-words bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                          {msg.message}
                        </p>

                        {msg.admin_reply && (
                          <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs text-slate-800 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-indigo-800">
                              <span>{isAm ? "የተላከ የቡድን መልስ" : "Sent Admin Reply"}</span>
                              {msg.replied_at && (
                                <span className="font-normal text-indigo-600">
                                  {new Date(msg.replied_at).toLocaleString()}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-slate-800 break-words leading-relaxed">
                              {msg.admin_reply}
                            </p>
                          </div>
                        )}

                        <div className="space-y-2.5 pt-1">
                          <label className="block">
                            <span className="sr-only">
                              {isAm ? "ለላኪው መልስ ጻፍ" : "Write reply to sender"}
                            </span>
                            <textarea
                              rows={2}
                              maxLength={2000}
                              value={contactReplyDrafts[msg.id] || ""}
                              onChange={(e) =>
                                setContactReplyDrafts((prev) => ({
                                  ...prev,
                                  [msg.id]: e.target.value,
                                }))
                              }
                              placeholder={
                                msg.account
                                  ? msg.admin_reply
                                    ? isAm
                                      ? "አዲስ መልስ ይጻፉ (ያለፈውን ይተካል)..."
                                      : "Write a new in-app reply to update the previous team reply..."
                                    : isAm
                                      ? "በመተግበሪያ ውስጥ ለተማሪው መልስ ይጻፉ (በDashboard እና Contact ገጽ ላይ ይታያል)..."
                                      : "Write an in-app reply (shown in this learner's Dashboard & Contact page)..."
                                  : isAm
                                    ? "የቡድን መልስ ማስታወሻ ያክሉ (ለማይገቡ እንግዶች በኢሜይልም ይመልሱ)..."
                                    : "Save a team response note (for public visitors without an account, also follow up via Email Sender)..."
                              }
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 resize-y"
                            />
                          </label>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <a
                              href={`mailto:${msg.email}?subject=${encodeURIComponent(`Re: ${msg.subject}`)}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                            >
                              <Mail className="w-3.5 h-3.5 text-indigo-600" />
                              <span>{isAm ? "በኢሜይል ላክ" : "Email Sender"}</span>
                            </a>

                            <div className="flex flex-wrap items-center gap-2">
                              {msg.status !== "read" && msg.status !== "resolved" && (
                                <button
                                  type="button"
                                  disabled={busyItemId === msg.id}
                                  onClick={() => updateContactStatus(msg.id, "read")}
                                  className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 transition disabled:opacity-50"
                                >
                                  Mark Read
                                </button>
                              )}
                              {msg.status !== "resolved" ? (
                                <button
                                  type="button"
                                  disabled={busyItemId === msg.id}
                                  onClick={() =>
                                    updateContactStatus(
                                      msg.id,
                                      "resolved",
                                      contactReplyDrafts[msg.id] || ""
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition disabled:opacity-50"
                                >
                                  {(contactReplyDrafts[msg.id] || "").trim() ? (
                                    <>
                                      <Send className="w-3.5 h-3.5" />
                                      <span>{isAm ? "መልስ ላክ እና ዝጋ" : "Send Reply & Resolve"}</span>
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>{isAm ? "ተፈቷል በል" : "Mark Resolved"}</span>
                                    </>
                                  )}
                                </button>
                              ) : (
                                <>
                                  {(contactReplyDrafts[msg.id] || "").trim() && (
                                    <button
                                      type="button"
                                      disabled={busyItemId === msg.id}
                                      onClick={() =>
                                        updateContactStatus(
                                          msg.id,
                                          "resolved",
                                          contactReplyDrafts[msg.id] || ""
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition disabled:opacity-50"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      <span>{isAm ? "መልስ አዘምን" : "Update Reply"}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={busyItemId === msg.id}
                                    onClick={() => updateContactStatus(msg.id, "new")}
                                    className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 transition disabled:opacity-50"
                                  >
                                    Reopen
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === "feedback" && (
              <section className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-semibold text-slate-900 text-base">
                      {isAm ? "የተማሪዎች ግብረመልስ" : "Learner Feedback"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isAm
                        ? "ተማሪዎች በAI መልሶች እና በመድረኩ ላይ የሰጡት ደረጃ እና አስተያየት።"
                        : "Review general learner suggestions, language/bug reports, and AI answer ratings."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { id: "all", label: `All (${feedbackCounts.total})` },
                      { id: "new", label: `Unreviewed (${feedbackCounts.new})` },
                      { id: "general", label: `General (${feedbackCounts.general ?? 0})` },
                      { id: "ai_answer", label: `AI Answers (${feedbackCounts.ai_answer ?? 0})` },
                      { id: "helpful", label: `Helpful (${feedbackCounts.helpful})` },
                      { id: "not_helpful", label: `Needs Work (${feedbackCounts.not_helpful})` },
                    ].map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setFeedbackFilter(chip.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                          feedbackFilter === chip.id
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={loadAll}
                      className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
                      title={isAm ? "አድስ" : "Refresh"}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                    </button>
                  </div>
                </div>

                {filteredFeedbackItems.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                    {isAm ? "ምንም ግብረመልስ የለም።" : "No learner feedback recorded for this filter yet."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredFeedbackItems.map((fb) => (
                      <article
                        key={fb.id}
                        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                fb.rating === "helpful"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border-rose-200"
                              }`}
                            >
                              {fb.rating === "helpful" ? (
                                <ThumbsUp className="w-3.5 h-3.5" />
                              ) : (
                                <ThumbsDown className="w-3.5 h-3.5" />
                              )}
                              <span>{fb.rating === "helpful" ? "Helpful" : "Not helpful"}</span>
                            </span>

                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                              {FEEDBACK_CATEGORY_LABELS[fb.category] || fb.category || "Feedback"}
                            </span>

                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                                fb.status === "reviewed"
                                  ? "bg-slate-100 text-slate-600"
                                  : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                              }`}
                            >
                              {fb.status}
                            </span>

                            <span className="text-xs text-slate-500">
                              {new Date(fb.created_at).toLocaleString()}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-xs text-slate-600">
                            {fb.learner ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 font-medium">
                                {fb.learner.picture_url && (
                                  <img
                                    src={fb.learner.picture_url}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    className="w-4 h-4 rounded-full object-cover"
                                  />
                                )}
                                <span>{fb.learner.full_name || fb.learner.email}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400">Learner ID unknown</span>
                            )}
                          </div>
                        </div>

                        {fb.comment && (
                          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-sm text-slate-800 flex items-start gap-2">
                            <MessageSquare className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <p className="break-words">{fb.comment}</p>
                          </div>
                        )}

                        {(fb.conversation_title || fb.answer_preview) && (
                          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600 space-y-1">
                            {fb.conversation_title && (
                              <div className="font-semibold text-slate-800">
                                Topic: {fb.conversation_title}
                              </div>
                            )}
                            {fb.answer_preview && (
                              <p className="break-words leading-relaxed">{fb.answer_preview}</p>
                            )}
                          </div>
                        )}

                        {fb.admin_reply && (
                          <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs text-slate-800 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-indigo-800">
                              <span>{isAm ? "የተላከ የአስተዳዳሪ መልስ" : "Sent Admin Reply"}</span>
                              {fb.replied_at && (
                                <span className="font-normal text-indigo-600">
                                  {new Date(fb.replied_at).toLocaleString()}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-slate-800 break-words leading-relaxed">
                              {fb.admin_reply}
                            </p>
                          </div>
                        )}

                        <div className="space-y-2.5 pt-1">
                          <label className="block">
                            <span className="sr-only">
                              {isAm ? "ለተማሪው መልስ ጻፍ" : "Write reply to learner"}
                            </span>
                            <textarea
                              rows={2}
                              maxLength={2000}
                              value={replyDrafts[fb.id] || ""}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [fb.id]: e.target.value }))
                              }
                              placeholder={
                                fb.admin_reply
                                  ? isAm
                                    ? "አዲስ መልስ ይጻፉ (ያለፈውን ይተካል)..."
                                    : "Write a new reply to update the previous team reply..."
                                  : isAm
                                    ? "ለተማሪው አማራጭ መልስ ይጻፉ (በDashboard እና በFeedback መስኮት ውስጥ ይታያል)..."
                                    : "Write an optional reply to this learner (shown in their Dashboard & Feedback modal)..."
                              }
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 resize-y"
                            />
                          </label>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              {fb.learner?.email && (
                                <a
                                  href={`mailto:${encodeURIComponent(fb.learner.email)}?subject=${encodeURIComponent(
                                    `Re: Your SkillVolt Feedback (${FEEDBACK_CATEGORY_LABELS[fb.category] || fb.category || "Feedback"})`
                                  )}`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 transition"
                                >
                                  <Mail className="w-3.5 h-3.5 text-indigo-600" />
                                  <span>{isAm ? "በኢሜይል ላክ" : "Email Learner"}</span>
                                </a>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {fb.status !== "reviewed" ? (
                                <button
                                  type="button"
                                  disabled={busyItemId === fb.id}
                                  onClick={() =>
                                    updateFeedbackStatus(fb.id, "reviewed", replyDrafts[fb.id] || "")
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition disabled:opacity-50"
                                >
                                  {(replyDrafts[fb.id] || "").trim() ? (
                                    <>
                                      <Send className="w-3.5 h-3.5" />
                                      <span>{isAm ? "መልስ ላክ እና ተቀበል" : "Send Reply & Accept"}</span>
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>{isAm ? "ተቀብያለሁ" : "Accept & Mark Reviewed"}</span>
                                    </>
                                  )}
                                </button>
                              ) : (
                                <>
                                  {(replyDrafts[fb.id] || "").trim() && (
                                    <button
                                      type="button"
                                      disabled={busyItemId === fb.id}
                                      onClick={() =>
                                        updateFeedbackStatus(fb.id, "reviewed", replyDrafts[fb.id] || "")
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition disabled:opacity-50"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      <span>{isAm ? "መልስ አዘምን" : "Update Reply"}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={busyItemId === fb.id}
                                    onClick={() => updateFeedbackStatus(fb.id, "new")}
                                    className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 transition disabled:opacity-50"
                                  >
                                    Reopen
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === "users" && (
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-slate-900 text-base">
                      {isAm ? "የተጠቃሚ መለያዎች" : "Accounts & Roles"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isAm
                        ? "አስተዳዳሪ ፈቃዶችን ይስጡ ወይም መለያዎችን ያስተዳድሩ።"
                        : "Manage learner access and promote team members to administrator."}
                    </p>
                  </div>
                  <span className="text-xs tabular-nums text-slate-500">
                    {users.length} {isAm ? "መለያዎች" : "accounts"}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="px-5 py-3 font-medium">Account</th>
                        <th className="px-5 py-3 font-medium">Role</th>
                        <th className="px-5 py-3 font-medium">Status</th>
                        <th className="px-5 py-3 font-medium text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50 transition">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              {u.picture_url ? (
                                <img
                                  src={u.picture_url}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200"
                                />
                              ) : (
                                <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center shrink-0">
                                  {getInitials(u.full_name || u.email)}
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="text-slate-900 font-medium truncate">
                                  {u.full_name || u.email}
                                </div>
                                {u.full_name && (
                                  <div className="text-xs text-slate-500 truncate">{u.email}</div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${
                                u.role === "admin"
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {u.role === "admin" ? "Admin" : "Learner"}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  u.is_active ? "bg-emerald-500" : "bg-slate-400"
                                }`}
                              />
                              {u.is_active ? "Active" : "Paused"}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  toggleUser(
                                    u,
                                    "role",
                                    u.role === "admin" ? "learner" : "admin"
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 transition"
                              >
                                {u.role === "admin" ? "Set learner" : "Make admin"}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleUser(u, "is_active", !u.is_active)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                                  u.is_active
                                    ? "text-rose-700 hover:bg-rose-50"
                                    : "text-emerald-700 hover:bg-emerald-50"
                                }`}
                              >
                                {u.is_active ? "Pause" : "Restore"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {tab === "languages" && (
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100">
                  <h2 className="font-semibold text-slate-900 text-base">
                    {isAm ? "የቋንቋ አቅርቦት" : "Supported Languages"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isAm
                      ? "ተማሪዎች በመነሻ ገጽ እና በውይይት ውስጥ የሚመርጧቸውን ቋንቋዎች ይቆጣጠሩ።"
                      : "Choose which languages appear in the learner selector across SkillVolt."}
                  </p>
                </div>

                <div className="divide-y divide-slate-100">
                  {languages.map((lang) => (
                    <div
                      key={lang.code}
                      className="px-5 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="font-medium text-slate-900">{lang.native_name}</span>
                          {lang.native_name !== lang.name && (
                            <span className="text-xs text-slate-500">{lang.name}</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Code: <span className="font-medium text-slate-700">{lang.code}</span>
                          {lang.speech_locale ? ` · Voice locale: ${lang.speech_locale}` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleLanguage(lang.code, !lang.is_active)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                          lang.is_active
                            ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                            : "bg-slate-100 border-slate-200 text-slate-600"
                        }`}
                      >
                        {lang.is_active ? "Visible to learners" : "Hidden"}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tab === "resources" && (
              <section className="space-y-5">
                <form
                  onSubmit={createResource}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                >
                  <div>
                    <h2 className="font-semibold text-slate-900 text-base">
                      {isAm ? "አዲስ የመማሪያ መርጃ ያክሉ" : "Add a Learning Resource"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Link trusted reading guides to SkillVolt learning topics.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-3 space-y-1">
                      <label className="block text-xs font-medium text-slate-600">Topic ID</label>
                      <input
                        value={newResource.topic_id}
                        onChange={(e) =>
                          setNewResource((prev) => ({ ...prev, topic_id: e.target.value }))
                        }
                        placeholder="computer-fundamentals"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                        required
                      />
                    </div>
                    <div className="md:col-span-4 space-y-1">
                      <label className="block text-xs font-medium text-slate-600">Title</label>
                      <input
                        value={newResource.title}
                        onChange={(e) =>
                          setNewResource((prev) => ({ ...prev, title: e.target.value }))
                        }
                        placeholder="Intro to Staying Safe Online"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                        required
                      />
                    </div>
                    <div className="md:col-span-3 space-y-1">
                      <label className="block text-xs font-medium text-slate-600">URL</label>
                      <input
                        value={newResource.source_url}
                        onChange={(e) =>
                          setNewResource((prev) => ({ ...prev, source_url: e.target.value }))
                        }
                        placeholder="https://..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                        required
                      />
                    </div>
                    <div className="md:col-span-2">
                      <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-xl px-3 py-2 transition"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add link</span>
                      </button>
                    </div>
                  </div>
                </form>

                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                  {resources.map((r) => (
                    <div
                      key={r.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <a
                          href={safeExternalHref(r.source_url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-indigo-700 truncate max-w-full"
                        >
                          <span className="truncate">{r.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        </a>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          Topic: {r.topic_id} · {r.source_url}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleResource(r)}
                        className={`text-xs font-medium px-3 py-1.5 rounded-lg border shrink-0 transition ${
                          r.is_active
                            ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                            : "bg-slate-100 border-slate-200 text-slate-600"
                        }`}
                      >
                        {r.is_active ? "Published" : "Hidden"}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tab === "monitoring" && monitoring && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <h2 className="font-semibold text-slate-900 text-base">
                      {isAm ? "የሲስተም ሁኔታ" : "Runtime Health"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Live backend and model provider status.
                    </p>
                  </div>
                  <dl className="divide-y divide-slate-100 text-sm">
                    <div className="py-2.5 flex items-center justify-between gap-2">
                      <dt className="text-slate-500">Environment</dt>
                      <dd className="font-medium text-slate-900 capitalize">
                        {monitoring.service.environment}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-2">
                      <dt className="text-slate-500">AI Teaching Engine</dt>
                      <dd className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            monitoring.service.ai_provider_configured
                              ? "bg-emerald-500"
                              : "bg-amber-500"
                          }`}
                        />
                        {monitoring.service.ai_provider_configured
                          ? "Connected"
                          : "Local guidance mode"}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-2">
                      <dt className="text-slate-500">Database Engine</dt>
                      <dd className="font-medium text-slate-900">
                        {monitoring.service.database_backend}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-2">
                      <dt className="text-slate-500">Application Version</dt>
                      <dd className="font-medium tabular-nums text-slate-900">
                        v{monitoring.service.version}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-2">
                      <dt className="text-slate-500">Telegram Alerts</dt>
                      <dd className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            monitoring.service.telegram_alerts_configured
                              ? "bg-emerald-500"
                              : "bg-slate-300"
                          }`}
                        />
                        {monitoring.service.telegram_alerts_configured
                          ? "Connected"
                          : "Off-site push unset"}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-2">
                      <dt className="text-slate-500">Email Alerts (Resend)</dt>
                      <dd className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            monitoring.service.email_alerts_configured
                              ? "bg-emerald-500"
                              : "bg-slate-300"
                          }`}
                        />
                        {monitoring.service.email_alerts_configured
                          ? "Connected"
                          : "Off-site push unset"}
                      </dd>
                    </div>
                  </dl>

                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <button
                      type="button"
                      disabled={testingAlerts}
                      onClick={async () => {
                        setTestingAlerts(true);
                        setAlertTestResult(null);
                        try {
                          const res = await api.adminTestAlerts();
                          setAlertTestResult(res);
                        } catch (err) {
                          setAlertTestResult({ error: err.message || "Alert test failed." });
                        } finally {
                          setTestingAlerts(false);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition"
                    >
                      {testingAlerts ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>{isAm ? "በመላክ ላይ..." : "Testing Alert Channels..."}</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>{isAm ? "የሙከራ ማሳወቂያ ላክ" : "Send Test Alert"}</span>
                        </>
                      )}
                    </button>

                    {alertTestResult && (
                      <div className="space-y-2 text-xs">
                        {alertTestResult.error ? (
                          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
                            {alertTestResult.error}
                          </div>
                        ) : (
                          ["telegram", "email"].map((channel) => {
                            const item = alertTestResult[channel];
                            if (!item) return null;
                            const label = channel === "telegram" ? "Telegram" : "Email (Resend)";
                            return (
                              <div
                                key={channel}
                                className={`p-2.5 rounded-xl border flex items-start justify-between gap-2 ${
                                  !item.configured
                                    ? "bg-slate-50 border-slate-200 text-slate-600"
                                    : item.ok
                                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                      : "bg-rose-50 border-rose-200 text-rose-800"
                                }`}
                              >
                                <span className="font-semibold shrink-0">{label}</span>
                                <span className="text-right break-words">
                                  {item.detail}
                                  {!item.ok && item.status_code ? ` (HTTP ${item.status_code})` : ""}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <h2 className="font-semibold text-slate-900 text-base">
                      {isAm ? "የመረጃ ቋት ብዛት" : "Stored Records"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Direct database table totals across SkillVolt.
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {Object.entries(monitoring.counts).map(([key, value]) => {
                      const labelObj = FOOTPRINT_LABELS[key];
                      const label = labelObj
                        ? isAm
                          ? labelObj.am
                          : labelObj.en
                        : key.replaceAll("_", " ");
                      return (
                        <div
                          key={key}
                          className="py-2.5 flex items-center justify-between text-sm"
                        >
                          <span className="text-slate-600">{label}</span>
                          <span className="font-semibold tabular-nums text-slate-900">
                            {value}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>
      </div>
    </div>
  );
}
