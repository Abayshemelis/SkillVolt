import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Clock,
  Download,
  Eye,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { api } from "../services/api";

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins < 60) return `${mins}m ${remSec}s`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return `${hrs}h ${remMin}m`;
}

function formatDate(isoStr) {
  if (!isoStr) return "—";
  try {
    return new Date(isoStr).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoStr;
  }
}

function GrowthBadge({ value }) {
  if (value === undefined || value === null) return null;
  const num = Number(value);
  if (Number.isNaN(num) || num === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500">
        0%
      </span>
    );
  }
  const positive = num > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-md ${
        positive
          ? "bg-emerald-50 text-emerald-700"
          : "bg-rose-50 text-rose-700"
      }`}
    >
      {positive ? (
        <TrendingUp className="w-3 h-3" />
      ) : (
        <TrendingDown className="w-3 h-3" />
      )}
      {positive ? `+${num}%` : `${num}%`}
    </span>
  );
}

function KpiCard({ title, value, previous, growth, subtitle, icon: Icon, accent = "emerald" }) {
  const accentStyles = {
    emerald: "bg-emerald-50 text-emerald-700",
    sky: "bg-sky-50 text-sky-700",
    amber: "bg-amber-50 text-amber-700",
    indigo: "bg-indigo-50 text-indigo-700",
    rose: "bg-rose-50 text-rose-700",
  };
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{title}</span>
        {Icon && (
          <div className={`p-1.5 rounded-lg shrink-0 ${accentStyles[accent] || accentStyles.emerald}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span className="text-2xl font-bold text-slate-900">{value}</span>
        {growth !== undefined && <GrowthBadge value={growth} />}
      </div>
      <div className="text-[11px] text-slate-500">
        {subtitle || (previous !== undefined ? `Prev period: ${previous}` : "")}
      </div>
    </div>
  );
}

