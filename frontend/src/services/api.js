const API_BASE = "/api/v1";
const SESSION_IDLE_MS = 30 * 60 * 1000;
const SESSION_ID_KEY = "skillvolt_session_id";
const SESSION_TS_KEY = "skillvolt_session_last_at";

export function getToken() {
  return localStorage.getItem("skillvolt_token");
}

/**
 * Shared browser session ID stored in localStorage so multiple open tabs
 * in the same browser share one active session until 30 minutes of inactivity.
 */
export function getOrCreateSessionId() {
  try {
    const now = Date.now();
    const existing = localStorage.getItem(SESSION_ID_KEY);
    const lastAt = Number(localStorage.getItem(SESSION_TS_KEY) || "0");
    if (existing && lastAt && now - lastAt <= SESSION_IDLE_MS) {
      localStorage.setItem(SESSION_TS_KEY, String(now));
      return existing;
    }
    const fresh =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `sv-${now}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(SESSION_ID_KEY, fresh);
    localStorage.setItem(SESSION_TS_KEY, String(now));
    return fresh;
  } catch {
    return null;
  }
}

export function clearSessionId() {
  try {
    localStorage.removeItem(SESSION_ID_KEY);
    localStorage.removeItem(SESSION_TS_KEY);
  } catch {}
}

export function setToken(token) {
  if (token) {
    localStorage.setItem("skillvolt_token", token);
  } else {
    localStorage.removeItem("skillvolt_token");
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const sessionId = getOrCreateSessionId();
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (sessionId) {
    headers["X-Session-Id"] = sessionId;
  }
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return null;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail =
      typeof data.detail === "string"
        ? data.detail
        : Array.isArray(data.detail)
          ? data.detail.map((d) => d.msg).join(", ")
          : "Something went wrong. Please try again.";
    throw new Error(detail);
  }
  return data;
}

export const api = {
  getLanguages: () => request("/languages"),
  chat: (payload) =>
    request("/assistant/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  analyzeImage: (formData) =>
    request("/assistant/image", {
      method: "POST",
      body: formData,
    }),
  submitVoiceTranscript: (formData) =>
    request("/assistant/voice", {
      method: "POST",
      body: formData,
    }),
  getSpeechCapabilities: (language = "am") =>
    request(`/assistant/speech-capabilities?language=${encodeURIComponent(language)}`),
  submitFeedback: (payload) =>
    request("/assistant/feedback", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  register: (email, password) =>
    request("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  login: (email, password) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  getMe: () => request("/users/me"),
  getPreferences: () => request("/users/preferences"),
  updatePreferences: (prefs) =>
    request("/users/preferences", {
      method: "PUT",
      body: JSON.stringify(prefs),
    }),
  getConversations: () => request("/conversations"),
  getConversation: (id) => request(`/conversations/${id}`),
  deleteConversation: (id) =>
    request(`/conversations/${id}`, { method: "DELETE" }),
  getTopics: () => request("/topics"),
  getQuizzes: () => request("/quizzes"),
  submitQuizAttempt: (quizId, submittedAnswer) =>
    request(`/quizzes/${quizId}/attempts`, {
      method: "POST",
      body: JSON.stringify({ submitted_answer: submittedAnswer }),
    }),
  getProgress: () => request("/progress"),
  updateProgress: (topicId, completionStatus = "completed") =>
    request("/progress", {
      method: "POST",
      body: JSON.stringify({
        topic_id: topicId,
        completion_status: completionStatus,
      }),
    }),
  getDashboard: () => request("/dashboard"),
  adminMonitoring: () => request("/admin/monitoring"),
  adminUsers: () => request("/admin/users"),
  adminUpdateUser: (userId, payload) =>
    request(`/admin/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  adminLanguages: () => request("/admin/languages"),
  adminUpdateLanguage: (code, isActive) =>
    request(`/admin/languages/${code}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    }),
  adminResources: () => request("/admin/resources"),
  adminCreateResource: (payload) =>
    request("/admin/resources", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminUpdateResource: (id, payload) =>
    request(`/admin/resources/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  trackEvent: (eventType, featureName, languageCode = null, metadata = null) =>
    request("/analytics/events", {
      method: "POST",
      body: JSON.stringify({
        event_type: eventType,
        feature_name: featureName,
        language_code: languageCode,
        session_id: getOrCreateSessionId(),
        metadata,
      }),
    }).catch(() => null),
  heartbeatSession: (languageCode = null) =>
    request("/analytics/session/heartbeat", {
      method: "POST",
      body: JSON.stringify({
        session_id: getOrCreateSessionId(),
        language_code: languageCode,
      }),
    }).catch(() => null),
  endSession: () => {
    const token = getToken();
    const sessionId = localStorage.getItem(SESSION_ID_KEY);
    if (!sessionId) return Promise.resolve(null);
    const headers = { "Content-Type": "application/json", "X-Session-Id": sessionId };
    if (token) headers.Authorization = `Bearer ${token}`;
    clearSessionId();
    return fetch(`${API_BASE}/analytics/session/end`, {
      method: "POST",
      headers,
      body: JSON.stringify({ session_id: sessionId }),
      keepalive: true,
    }).catch(() => null);
  },
  adminAnalyticsOverview: ({ period = "weekly", startDate = "", endDate = "" } = {}) => {
    const params = new URLSearchParams({ period });
    if (period === "custom" && startDate && endDate) {
      params.set("start_date", startDate);
      params.set("end_date", endDate);
    }
    return request(`/admin/analytics/overview?${params.toString()}`);
  },
  adminAnalyticsUsers: ({ search = "", page = 1, pageSize = 15 } = {}) => {
    const params = new URLSearchParams({
      search,
      page: String(page),
      page_size: String(pageSize),
    });
    return request(`/admin/analytics/users?${params.toString()}`);
  },
  adminAnalyticsUserDetail: (userId) =>
    request(`/admin/analytics/users/${encodeURIComponent(userId)}`),
  adminAnalyticsActivity: ({
    page = 1,
    pageSize = 15,
    eventType = "",
    featureName = "",
    userId = "",
    period = "",
    startDate = "",
    endDate = "",
  } = {}) => {
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    });
    if (eventType) params.set("event_type", eventType);
    if (featureName) params.set("feature_name", featureName);
    if (userId) params.set("user_id", userId);
    if (period) params.set("period", period);
    if (period === "custom" && startDate && endDate) {
      params.set("start_date", startDate);
      params.set("end_date", endDate);
    }
    return request(`/admin/analytics/activity?${params.toString()}`);
  },
  adminAnalyticsExportCsv: async ({ period = "weekly", startDate = "", endDate = "" } = {}) => {
    const params = new URLSearchParams({ period });
    if (period === "custom" && startDate && endDate) {
      params.set("start_date", startDate);
      params.set("end_date", endDate);
    }
    const token = getToken();
    const res = await fetch(`${API_BASE}/admin/analytics/export?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error("Could not export analytics CSV.");
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `skillvolt-analytics-${period}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
  getContactInfo: () => request("/contact/info"),
  submitContact: (payload) =>
    request("/contact", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

