const API_BASE = "/api/v1";
const SESSION_IDLE_MS = 30 * 60 * 1000;
const SESSION_ID_KEY = "skillvolt_session_id";
const SESSION_TS_KEY = "skillvolt_session_last_at";
const CSRF_COOKIE_NAME = "skillvolt_csrf";
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Purge any legacy client-side auth tokens stored before cookie-session migration
try {
  localStorage.removeItem("skillvolt_token");
} catch {}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === "function" ? handler : null;
}

export function getCsrfToken() {
  if (typeof document === "undefined") return "";
  const escaped = CSRF_COOKIE_NAME.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : "";
}

/**
 * Shared browser activity session ID (non-sensitive analytics identifier)
 * shared across tabs until 30 minutes of inactivity.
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

async function request(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const sessionId = getOrCreateSessionId();
  const headers = { ...(options.headers || {}) };
  if (sessionId) {
    headers["X-Session-Id"] = sessionId;
  }
  if (MUTATING_METHODS.has(method)) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers["X-CSRF-Token"] = csrf;
    }
  }
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && !options.skipUnauthorizedHandler) {
    unauthorizedHandler?.(path);
  }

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
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  getGoogleAuthConfig: () =>
    request("/auth/google/config", { skipUnauthorizedHandler: true }),
  getGoogleLoginUrl: (nextPath = "/dashboard") =>
    `${API_BASE}/auth/google/login?next=${encodeURIComponent(nextPath || "/dashboard")}`,
  getSession: () => request("/auth/session", { skipUnauthorizedHandler: true }),
  logout: async () => {
    const sessionId = (() => {
      try {
        return localStorage.getItem(SESSION_ID_KEY);
      } catch {
        return null;
      }
    })();
    try {
      await request("/auth/logout", {
        method: "POST",
        headers: sessionId ? { "X-Session-Id": sessionId } : {},
        skipUnauthorizedHandler: true,
      });
    } finally {
      clearSessionId();
    }
  },
  getLanguages: () => request("/languages", { skipUnauthorizedHandler: true }),
  chat: (payload) =>
    request("/assistant/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  chatStream: async (payload, { onDelta = null, signal = null } = {}) => {
    const sessionId = getOrCreateSessionId();
    const headers = { "Content-Type": "application/json" };
    if (sessionId) headers["X-Session-Id"] = sessionId;
    const csrf = getCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;

    const res = await fetch(`${API_BASE}/assistant/chat/stream`, {
      method: "POST",
      headers,
      credentials: "include",
      signal,
      body: JSON.stringify(payload),
    });

    if (res.status === 401) {
      unauthorizedHandler?.("/assistant/chat/stream");
    }

    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || !res.body || !contentType.includes("text/event-stream")) {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Something went wrong. Please try again."
        );
      }
      return data;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalResponse = null;

    const processBlock = (block) => {
      const line = block
        .split(/\r?\n/)
        .find((l) => l.startsWith("data:"));
      if (!line) return;
      let evt;
      try {
        evt = JSON.parse(line.slice(5).trim());
      } catch {
        return;
      }
      if (evt.type === "delta" && evt.text) {
        onDelta?.(evt.text);
      } else if (evt.type === "done" && evt.response) {
        finalResponse = evt.response;
      } else if (evt.type === "error") {
        throw new Error(evt.detail || "Failed to generate AI response.");
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || "";
      for (const block of blocks) {
        if (block.trim()) processBlock(block);
      }
    }

    if (buffer.trim()) {
      for (const block of buffer.split(/\r?\n\r?\n/)) {
        if (block.trim()) processBlock(block);
      }
    }

    if (!finalResponse) {
      throw new Error("Stream ended before the complete response was received.");
    }
    return finalResponse;
  },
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
  getMyFeedback: () => request("/assistant/feedback"),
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
  adminTestAlerts: () =>
    request("/admin/notifications/test-alerts", { method: "POST" }),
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
  adminContactMessages: (status = "") => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return request(`/admin/contact-messages${qs}`);
  },
  adminUpdateContactMessage: (messageId, status, adminReply = null) => {
    const body = { status };
    if (adminReply !== null && adminReply !== undefined) {
      body.admin_reply = adminReply;
    }
    return request(`/admin/contact-messages/${encodeURIComponent(messageId)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  adminFeedback: ({ rating = "", status = "", category = "" } = {}) => {
    const params = new URLSearchParams();
    if (rating) params.set("rating", rating);
    if (status) params.set("status", status);
    if (category) params.set("category", category);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request(`/admin/feedback${qs}`);
  },
  adminUpdateFeedback: (feedbackId, status, adminReply = null) => {
    const body = { status };
    if (adminReply !== null && adminReply !== undefined) {
      body.admin_reply = adminReply;
    }
    return request(`/admin/feedback/${encodeURIComponent(feedbackId)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  trackEvent: (eventType, featureName, languageCode = null, metadata = null) =>
    request("/analytics/events", {
      method: "POST",
      skipUnauthorizedHandler: true,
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
      skipUnauthorizedHandler: true,
      body: JSON.stringify({
        session_id: getOrCreateSessionId(),
        language_code: languageCode,
      }),
    }).catch(() => null),
  endSession: () => {
    let sessionId = null;
    try {
      sessionId = localStorage.getItem(SESSION_ID_KEY);
    } catch {}
    if (!sessionId) return Promise.resolve(null);
    const headers = { "Content-Type": "application/json", "X-Session-Id": sessionId };
    const csrf = getCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
    clearSessionId();
    return fetch(`${API_BASE}/analytics/session/end`, {
      method: "POST",
      headers,
      credentials: "include",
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
    const res = await fetch(`${API_BASE}/admin/analytics/export?${params.toString()}`, {
      credentials: "include",
    });
    if (res.status === 401) {
      unauthorizedHandler?.("/admin/analytics/export");
    }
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
  getContactInfo: () =>
    request("/contact/info", { skipUnauthorizedHandler: true }),
  submitContact: (payload) =>
    request("/contact", {
      method: "POST",
      body: JSON.stringify(payload),
      skipUnauthorizedHandler: true,
    }),
  getMyContactMessages: () => request("/contact/my-messages"),
  getNotifications: () => request("/notifications"),
  markNotificationRead: (notificationId) =>
    request(`/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: "PATCH",
    }),
  markAllNotificationsRead: () =>
    request("/notifications/read-all", { method: "POST" }),
};
