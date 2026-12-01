import React, { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  BookOpen,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Shield,
  Users,
  Zap,
} from "lucide-react";
import { api, getToken, setToken } from "../services/api";
import AnalyticsDashboard from "./AnalyticsDashboard";
import ThemeToggle from "./ThemeToggle";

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
  theme = "light",
  onToggleTheme,
  user = null,
  onUserChange,
}) {
  const isAm = language === "am";
  const [tab, setTab] = useState("analytics");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [monitoring, setMonitoring] = useState(null);
  const [users, setUsers] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [resources, setResources] = useState([]);
  const [newResource, setNewResource] = useState({
    topic_id: "computer-fundamentals",
    title: "",
    source_url: "",
  });

  // Admin sign-in state when /admin is opened directly without an admin session
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [checkingToken, setCheckingToken] = useState(() => Boolean(!user && getToken()));

  useEffect(() => {
    if (user || !getToken()) {
      setCheckingToken(false);
      return;
    }
    let cancelled = false;
    api
      .getMe()
      .then((me) => {
        if (!cancelled) onUserChange?.(me);
      })
      .catch(() => {
        setToken(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingToken(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, onUserChange]);

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const [mon, userRes, langRes, resourceRes] = await Promise.all([
        api.adminMonitoring(),
        api.adminUsers(),
        api.adminLanguages(),
        api.adminResources(),
      ]);
      setMonitoring(mon);
      setUsers(userRes.users || []);
      setLanguages(langRes.languages || []);
      setResources(resourceRes.resources || []);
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

  const handleAdminSignIn = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const res = await api.login(loginEmail.trim(), loginPassword);
      setToken(res.access_token);
      const me = await api.getMe();
      onUserChange?.(me);
      setLoginPassword("");
    } catch (err) {
      setLoginError(err.message || "Sign in failed");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleSignOut = () => {
    api.endSession();
    setToken(null);
    onUserChange?.(null);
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

  const tabs = [
    { id: "analytics", label: isAm ? "ትንታኔ" : "Analytics", icon: BarChart3 },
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
    { id: "monitoring", label: isAm ? "ሲስተም" : "System", icon: Activity },
  ];

  // Shared top shell header
  const renderShellHeader = (showTabs = false) => (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-15 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">
              {isAm ? "ወደ SkillVolt ተመለስ" : "Back to SkillVolt"}
            </span>
          </button>
          <span className="text-slate-300 hidden sm:inline">/</span>
          <div className="inline-flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white inline-flex items-center justify-center shrink-0">
              <Zap className="w-3.5 h-3.5" />
            </span>
            <span className="font-semibold text-slate-900 text-sm sm:text-base truncate">
              {isAm ? "የአስተዳዳሪ ማዕከል" : "SkillVolt Admin"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {user && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-xs text-slate-700 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {user.email}
            </span>
          )}
          {onToggleTheme && <ThemeToggle theme={theme} onToggle={onToggleTheme} />}
          {user && (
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
        </div>
      </div>

      {showTabs && (
        <div className="border-t border-slate-100">
          <nav className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 overflow-x-auto">
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2.5 text-sm font-medium border-b-2 transition whitespace-nowrap shrink-0 ${
                    active
                      ? "border-emerald-600 text-slate-900"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <t.icon className={`w-4 h-4 ${active ? "text-emerald-600" : ""}`} />
                  <span>{t.label}</span>
                  {t.count !== null && t.count !== undefined && (
                    <span className="text-[11px] tabular-nums px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );

  if (checkingToken) {
    return (
      <div className="min-h-screen bg-slate-50">
        {renderShellHeader(false)}
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
          <span>{isAm ? "መለያዎን በመፈተሽ ላይ..." : "Checking your workspace session..."}</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50">
        {renderShellHeader(false)}
        <main className="max-w-md mx-auto px-4 py-14">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700">
                <Lock className="w-3.5 h-3.5" />
                <span>{isAm ? "የአስተዳዳሪ መግቢያ" : "Administrator Sign-In"}</span>
              </div>
              <h1 className="text-xl font-semibold text-slate-900">
                {isAm ? "ወደ አስተዳዳሪ ማዕከል ይግቡ" : "Sign in to SkillVolt Admin"}
              </h1>
              <p className="text-sm text-slate-500 leading-relaxed">
                {isAm
                  ? "የትንታኔ ዳሽቦርዱን እና የተጠቃሚ ቅንብሮችን ለማየት በአስተዳዳሪ መለያዎ ይግቡ።"
                  : "Enter your administrator email and password to open platform analytics, accounts, and resources."}
              </p>
            </div>

            {loginError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm rounded-xl px-3.5 py-2.5">
                {loginError}
              </div>
            )}

            <form onSubmit={handleAdminSignIn} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  {isAm ? "ኢሜይል" : "Email address"}
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin@skillvolt.et"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  {isAm ? "የይለፍ ቃል" : "Password"}
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <button
                type="submit"
                disabled={loginBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold py-2.5 transition"
              >
                {loginBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isAm ? "ግባ" : "Continue to Admin"}</span>
              </button>
            </form>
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
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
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
    <div className="min-h-screen bg-slate-50">
      {renderShellHeader(true)}

      <main className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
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
                              <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center shrink-0">
                                {getInitials(u.email)}
                              </span>
                              <span className="text-slate-900 font-medium">{u.email}</span>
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        required
                      />
                    </div>
                    <div className="md:col-span-2">
                      <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-xl px-3 py-2 transition"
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
                          href={r.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-emerald-700 truncate max-w-full"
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
                  </dl>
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
  );
}