function TrendLineChart({ title, data, series }) {
  if (!data || data.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5">
        <h3 className="font-bold text-slate-900 text-sm mb-3">{title}</h3>
        <div className="h-44 flex items-center justify-center text-xs text-slate-500">
          No trend records in this period yet.
        </div>
      </div>
    );
  }

  const width = 560;
  const height = 190;
  const padL = 36;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => series.map((s) => Number(d[s.key] || 0)))
  );

  const xFor = (idx) =>
    data.length === 1
      ? padL + innerW / 2
      : padL + (idx / (data.length - 1)) * innerW;
  const yFor = (val) => padT + innerH - (Number(val || 0) / maxVal) * innerH;

  const yTicks = [0, Math.ceil(maxVal / 2), maxVal];
  const labelStep = Math.max(1, Math.ceil(data.length / 6));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="font-bold text-slate-900 text-sm">{title}</h3>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5 text-slate-600">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
          ))}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-48 min-w-[320px]"
          role="img"
          aria-label={title}
        >
          {yTicks.map((t, i) => {
            const y = yFor(t);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeOpacity="0.45"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 6}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748b"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {series.map((s) => {
            const pts = data.map((d, i) => `${xFor(i)},${yFor(d[s.key])}`).join(" ");
            return (
              <g key={s.key}>
                <polyline
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pts}
                />
                {data.map((d, i) => (
                  <circle
                    key={i}
                    cx={xFor(i)}
                    cy={yFor(d[s.key])}
                    r="3.2"
                    fill={s.color}
                  >
                    <title>{`${d.label} · ${s.label}: ${d[s.key]}`}</title>
                  </circle>
                ))}
              </g>
            );
          })}

          {data.map((d, i) => {
            if (i % labelStep !== 0 && i !== data.length - 1) return null;
            return (
              <text
                key={i}
                x={xFor(i)}
                y={height - 6}
                textAnchor="middle"
                fontSize="10"
                fill="#64748b"
              >
                {d.label}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function ProportionCard({ title, leftLabel, leftVal, leftColor, rightLabel, rightVal, rightColor }) {
  const total = Math.max(0, Number(leftVal) + Number(rightVal));
  const leftPct = total > 0 ? Math.round((leftVal / total) * 100) : 0;
  const rightPct = total > 0 ? 100 - leftPct : 0;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-slate-900 text-sm">{title}</h3>
        <span className="text-xs text-slate-500">Total: {total}</span>
      </div>
      <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden flex">
        {total > 0 && (
          <>
            <div style={{ width: `${leftPct}%`, backgroundColor: leftColor }} title={`${leftLabel}: ${leftVal}`} />
            <div style={{ width: `${rightPct}%`, backgroundColor: rightColor }} title={`${rightLabel}: ${rightVal}`} />
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: leftColor }} />
          <div>
            <div className="font-semibold text-slate-900">
              {leftVal} ({leftPct}%)
            </div>
            <div className="text-slate-500">{leftLabel}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: rightColor }} />
          <div>
            <div className="font-semibold text-slate-900">
              {rightVal} ({rightPct}%)
            </div>
            <div className="text-slate-500">{rightLabel}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function HorizontalBarList({ title, items, labelKey, valueKey, emptyText, colorClass = "bg-emerald-600" }) {
  const max = Math.max(1, ...(items || []).map((i) => Number(i[valueKey] || 0)));
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
      <h3 className="font-bold text-slate-900 text-sm">{title}</h3>
      {!items || items.length === 0 ? (
        <p className="text-xs text-slate-500 py-4">{emptyText}</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const val = Number(item[valueKey] || 0);
            const pct = Math.round((val / max) * 100);
            return (
              <div key={item[labelKey]} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 truncate">
                    {String(item[labelKey]).replaceAll("_", " ")}
                  </span>
                  <span className="font-semibold text-slate-900">{val}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className={`h-full rounded-full ${colorClass}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AnalyticsDashboard({ isAm }) {
  const [period, setPeriod] = useState("weekly");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  // User-level analytics state
  const [userSearch, setUserSearch] = useState("");
  const [userPage, setUserPage] = useState(1);
  const [usersData, setUsersData] = useState({ total: 0, users: [] });
  const [selectedUser, setSelectedUser] = useState(null);
  const [userDetailLoading, setUserDetailLoading] = useState(false);

  // Activity timeline state
  const [activityPage, setActivityPage] = useState(1);
  const [eventFilter, setEventFilter] = useState("");
  const [activityData, setActivityData] = useState({ total: 0, items: [] });

  const loadAnalytics = useCallback(async (override = {}) => {
    const p = override.period ?? period;
    const sDate = override.startDate ?? customStart;
    const eDate = override.endDate ?? customEnd;
    if (p === "custom" && (!sDate || !eDate)) return;

    setLoading(true);
    setError("");
    try {
      const [ov, act] = await Promise.all([
        api.adminAnalyticsOverview({ period: p, startDate: sDate, endDate: eDate }),
        api.adminAnalyticsActivity({
          page: override.activityPage ?? activityPage,
          pageSize: 12,
          eventType: override.eventFilter ?? eventFilter,
          period: p,
          startDate: sDate,
          endDate: eDate,
        }),
      ]);
      setOverview(ov);
      setActivityData(act);
    } catch (err) {
      setError(err.message || "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [activityPage, customEnd, customStart, eventFilter, period]);

  const loadUsers = useCallback(async (searchTerm = userSearch, pageNum = userPage) => {
    try {
      const res = await api.adminAnalyticsUsers({
        search: searchTerm,
        page: pageNum,
        pageSize: 10,
      });
      setUsersData(res);
    } catch (err) {
      setError(err.message || "Failed to load user analytics");
    }
  }, [userPage, userSearch]);

  useEffect(() => {
    loadAnalytics();
  }, [period, activityPage, eventFilter]);

  useEffect(() => {
    loadUsers();
  }, [userPage]);

  const handleInspectUser = async (userId) => {
    setUserDetailLoading(true);
    try {
      const detail = await api.adminAnalyticsUserDetail(userId);
      setSelectedUser(detail);
    } catch (err) {
      setError(err.message || "Could not inspect user");
    } finally {
      setUserDetailLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await api.adminAnalyticsExportCsv({
        period,
        startDate: customStart,
        endDate: customEnd,
      });
    } catch (err) {
      setError(err.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  const periodOptions = [
    { id: "daily", label: isAm ? "ዕለታዊ" : "Daily" },
    { id: "weekly", label: isAm ? "ሳምንታዊ" : "Weekly" },
    { id: "monthly", label: isAm ? "ወርሃዊ" : "Monthly" },
    { id: "yearly", label: isAm ? "ዓመታዊ" : "Yearly" },
    { id: "custom", label: isAm ? "ብጁ ቀን" : "Custom" },
  ];

  const curr = overview?.current || {};
  const prev = overview?.previous || {};
  const growth = overview?.growth || {};
  const activeSummary = overview?.active_user_summary || {};
  const retention = overview?.retention || {};

  return (
    <div className="space-y-6">
      {/* Period Filters + Actions */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {periodOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setActivityPage(1);
                setPeriod(opt.id);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                period === opt.id
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {opt.label}
            </button>
          ))}

          {period === "custom" && (
            <div className="flex flex-wrap items-center gap-2 ml-1">
              <div className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Calendar className="w-3.5 h-3.5" />
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-900 bg-slate-50"
                />
                <span>to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-900 bg-slate-50"
                />
              </div>
              <button
                type="button"
                onClick={() => loadAnalytics({ period: "custom" })}
                disabled={!customStart || !customEnd}
                className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold disabled:opacity-50"
              >
                Apply
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {overview?.timezone && (
            <span className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600">
              TZ: {overview.timezone}
            </span>
          )}
          <button
            type="button"
            onClick={() => loadAnalytics()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            disabled={exporting || loading}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? "Exporting..." : "Export CSV"}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <div className="flex items-center justify-center gap-2 py-16 text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          <span>{isAm ? "የትንታኔ መረጃ በመጫን ላይ..." : "Loading analytics from database..."}</span>
        </div>
      ) : overview && (
        <>
          {/* DAU / WAU / MAU / YAU Active User Benchmarks */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              title="DAU (Daily Active)"
              value={activeSummary.dau ?? 0}
              subtitle="Distinct active users today"
              icon={UserCheck}
              accent="emerald"
            />
            <KpiCard
              title="WAU (Weekly Active)"
              value={activeSummary.wau ?? 0}
              subtitle="Distinct active users (7d)"
              icon={Users}
              accent="sky"
            />
            <KpiCard
              title="MAU (Monthly Active)"
              value={activeSummary.mau ?? 0}
              subtitle="Distinct active users (30d)"
              icon={BarChart3}
              accent="indigo"
            />
            <KpiCard
              title="YAU (Yearly Active)"
              value={activeSummary.yau ?? 0}
              subtitle="Distinct active users (365d)"
              icon={Activity}
              accent="amber"
            />
          </section>

          {/* Period Comparison KPI Grid */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <KpiCard
              title="Total Registered"
              value={curr.total_registered_users ?? 0}
              previous={prev.total_registered_users}
              growth={growth.total_registered_users}
              icon={Users}
            />
            <KpiCard
              title="New Registrations"
              value={curr.new_registrations ?? 0}
              previous={prev.new_registrations}
              growth={growth.new_registrations}
              icon={UserPlus}
              accent="sky"
            />
            <KpiCard
              title="Returning Users"
              value={curr.returning_users ?? 0}
              previous={prev.returning_users}
              growth={growth.returning_users}
              icon={UserCheck}
              accent="indigo"
            />
            <KpiCard
              title="Avg Session Duration"
              value={formatDuration(curr.average_session_duration_seconds)}
              previous={formatDuration(prev.average_session_duration_seconds)}
              growth={growth.average_session_duration_seconds}
              icon={Clock}
              accent="amber"
            />
            <KpiCard
              title="Retention / Churn"
              value={`${retention.retention_rate ?? 0}%`}
              subtitle={`Churn: ${retention.churn_rate ?? 0}% (${retention.retained_users ?? 0}/${retention.previous_active_users ?? 0})`}
              icon={Award}
              accent="emerald"
            />
          </section>

          {/* Secondary Session & Feature Summary Cards */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <KpiCard
              title="Total Sessions"
              value={curr.total_sessions ?? 0}
              previous={prev.total_sessions}
              growth={growth.total_sessions}
            />
            <KpiCard
              title="Sessions / User"
              value={curr.sessions_per_user ?? 0}
              subtitle="Authenticated sessions / active"
            />
            <KpiCard
              title="Courses & Lessons"
              value={`${curr.courses_accessed ?? 0} / ${curr.lessons_completed ?? 0}`}
              subtitle={`Viewed: ${curr.lessons_viewed ?? 0}`}
              icon={BookOpen}
            />
            <KpiCard
              title="Quizzes (Done %)"
              value={`${curr.quiz_attempts ?? 0} (${curr.quiz_completion_rate ?? 0}%)`}
              previous={prev.quiz_attempts}
              growth={growth.quiz_attempts}
            />
            <KpiCard
              title="AI Requests"
              value={curr.ai_requests ?? 0}
              previous={prev.ai_requests}
              growth={growth.ai_requests}
              subtitle={`Conversations: ${curr.ai_conversations ?? 0}`}
              icon={MessageSquare}
              accent="sky"
            />
            <KpiCard
              title="Voice (TTS / STT)"
              value={`${curr.tts_usage ?? 0} / ${curr.stt_usage ?? 0}`}
              previous={prev.voice_interactions}
              growth={growth.voice_interactions}
              icon={Volume2}
              accent="amber"
            />
          </section>

          {/* Line Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <TrendLineChart
              title="User Growth & Active Users Over Time"
              data={overview.trends}
              series={[
                { key: "total_users", label: "Total Users", color: "#059669" },
                { key: "active_users", label: "Active Users", color: "#0284c7" },
                { key: "new_registrations", label: "New Registrations", color: "#d97706" },
              ]}
            />
            <TrendLineChart
              title="AI, Learning & Voice Usage Trends"
              data={overview.trends}
              series={[
                { key: "ai_requests", label: "AI Requests", color: "#6366f1" },
                { key: "learning_events", label: "Learning Events", color: "#10b981" },
                { key: "voice_events", label: "Voice Events", color: "#f59e0b" },
              ]}
            />
          </section>

          {/* Proportions: Active vs Inactive, New vs Returning */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ProportionCard
              title="Active vs Inactive Users (Current Period)"
              leftLabel="Active Users"
              leftVal={curr.active_users ?? 0}
              leftColor="#10b981"
              rightLabel="Inactive Users"
              rightVal={curr.inactive_users ?? 0}
              rightColor="#94a3b8"
            />
            <ProportionCard
              title="New vs Returning Active Users"
              leftLabel="New Active Users"
              leftVal={curr.new_active_users ?? 0}
              leftColor="#0ea5e9"
              rightLabel="Returning Users"
              rightVal={curr.returning_users ?? 0}
              rightColor="#6366f1"
            />
          </section>

          {/* Features, AI Features, and Language Usage Distribution */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <HorizontalBarList
              title="Top Platform Features"
              items={overview.top_features}
              labelKey="feature"
              valueKey="count"
              emptyText="No feature events recorded in this period."
              colorClass="bg-emerald-600"
            />
            <HorizontalBarList
              title="AI Feature Breakdown"
              items={overview.top_ai_features}
              labelKey="feature"
              valueKey="count"
              emptyText="No AI usage events in this period."
              colorClass="bg-indigo-600"
            />

            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900 text-sm inline-flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-emerald-600" />
                  Language Selection Usage
                </h3>
                <span className="text-[11px] text-slate-400">Events / Prefs</span>
              </div>
              <div className="space-y-2.5">
                {(overview.language_distribution || []).map((lang) => (
                  <div key={lang.code} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {lang.native_name}{" "}
                        <span className="text-slate-400">({lang.name})</span>
                      </span>
                      <span className="font-semibold text-slate-900">
                        {lang.event_count} ({lang.share_percent}%) · {lang.preference_count} users
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500"
                        style={{ width: `${lang.share_percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 pt-1">
                Reflects interface/explanation selections and stored preferences, not user fluency.
              </p>
            </div>
          </section>

          {/* Learning & Voice Engagement Strip */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
            <h3 className="font-bold text-slate-900 text-sm mb-3">
              Learning Engagement & Voice Summary
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-slate-500">Courses Opened</div>
                <div className="text-lg font-bold text-slate-900">{curr.courses_accessed ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-slate-500">Lessons Viewed</div>
                <div className="text-lg font-bold text-slate-900">{curr.lessons_viewed ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-slate-500">Lessons Done</div>
                <div className="text-lg font-bold text-slate-900">{curr.lessons_completed ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-slate-500">Total Learning Time</div>
                <div className="text-lg font-bold text-slate-900">
                  {formatDuration(curr.total_learning_time_seconds)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-slate-500">Quiz Pass Rate</div>
                <div className="text-lg font-bold text-slate-900">{curr.quiz_completion_rate ?? 0}%</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-slate-500">TTS Playback</div>
                <div className="text-lg font-bold text-slate-900">{curr.tts_usage ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-slate-500">STT Voice Input</div>
                <div className="text-lg font-bold text-slate-900 inline-flex items-center gap-1">
                  <Mic className="w-3.5 h-3.5 text-emerald-600" />
                  {curr.stt_usage ?? 0}
                </div>
              </div>
            </div>
          </section>

          {/* Individual User Analytics Table */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">User-Level Activity Analytics</h3>
                <p className="text-xs text-slate-500">
                  Aggregated engagement stats per registered user (private messages & tokens excluded).
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setUserPage(1);
                  loadUsers(userSearch, 1);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Filter by email..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50 text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
                >
                  Search
                </button>
              </form>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-slate-50 text-left text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">User</th>
                    <th className="px-4 py-2.5 font-semibold">Joined</th>
                    <th className="px-4 py-2.5 font-semibold">Last Active</th>
                    <th className="px-4 py-2.5 font-semibold">Sessions</th>
                    <th className="px-4 py-2.5 font-semibold">Time</th>
                    <th className="px-4 py-2.5 font-semibold">Lessons</th>
                    <th className="px-4 py-2.5 font-semibold">AI</th>
                    <th className="px-4 py-2.5 font-semibold">Quizzes</th>
                    <th className="px-4 py-2.5 font-semibold">Lang</th>
                    <th className="px-4 py-2.5 font-semibold">Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {usersData.users.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-xs text-slate-500">
                        No users match your filter.
                      </td>
                    </tr>
                  ) : (
                    usersData.users.map((u) => (
                      <tr key={u.user_id} className="border-t border-slate-100">
                        <td className="px-4 py-2.5 text-slate-900 font-medium">{u.email}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(u.registration_date)}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(u.last_active_date)}
                        </td>
                        <td className="px-4 py-2.5">{u.total_sessions}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {formatDuration(u.total_learning_time_seconds)}
                        </td>
                        <td className="px-4 py-2.5">{u.lessons_completed}</td>
                        <td className="px-4 py-2.5">{u.ai_feature_usage}</td>
                        <td className="px-4 py-2.5">
                          {u.quiz_completions}/{u.quiz_attempts}
                        </td>
                        <td className="px-4 py-2.5 uppercase text-xs font-semibold">
                          {u.preferred_language}
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => handleInspectUser(u.user_id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {usersData.total > 10 && (
              <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Page {userPage} · {usersData.total} total users
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={userPage <= 1}
                    onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={userPage * 10 >= usersData.total}
                    onClick={() => setUserPage((p) => p + 1)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Recent Activity Timeline */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-slate-900 text-sm">Recent Activity Timeline</h3>
              <select
                value={eventFilter}
                onChange={(e) => {
                  setActivityPage(1);
                  setEventFilter(e.target.value);
                }}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-slate-50 text-slate-900"
              >
                <option value="">All Event Types</option>
                <option value="UserRegistered">UserRegistered</option>
                <option value="UserLogin">UserLogin</option>
                <option value="CourseOpened">CourseOpened</option>
                <option value="LessonOpened">LessonOpened</option>
                <option value="LessonCompleted">LessonCompleted</option>
                <option value="QuizAttempted">QuizAttempted</option>
                <option value="QuizCompleted">QuizCompleted</option>
                <option value="AITutorUsed">AITutorUsed</option>
                <option value="TextToSpeechUsed">TextToSpeechUsed</option>
                <option value="SpeechToTextUsed">SpeechToTextUsed</option>
                <option value="LanguageChanged">LanguageChanged</option>
              </select>
            </div>

            {activityData.items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No activity events found for the selected period/filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {activityData.items.map((ev) => (
                  <div
                    key={ev.event_id}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-semibold">
                        {ev.event_type}
                      </span>
                      <span className="text-slate-900 font-medium truncate">
                        {ev.user_email}
                      </span>
                      <span className="text-slate-500">
                        feature: {ev.feature_name}
                        {ev.language_code ? ` · lang: ${ev.language_code}` : ""}
                      </span>
                    </div>
                    <span className="text-slate-400 whitespace-nowrap">
                      {formatDate(ev.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activityData.total > 12 && (
              <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Page {activityPage} · {activityData.total} events
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={activityPage <= 1}
                    onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={activityPage * 12 >= activityData.total}
                    onClick={() => setActivityPage((p) => p + 1)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      {/* User Detail Modal */}
      {(selectedUser || userDetailLoading) && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-5 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base truncate">
                {selectedUser ? selectedUser.email : "Loading user details..."}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {userDetailLoading && !selectedUser ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
              </div>
            ) : selectedUser && (
              <div className="space-y-4 pt-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <div className="text-slate-500">Sessions</div>
                    <div className="font-bold text-sm text-slate-900">{selectedUser.total_sessions}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <div className="text-slate-500">Learning Time</div>
                    <div className="font-bold text-sm text-slate-900">
                      {formatDuration(selectedUser.total_learning_time_seconds)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <div className="text-slate-500">Preferred Lang</div>
                    <div className="font-bold text-sm text-slate-900 uppercase">
                      {selectedUser.preferred_language}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <div className="text-slate-500">Courses Opened</div>
                    <div className="font-bold text-sm text-slate-900">{selectedUser.courses_accessed}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <div className="text-slate-500">Lessons Done</div>
                    <div className="font-bold text-sm text-slate-900">{selectedUser.lessons_completed}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <div className="text-slate-500">AI / TTS / STT</div>
                    <div className="font-bold text-sm text-slate-900">
                      {selectedUser.ai_feature_usage} / {selectedUser.tts_usage} / {selectedUser.stt_usage}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-semibold text-slate-800 mb-2">Recent Activity</h4>
                  {selectedUser.recent_activity?.length === 0 ? (
                    <p className="text-slate-500">No recorded events yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedUser.recent_activity.map((ev) => (
                        <div
                          key={ev.event_id}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50"
                        >
                          <span className="font-medium text-slate-800">
                            {ev.event_type} ({ev.feature_name})
                          </span>
                          <span className="text-slate-400">{formatDate(ev.timestamp)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

