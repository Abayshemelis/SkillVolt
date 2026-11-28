const API_BASE = "/api/v1";

function getToken() {
  return localStorage.getItem("skillvolt_token");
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
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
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
};

