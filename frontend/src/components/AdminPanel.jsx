import React, { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Globe,
  Loader2,
  Plus,
  Shield,
  Users,
} from "lucide-react";
import { api } from "../services/api";
import AnalyticsDashboard from "./AnalyticsDashboard";
import ThemeToggle from "./ThemeToggle";

export default function AdminPanel({
  language,
  onBackHome,
  theme = "light",
  onToggleTheme,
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
      setError(err.message || "Admin access failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleUser = async (user, field, value) => {
    try {
      await api.adminUpdateUser(user.id, { [field]: value });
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
    { id: "monitoring", label: isAm ? "ክትትል" : "Monitoring", icon: Activity },
    { id: "users", label: isAm ? "ተጠቃሚዎች" : "Users", icon: Users },
    { id: "languages", label: isAm ? "ቋንቋዎች" : "Languages", icon: Globe },
    { id: "resources", label: isAm ? "መርጃዎች" : "Resources", icon: BookOpen },
  ];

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
        <div className="inline-flex items-center gap-2 font-bold text-slate-900 text-sm sm:text-base truncate">
          <Shield className="w-4 h-4 text-emerald-600 shrink-0" />
          {isAm ? "የአስተዳዳሪ ፓነል" : "Admin Panel"}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline text-xs text-slate-500">
            {isAm ? "FR-54–57" : "Admin"}
          </span>
          {onToggleTheme && (
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-semibold transition ${
                tab === t.id
                  ? "bg-emerald-600 text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>

        {error && tab !== "analytics" && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        {tab === "analytics" ? (
          <AnalyticsDashboard isAm={isAm} />
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-slate-600">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            {isAm ? "በመጫን ላይ..." : "Loading admin data..."}
          </div>
        ) : (
          <>
            {tab === "monitoring" && monitoring && (
              <section className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5">
                  <h2 className="font-bold text-slate-900 mb-3">
                    {isAm ? "የአገልግሎት ሁኔታ" : "Service Status"}
                  </h2>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-slate-500">Environment</dt>
                      <dd className="font-semibold text-slate-900">
                        {monitoring.service.environment}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">AI provider</dt>
                      <dd className="font-semibold text-slate-900">
                        {monitoring.service.ai_provider_configured
                          ? "Configured"
                          : "Fallback mode"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Database</dt>
                      <dd className="font-semibold text-slate-900">
                        {monitoring.service.database_backend}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Version</dt>
                      <dd className="font-semibold text-slate-900">
                        {monitoring.service.version}
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {Object.entries(monitoring.counts).map(([key, value]) => (
                    <div
                      key={key}
                      className="bg-white border border-slate-200 rounded-2xl p-4"
                    >
                      <div className="text-2xl font-bold text-slate-900">{value}</div>
                      <div className="text-xs text-slate-500 mt-1">{key.replaceAll("_", " ")}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tab === "users" && (
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Email</th>
                      <th className="px-4 py-3 font-semibold">Role</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className="border-t border-slate-100">
                        <td className="px-4 py-3 text-slate-900">{u.email}</td>
                        <td className="px-4 py-3">{u.role}</td>
                        <td className="px-4 py-3">
                          {u.is_active ? (
                            <span className="text-emerald-700">Active</span>
                          ) : (
                            <span className="text-rose-700">Inactive</span>
                          )}
                        </td>
                        <td className="px-4 py-3 space-x-2">
                          <button
                            type="button"
                            onClick={() =>
                              toggleUser(
                                u,
                                "role",
                                u.role === "admin" ? "learner" : "admin"
                              )
                            }
                            className="text-xs font-semibold text-sky-700 hover:underline"
                          >
                            {u.role === "admin" ? "Make learner" : "Make admin"}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleUser(u, "is_active", !u.is_active)}
                            className="text-xs font-semibold text-rose-700 hover:underline"
                          >
                            {u.is_active ? "Deactivate" : "Activate"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {tab === "languages" && (
              <section className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                {languages.map((lang) => (
                  <div
                    key={lang.code}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-medium text-slate-900">
                        {lang.native_name}{" "}
                        <span className="text-slate-500 text-sm">({lang.name})</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {lang.code} · {lang.speech_locale}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleLanguage(lang.code, !lang.is_active)}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-lg ${
                        lang.is_active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {lang.is_active ? "Active" : "Inactive"}
                    </button>
                  </div>
                ))}
              </section>
            )}

            {tab === "resources" && (
              <section className="space-y-4">
                <form
                  onSubmit={createResource}
                  className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
                >
                  <input
                    value={newResource.topic_id}
                    onChange={(e) =>
                      setNewResource((prev) => ({ ...prev, topic_id: e.target.value }))
                    }
                    placeholder="topic_id"
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    required
                  />
                  <input
                    value={newResource.title}
                    onChange={(e) =>
                      setNewResource((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="Title"
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    required
                  />
                  <input
                    value={newResource.source_url}
                    onChange={(e) =>
                      setNewResource((prev) => ({ ...prev, source_url: e.target.value }))
                    }
                    placeholder="https://..."
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    required
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 text-white text-sm font-semibold rounded-xl px-3 py-2"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                  {resources.map((r) => (
                    <div
                      key={r.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {r.title}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {r.topic_id} · {r.source_url}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleResource(r)}
                        className={`text-xs font-semibold px-3 py-1.5 rounded-lg shrink-0 ${
                          r.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {r.is_active ? "Active" : "Hidden"}
                      </button>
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
