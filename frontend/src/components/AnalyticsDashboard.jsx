import React, { useCallback, useEffect, useId, useState } from "react";
import {
  Activity,
  Award,
  Calendar,
  Clock,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "../services/api";

const FEATURE_LABELS = {
  ai_tutor: "AI Tutor",
  chat: "Text Tutor",
  voice: "Voice Tutor",
  voice_tts: "Read Aloud (TTS)",
  speech_to_text: "Voice Input (STT)",
  topics: "Topics & Courses",
  lessons: "Lessons",
  quizzes: "Quizzes",
  preferences: "Language Settings",
  language_selector: "Language Picker",
  auth: "Sign-In & Accounts",
  session: "Sessions",
  dashboard: "Learner Dashboard",
};

const EVENT_COPY = {
  UserRegistered: "Created a SkillVolt account",
  UserLogin: "Signed in",
  CourseOpened: "Opened a course topic",
  LessonOpened: "Started a lesson",
  LessonCompleted: "Completed a lesson",
  QuizAttempted: "Attempted a quiz",
  QuizCompleted: "Passed a quiz",
  AITutorUsed: "Asked the AI Tutor",
  TextToSpeechUsed: "Listened with Read-Aloud",
  SpeechToTextUsed: "Spoke using Voice Mic",
  LanguageChanged: "Changed learning language",
  LearningSessionStarted: "Started a study session",
  LearningSessionEnded: "Ended a study session",
};

function humanizeFeature(name = "") {
  const key = String(name).trim().toLowerCase();
  if (FEATURE_LABELS[key]) return FEATURE_LABELS[key];
  return String(name).replaceAll("_", " ");
}

function humanizeEvent(eventType = "") {
  return EVENT_COPY[eventType] || String(eventType);
}

function getInitials(email = "") {
  if (!email || email === "Guest") return "G";
  const local = String(email).split("@")[0] || "U";
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return local.slice(0, 2).toUpperCase();
}

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (sec === 0) return "0s";
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins < 60) return remSec ? `${mins}m ${remSec}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

function formatDate(isoStr, timeZone) {
  if (!isoStr) return "—";
  try {
    return new Date(isoStr).toLocaleString(undefined, {
      ...(timeZone ? { timeZone } : {}),
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoStr;
  }
}

function formatDateRange(startIso, endIso, timeZone) {
  if (!startIso || !endIso) return "";
  try {
    const fmt = new Intl.DateTimeFormat(undefined, {
      ...(timeZone ? { timeZone } : {}),
      month: "short",
      day: "numeric",
    });
    const startStr = fmt.format(new Date(startIso));
    const endStr = fmt.format(new Date(endIso));
    return startStr === endStr ? startStr : `${startStr} – ${endStr}`;
  } catch {
    return "";
  }
}

function formatTimezoneCity(tz = "") {
  if (!tz) return "Local time";
  const city = tz.split("/").pop() || tz;
  return `${city.replaceAll("_", " ")} time`;
}

function DeltaNote({ value, label = "vs prior" }) {
  if (value === undefined || value === null) return null;
  const num = Number(value);
  if (Number.isNaN(num)) return null;
  if (num === 0) {
    return <span className="text-xs text-slate-400">No change {label}</span>;
  }
  const up = num > 0;
  return (
    <span
      className={`text-xs font-medium tabular-nums ${
        up ? "text-emerald-700" : "text-rose-700"
      }`}
    >
      {up ? `+${num}%` : `${num}%`} {label}
    </span>
  );
}

function InteractiveTrendChart({ title, subtitle, data, series }) {
  const gradId = useId().replace(/:/g, "");
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [hiddenKeys, setHiddenKeys] = useState(() => new Set());

  const visibleSeries = series.filter((s) => !hiddenKeys.has(s.key));
  const toggleSeries = (key) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else if (next.size < series.length - 1) {
        next.add(key);
      }
      return next;
    });
  };

  if (!data || data.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5">
        <h3 className="font-semibold text-slate-900 text-sm">{title}</h3>
        <div className="h-48 flex items-center justify-center text-xs text-slate-500">
          No recorded activity in this window yet.
        </div>
      </div>
    );
  }

  const width = 580;
  const height = 200;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const activeSeries = visibleSeries.length > 0 ? visibleSeries : [series[0]];
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => activeSeries.map((s) => Number(d[s.key] || 0)))
  );

  const xFor = (idx) =>
    data.length === 1
      ? padL + innerW / 2
      : padL + (idx / (data.length - 1)) * innerW;
  const yFor = (val) => padT + innerH - (Number(val || 0) / maxVal) * innerH;

  const yTicks = [0, Math.ceil(maxVal / 2), maxVal];
  const labelStep = Math.max(1, Math.ceil(data.length / 6));
  const hoveredPoint = hoveredIdx !== null ? data[hoveredIdx] : null;
  const primary = activeSeries[0];
  const primaryLinePts = data.map((d, i) => `${xFor(i)},${yFor(d[primary.key])}`).join(" ");
  const areaPts = `${xFor(0)},${padT + innerH} ${primaryLinePts} ${xFor(data.length - 1)},${padT + innerH}`;
  const slotWidth = data.length > 1 ? innerW / (data.length - 1) : innerW;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900 text-sm">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5 min-h-[16px]">
            {hoveredPoint ? (
              <span className="text-slate-800 font-medium tabular-nums">
                {hoveredPoint.label} ·{" "}
                {activeSeries
                  .map((s) => `${s.label}: ${hoveredPoint[s.key] ?? 0}`)
                  .join(" · ")}
              </span>
            ) : (
              subtitle
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {series.map((s) => {
            const isHidden = hiddenKeys.has(s.key);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleSeries(s.key)}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border transition ${
                  isHidden
                    ? "border-slate-200 text-slate-400 opacity-60"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{ backgroundColor: s.color }}
                />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-48 min-w-[320px] select-none"
          role="img"
          aria-label={title}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={primary.color} stopOpacity="0.16" />
              <stop offset="100%" stopColor={primary.color} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {yTicks.map((t, i) => {
            const y = yFor(t);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#94a3b8"
                  strokeOpacity="0.22"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="#94a3b8"
                >
                  {t}
                </text>
              </g>
            );
          })}

          {data.length > 1 && (
            <polygon points={areaPts} fill={`url(#${gradId})`} />
          )}

          {hoveredIdx !== null && (
            <line
              x1={xFor(hoveredIdx)}
              y1={padT}
              x2={xFor(hoveredIdx)}
              y2={padT + innerH}
              stroke="#94a3b8"
              strokeOpacity="0.45"
              strokeDasharray="3 3"
            />
          )}

          {activeSeries.map((s) => {
            const pts = data.map((d, i) => `${xFor(i)},${yFor(d[s.key])}`).join(" ");
            return (
              <g key={s.key}>
                <polyline
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pts}
                />
                {data.map((d, i) => {
                  const isActive = hoveredIdx === i;
                  return (
                    <circle
                      key={i}
                      cx={xFor(i)}
                      cy={yFor(d[s.key])}
                      r={isActive ? 4.5 : 2.5}
                      fill={s.color}
                    />
                  );
                })}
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
                fill="#94a3b8"
              >
                {d.label}
              </text>
            );
          })}

          {data.map((d, i) => {
            const cx = xFor(i);
            const left = Math.max(padL, cx - slotWidth / 2);
            const right = Math.min(width - padR, cx + slotWidth / 2);
            return (
              <rect
                key={`hit-${i}`}
                x={left}
                y={padT}
                width={Math.max(8, right - left)}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(i)}
              />
            );
          })}
        </svg>
      </div>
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

  // Bottom workspace view ("learners" | "activity")
  const [peopleTab, setPeopleTab] = useState("learners");

  // User-level analytics state
  const [userSearch, setUserSearch] = useState("");
  const [userPage, setUserPage] = useState(1);
  const [usersData, setUsersData] = useState({ total: 0, users: [] });
  const [selectedUser, setSelectedUser] = useState(null);
  const [userDetailLoading, setUserDetailLoading] = useState(false);

  // Activity feed state
  const [activityPage, setActivityPage] = useState(1);
  const [eventFilter, setEventFilter] = useState("");
  const [activityData, setActivityData] = useState({ total: 0, items: [] });

  const loadAnalytics = useCallback(
    async (override = {}) => {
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
        setError(err.message || "Could not load analytics right now.");
      } finally {
        setLoading(false);
      }
    },
    [activityPage, customEnd, customStart, eventFilter, period]
  );

  const loadUsers = useCallback(
    async (searchTerm = userSearch, pageNum = userPage) => {
      try {
        const res = await api.adminAnalyticsUsers({
          search: searchTerm,
          page: pageNum,
          pageSize: 10,
        });
        setUsersData(res);
      } catch (err) {
        setError(err.message || "Failed to load learner metrics.");
      }
    },
    [userPage, userSearch]
  );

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
      setError(err.message || "Could not load learner profile.");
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
      setError(err.message || "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  const periodOptions = [
    { id: "daily", label: isAm ? "ዛሬ" : "Today" },
    { id: "weekly", label: isAm ? "7 ቀናት" : "7 days" },
    { id: "monthly", label: isAm ? "30 ቀናት" : "30 days" },
    { id: "yearly", label: isAm ? "1 ዓመት" : "12 months" },
    { id: "custom", label: isAm ? "ብጁ" : "Custom" },
  ];

  const curr = overview?.current || {};
  const prev = overview?.previous || {};
  const growth = overview?.growth || {};
  const activeSummary = overview?.active_user_summary || {};
  const retention = overview?.retention || {};
  const tz = overview?.timezone;

  const rangeText = overview?.range
    ? `${formatDateRange(overview.range.start, overview.range.end, tz)} · ${formatTimezoneCity(tz)}`
    : formatTimezoneCity(tz);

  const totalUsersPool = Math.max(
    1,
    Number(curr.active_users || 0) + Number(curr.inactive_users || 0)
  );
  const activePct = Math.round((Number(curr.active_users || 0) / totalUsersPool) * 100);

  const activeMixTotal = Math.max(
    1,
    Number(curr.new_active_users || 0) + Number(curr.returning_users || 0)
  );
  const returningPct = Math.round((Number(curr.returning_users || 0) / activeMixTotal) * 100);

  const topFeaturesMax = Math.max(
    1,
    ...(overview?.top_features || []).map((f) => Number(f.count || 0))
  );

  return (
    <div className="space-y-6">
      {/* Top Intro + Period Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            {isAm ? "የመማሪያ መድረክ እንቅስቃሴ" : "Learning & Platform Pulse"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {rangeText}
            {overview?.range ? " · compared with prior period" : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center bg-slate-100 p-1 rounded-xl gap-0.5">
            {periodOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setActivityPage(1);
                  setPeriod(opt.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                  period === opt.id
                    ? "bg-white border-slate-200 text-slate-900 shadow-xs"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadAnalytics()}
            title="Refresh metrics"
            aria-label="Refresh metrics"
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            disabled={exporting || loading}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-medium text-slate-800 transition"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>{exporting ? "Exporting..." : "Export CSV"}</span>
          </button>
        </div>
      </div>

      {period === "custom" && (
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
            Choose custom range:
          </span>
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 bg-slate-50"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 bg-slate-50"
          />
          <button
            type="button"
            onClick={() => loadAnalytics({ period: "custom" })}
            disabled={!customStart || !customEnd}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-50 transition"
          >
            Apply range
          </button>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-xl px-4 py-3">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
          <span>{isAm ? "መረጃውን በማዘጋጀት ላይ..." : "Gathering live activity records..."}</span>
        </div>
      ) : (
        overview && (
          <>
            {/* Full-Width High-Impact KPI Cards */}
            <section className="space-y-4">
              {/* 1. Full-Width Audience Hero KPI Card: DAU / WAU / MAU / YAU */}
              <div className="w-full bg-white border border-emerald-200 border-l-4 border-l-emerald-600 rounded-2xl p-5 sm:p-6 shadow-sm">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-4 flex items-start gap-4">
                    <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Activity className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                        Daily Active Learners (DAU)
                      </div>
                      <div className="mt-1 flex items-baseline gap-3 flex-wrap">
                        <span className="text-4xl sm:text-5xl font-bold tracking-tight tabular-nums text-slate-900">
                          {activeSummary.dau ?? 0}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          distinct today
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Verified study actions only — refreshes excluded
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        label: "Weekly Active (WAU)",
                        sub: "Last 7 days",
                        val: activeSummary.wau ?? 0,
                      },
                      {
                        label: "Monthly Active (MAU)",
                        sub: "Last 30 days",
                        val: activeSummary.mau ?? 0,
                      },
                      {
                        label: "Yearly Active (YAU)",
                        sub: "Last 365 days",
                        val: activeSummary.yau ?? 0,
                      },
                    ].map((tier) => {
                      const base = Math.max(1, Number(activeSummary.yau || 0));
                      const pct = Math.min(100, Math.round((Number(tier.val || 0) / base) * 100));
                      return (
                        <div
                          key={tier.label}
                          className="rounded-xl bg-slate-50 border border-slate-100 p-4 flex flex-col justify-between gap-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-600">
                              {tier.label}
                            </span>
                            <span className="text-[11px] text-slate-400">{tier.sub}</span>
                          </div>
                          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                            {tier.val}
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-600 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 2. Full-Width KPI Card: Period Active Users, Retention & Returning Split */}
              <div className="w-full bg-white border border-slate-200 border-l-4 border-l-amber-500 rounded-2xl p-5 sm:p-6 shadow-sm">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-4 flex items-start gap-4">
                    <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                      <Award className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Active in Selected Period
                      </div>
                      <div className="mt-1 flex items-center gap-2.5 flex-wrap">
                        <span className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-slate-900">
                          {curr.active_users ?? 0}
                        </span>
                        {growth.active_users !== undefined && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold tabular-nums border ${
                              Number(growth.active_users) > 0
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : Number(growth.active_users) < 0
                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                  : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {Number(growth.active_users) > 0 && <TrendingUp className="w-3.5 h-3.5" />}
                            {Number(growth.active_users) < 0 && <TrendingDown className="w-3.5 h-3.5" />}
                            {Number(growth.active_users) > 0
                              ? `+${growth.active_users}%`
                              : `${growth.active_users}%`}{" "}
                            vs prior
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        Previous period: {prev.active_users ?? 0} active learners
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-5 grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">Returning</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-1">
                        {curr.returning_users ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">New Active</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-1">
                        {curr.new_active_users ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">Retention Rate</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-emerald-700 mt-1">
                        {retention.retention_rate ?? 0}%
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600">Returning vs First-Time</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {returningPct}% / {100 - returningPct}%
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                      <div className="h-full bg-emerald-600" style={{ width: `${returningPct}%` }} />
                      <div className="h-full bg-amber-500" style={{ width: `${100 - returningPct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>Churn: {retention.churn_rate ?? 0}%</span>
                      <span>
                        Kept: {retention.retained_users ?? 0}/{retention.previous_active_users ?? 0}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Full-Width KPI Card: Registered Learners & Signups */}
              <div className="w-full bg-white border border-slate-200 border-l-4 border-l-sky-500 rounded-2xl p-5 sm:p-6 shadow-sm">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-4 flex items-start gap-4">
                    <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 flex items-center justify-center shrink-0">
                      <UserPlus className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Total Registered Learners
                      </div>
                      <div className="mt-1 flex items-center gap-2.5 flex-wrap">
                        <span className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-slate-900">
                          {curr.total_registered_users ?? 0}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                          +{curr.new_registrations ?? 0} new
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        Prior period signups: {prev.new_registrations ?? 0}{" "}
                        {growth.new_registrations !== undefined
                          ? `(${Number(growth.new_registrations) > 0 ? `+${growth.new_registrations}%` : `${growth.new_registrations}%`})`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-5 grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">New Signups</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-1">
                        {curr.new_registrations ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">Active Base</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-emerald-700 mt-1">
                        {curr.active_users ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">Inactive Base</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-700 mt-1">
                        {curr.inactive_users ?? 0}
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600">Active Share of Accounts</span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {activePct}% active
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-emerald-600" style={{ width: `${activePct}%` }} />
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {curr.active_users ?? 0} engaged out of {curr.total_registered_users ?? 0} accounts
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Full-Width KPI Card: Sessions, Time & Engagement Output */}
              <div className="w-full bg-white border border-slate-200 border-l-4 border-l-emerald-500 rounded-2xl p-5 sm:p-6 shadow-sm">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-4 flex items-start gap-4">
                    <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Average Session Duration
                      </div>
                      <div className="mt-1 flex items-center gap-2.5 flex-wrap">
                        <span className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-slate-900">
                          {formatDuration(curr.average_session_duration_seconds)}
                        </span>
                        <DeltaNote value={growth.average_session_duration_seconds} />
                      </div>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        Total study time: {formatDuration(curr.total_learning_time_seconds)}
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">Total Sessions</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-1">
                        {curr.total_sessions ?? 0}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {curr.sessions_per_user ?? 0} / active user
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">Lessons Done</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-1">
                        {curr.lessons_completed ?? 0}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {curr.courses_accessed ?? 0} courses opened
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">Quiz Pass Rate</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-1">
                        {curr.quiz_completion_rate ?? 0}%
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {curr.quiz_completions ?? 0}/{curr.quiz_attempts ?? 0} attempts
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <div className="text-[11px] font-medium text-slate-500">AI & Voice</div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 mt-1">
                        {curr.ai_requests ?? 0} AI
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {curr.voice_interactions ?? 0} voice ({curr.tts_usage ?? 0} TTS / {curr.stt_usage ?? 0} Mic)
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Interactive Trend Charts */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <InteractiveTrendChart
                title="Learner Growth & Reach"
                subtitle="Hover any point to inspect counts; click legend items to toggle."
                data={overview.trends}
                series={[
                  { key: "active_users", label: "Active Users", color: "#059669" },
                  { key: "new_registrations", label: "New Signups", color: "#d97706" },
                  { key: "total_users", label: "Total Accounts", color: "#64748b" },
                ]}
              />
              <InteractiveTrendChart
                title="Tutor, Lessons & Voice Activity"
                subtitle="Meaningful study actions recorded across conversations, quizzes, and audio."
                data={overview.trends}
                series={[
                  { key: "ai_requests", label: "AI Tutor", color: "#059669" },
                  { key: "learning_events", label: "Lessons & Quizzes", color: "#d97706" },
                  { key: "voice_events", label: "Voice (TTS/STT)", color: "#64748b" },
                ]}
              />
            </section>

            {/* Asymmetric Usage Narrative + Language Reach */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left 7 Cols: How People Use SkillVolt */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-slate-900 text-sm">
                      How Learners Use SkillVolt
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Combined study, AI tutor, and voice activity in this period.
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-600 tabular-nums">
                    Total study time: {formatDuration(curr.total_learning_time_seconds)}
                  </span>
                </div>

                {/* Single clean 4-stat inline ledger (no duplicate boxes) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 text-xs">
                  <div>
                    <div className="text-slate-500">Courses & Lessons</div>
                    <div className="text-base font-semibold tabular-nums text-slate-900 mt-0.5">
                      {curr.courses_accessed ?? 0} / {curr.lessons_completed ?? 0}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {curr.lessons_viewed ?? 0} viewed
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Quizzes</div>
                    <div className="text-base font-semibold tabular-nums text-slate-900 mt-0.5">
                      {curr.quiz_attempts ?? 0} tries
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {curr.quiz_completion_rate ?? 0}% passed ({curr.quiz_completions ?? 0})
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">AI Tutor</div>
                    <div className="text-base font-semibold tabular-nums text-slate-900 mt-0.5">
                      {curr.ai_requests ?? 0} prompts
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {curr.ai_conversations ?? 0} conversations
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Voice Learning</div>
                    <div className="text-base font-semibold tabular-nums text-slate-900 mt-0.5">
                      {curr.tts_usage ?? 0} TTS · {curr.stt_usage ?? 0} Mic
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {curr.voice_interactions ?? 0} total interactions
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                  {/* Top Features */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Most Used Areas
                    </h3>
                    {!overview.top_features || overview.top_features.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">
                        No feature events recorded yet.
                      </p>
                    ) : (
                      overview.top_features.slice(0, 6).map((item) => {
                        const pct = Math.round((Number(item.count || 0) / topFeaturesMax) * 100);
                        return (
                          <div key={item.feature} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-slate-700">
                                {humanizeFeature(item.feature)}
                              </span>
                              <span className="font-medium tabular-nums text-slate-900">
                                {item.count}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-600"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* AI Feature Mix */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-700">
                      How the AI Tutor Was Used
                    </h3>
                    {!overview.top_ai_features || overview.top_ai_features.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">
                        No AI questions asked in this period.
                      </p>
                    ) : (
                      (() => {
                        const aiMax = Math.max(
                          1,
                          ...overview.top_ai_features.map((f) => Number(f.count || 0))
                        );
                        return overview.top_ai_features.map((item) => {
                          const pct = Math.round((Number(item.count || 0) / aiMax) * 100);
                          return (
                            <div key={item.feature} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-700">{item.feature}</span>
                                <span className="font-medium tabular-nums text-slate-900">
                                  {item.count}
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-amber-500"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        });
                      })()
                    )}
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Languages */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-semibold text-slate-900 text-sm">
                        Language Choices
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Usage share & saved profile defaults.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {(overview.language_distribution || []).map((lang) => (
                      <div key={lang.code} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-900">
                            {lang.native_name}
                            {lang.native_name !== lang.name && (
                              <span className="text-slate-400 font-normal ml-1">
                                ({lang.name})
                              </span>
                            )}
                          </span>
                          <span className="tabular-nums text-slate-700 shrink-0">
                            {lang.event_count} ({lang.share_percent}%) · {lang.preference_count} users
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{ width: `${lang.share_percent}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                  Tracks chosen explanation languages only — not a measure of spoken fluency.
                </p>
              </div>
            </section>

            {/* Focused People & Activity Workspace */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl gap-0.5">
                  <button
                    type="button"
                    onClick={() => setPeopleTab("learners")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                      peopleTab === "learners"
                        ? "bg-white border-slate-200 text-slate-900 shadow-xs"
                        : "border-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Learners ({usersData.total ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeopleTab("activity")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                      peopleTab === "activity"
                        ? "bg-white border-slate-200 text-slate-900 shadow-xs"
                        : "border-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Live Activity ({activityData.total ?? 0})
                  </button>
                </div>

                {peopleTab === "learners" ? (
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
                        placeholder="Search by email..."
                        className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                    >
                      Filter
                    </button>
                  </form>
                ) : (
                  <select
                    value={eventFilter}
                    onChange={(e) => {
                      setActivityPage(1);
                      setEventFilter(e.target.value);
                    }}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="">All Activity Types</option>
                    <option value="UserRegistered">Account Created</option>
                    <option value="UserLogin">Signed In</option>
                    <option value="AITutorUsed">Asked AI Tutor</option>
                    <option value="CourseOpened">Opened Course</option>
                    <option value="LessonOpened">Started Lesson</option>
                    <option value="LessonCompleted">Completed Lesson</option>
                    <option value="QuizAttempted">Attempted Quiz</option>
                    <option value="QuizCompleted">Passed Quiz</option>
                    <option value="TextToSpeechUsed">Played Read-Aloud</option>
                    <option value="SpeechToTextUsed">Used Voice Mic</option>
                    <option value="LanguageChanged">Changed Language</option>
                  </select>
                )}
              </div>

              {peopleTab === "learners" ? (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm">
                      <thead className="bg-slate-50 text-left text-xs text-slate-500 border-b border-slate-100">
                        <tr>
                          <th className="px-5 py-3 font-medium">Learner</th>
                          <th className="px-4 py-3 font-medium">Last Active</th>
                          <th className="px-4 py-3 font-medium">Sessions</th>
                          <th className="px-4 py-3 font-medium">Time</th>
                          <th className="px-4 py-3 font-medium">Lessons</th>
                          <th className="px-4 py-3 font-medium">AI</th>
                          <th className="px-4 py-3 font-medium">Quizzes</th>
                          <th className="px-4 py-3 font-medium">Lang</th>
                          <th className="px-5 py-3 font-medium text-right">Profile</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {usersData.users.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="px-5 py-10 text-center text-xs text-slate-500">
                              No learners match your filter.
                            </td>
                          </tr>
                        ) : (
                          usersData.users.map((u) => (
                            <tr key={u.user_id} className="hover:bg-slate-50 transition">
                              <td className="px-5 py-3">
                                <div className="flex items-center gap-2.5">
                                  <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                                    {getInitials(u.email)}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-slate-900 font-medium truncate">
                                      {u.email}
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                      Joined {formatDate(u.registration_date, tz)}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                                {formatDate(u.last_active_date, tz)}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-slate-800">
                                {u.total_sessions}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-slate-800 whitespace-nowrap">
                                {formatDuration(u.total_learning_time_seconds)}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-slate-800">
                                {u.lessons_completed}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-slate-800">
                                {u.ai_feature_usage}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-slate-800">
                                {u.quiz_completions}/{u.quiz_attempts}
                              </td>
                              <td className="px-4 py-3 uppercase text-xs font-medium text-slate-600">
                                {u.preferred_language}
                              </td>
                              <td className="px-5 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleInspectUser(u.user_id)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {usersData.total > 10 && (
                    <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span className="tabular-nums">
                        Page {userPage} · {usersData.total} learners
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={userPage <= 1}
                          onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
                        >
                          Previous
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
                </>
              ) : (
                <>
                  {activityData.items.length === 0 ? (
                    <div className="px-5 py-10 text-center text-xs text-slate-500">
                      No recorded events match this period or filter yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {activityData.items.map((ev) => (
                        <div
                          key={ev.event_id}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                              {getInitials(ev.user_email)}
                            </span>
                            <div className="min-w-0">
                              <div className="text-slate-900 font-medium truncate">
                                {ev.user_email}{" "}
                                <span className="font-normal text-slate-600">
                                  · {humanizeEvent(ev.event_type)}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {humanizeFeature(ev.feature_name)}
                                {ev.language_code ? ` · Language: ${ev.language_code.toUpperCase()}` : ""}
                              </div>
                            </div>
                          </div>
                          <span className="text-slate-400 tabular-nums whitespace-nowrap">
                            {formatDate(ev.timestamp, tz)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activityData.total > 12 && (
                    <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span className="tabular-nums">
                        Page {activityPage} · {activityData.total} events
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={activityPage <= 1}
                          onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
                        >
                          Previous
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
                </>
              )}
            </section>
          </>
        )
      )}

      {/* Privacy-Safe Learner Engagement Modal */}
      {(selectedUser || userDetailLoading) && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-xl max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3 min-w-0">
                {selectedUser && (
                  <span className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold inline-flex items-center justify-center shrink-0">
                    {getInitials(selectedUser.email)}
                  </span>
                )}
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 text-sm sm:text-base truncate">
                    {selectedUser ? selectedUser.email : "Loading learner profile..."}
                  </h3>
                  {selectedUser && (
                    <p className="text-xs text-slate-500">
                      Joined {formatDate(selectedUser.registration_date, tz)} · Prefers{" "}
                      <span className="uppercase font-medium">
                        {selectedUser.preferred_language}
                      </span>
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {userDetailLoading && !selectedUser ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
              </div>
            ) : (
              selectedUser && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50">
                      <div className="text-slate-500">Sessions</div>
                      <div className="font-semibold text-sm tabular-nums text-slate-900 mt-0.5">
                        {selectedUser.total_sessions}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50">
                      <div className="text-slate-500">Learning Time</div>
                      <div className="font-semibold text-sm tabular-nums text-slate-900 mt-0.5">
                        {formatDuration(selectedUser.total_learning_time_seconds)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50">
                      <div className="text-slate-500">Courses / Lessons</div>
                      <div className="font-semibold text-sm tabular-nums text-slate-900 mt-0.5">
                        {selectedUser.courses_accessed} / {selectedUser.lessons_completed}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50">
                      <div className="text-slate-500">AI Tutor</div>
                      <div className="font-semibold text-sm tabular-nums text-slate-900 mt-0.5">
                        {selectedUser.ai_feature_usage} prompts
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50">
                      <div className="text-slate-500">Quizzes Passed</div>
                      <div className="font-semibold text-sm tabular-nums text-slate-900 mt-0.5">
                        {selectedUser.quiz_completions}/{selectedUser.quiz_attempts}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50">
                      <div className="text-slate-500">Voice (TTS / Mic)</div>
                      <div className="font-semibold text-sm tabular-nums text-slate-900 mt-0.5">
                        {selectedUser.tts_usage} / {selectedUser.stt_usage}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-700 mb-2">
                      Recent Activity (Private chat text excluded)
                    </h4>
                    {selectedUser.recent_activity?.length === 0 ? (
                      <p className="text-xs text-slate-500">No recorded events yet.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden text-xs">
                        {selectedUser.recent_activity.map((ev) => (
                          <div
                            key={ev.event_id}
                            className="px-3 py-2 flex items-center justify-between gap-2 bg-slate-50"
                          >
                            <span className="text-slate-800 truncate">
                              {humanizeEvent(ev.event_type)}
                              <span className="text-slate-400">
                                {" "}
                                · {humanizeFeature(ev.feature_name)}
                              </span>
                            </span>
                            <span className="text-slate-400 tabular-nums shrink-0">
                              {formatDate(ev.timestamp, tz)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
