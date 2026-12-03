import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Lightbulb,
  Loader2,
  LogIn,
  LogOut,
  Mic,
  MicOff,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Send,
  Share2,
  Shield,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { api } from "../services/api";
import { useSpeech } from "../hooks/useSpeech";
import { useTextEditor } from "../hooks/useTextEditor";
import { getTranslations } from "../i18n/translations";
import TextEditorToolbar from "./TextEditorToolbar";
import ShareModal from "./ShareModal";
import ThemeToggle from "./ThemeToggle";

export default function LearningInterface({
  language,
  onLanguageChange,
  learningLevel,
  onLearningLevelChange,
  techTermMode,
  onTechTermModeChange,
  initialQuestion,
  onClearInitialQuestion,
  languages = [],
  resumeConversationId,
  onClearResumeConversation,
  onBackHome,
  onOpenTopics,
  onOpenDashboard,
  onOpenAdmin,
  onOpenFeedback,
  onLogout,
  user,
  theme = "light",
  onToggleTheme,
}) {
  const isAm = language === "am";
  const t = getTranslations(language);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [conversationId, setConversationId] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [feedbackSent, setFeedbackSent] = useState({});
  const [feedbackComments, setFeedbackComments] = useState({});
  const [feedbackCommentDone, setFeedbackCommentDone] = useState({});
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [sharedMsgId, setSharedMsgId] = useState(null);
  const [shareText, setShareText] = useState("");

  // Sidebar collapse state — persisted in localStorage
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("skillvolt_sidebar") === "collapsed";
    } catch {
      return false;
    }
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("skillvolt_sidebar", next ? "collapsed" : "expanded");
      } catch {}
      return next;
    });
  };

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const editor = useTextEditor(textareaRef);

  const {
    sttSupported,
    isListening,
    transcript,
    speechError,
    setSpeechError,
    speakingId,
    audioLoadingId,
    startListening,
    stopListening,
    speak,
    prewarmSpeech,
    voiceNotice,
    voiceExperimental,
    useServerAsr,
    isTranscribing,
    setIsTranscribing,
    setTranscript,
  } = useSpeech(language);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (!mobileSidebarOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileSidebarOpen]);

  useEffect(() => {
    if (!isListening) {
      setRecordingSeconds(0);
      return undefined;
    }
    const timer = setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isListening]);

  useEffect(() => {
    if (user) {
      api
        .getConversations()
        .then((res) => setConversations(res.conversations || []))
        .catch(() => {});
    } else {
      setConversations([]);
    }
  }, [user]);

  useEffect(() => {
    if (transcript) {
      editor.setText(transcript);
    }
  }, [transcript]); // eslint-disable-line react-hooks/exhaustive-deps

  const buildSpeakableText = (msg) => {
    if (!msg) return "";
    const parts = [msg.content];
    if (msg.analogy) parts.push(msg.analogy);
    if (msg.examples?.length) parts.push(...msg.examples);
    if (msg.steps?.length) parts.push(...msg.steps);
    if (msg.warnings?.length) parts.push(...msg.warnings);
    return parts.filter(Boolean).join("\n");
  };

  const applyAssistantResponse = (res, userContent, inputType = "text") => {
    if (res.conversation_id) {
      setConversationId(res.conversation_id);
      if (user) {
        api
          .getConversations()
          .then((c) => setConversations(c.conversations || []))
          .catch(() => {});
      }
    }

    const aiMessage = {
      id: res.message_id || `ai-${Date.now()}`,
      sender: "assistant",
      content: res.answer,
      analogy: res.analogy,
      examples: res.examples || [],
      steps: res.steps || [],
      warnings: res.warnings || [],
      suggestedFollowUp: res.suggested_follow_up || [],
      providerError: res.provider_error,
    };
    setMessages((prev) => {
      const withoutPending = prev.filter((m) => m.id !== "pending-user");
      return [
        ...withoutPending,
        {
          id: `user-${Date.now()}`,
          sender: "user",
          content: userContent,
          inputType,
        },
        aiMessage,
      ];
    });
    prewarmSpeech(buildSpeakableText(aiMessage));
  };

  const sendVoiceAudio = async (audioBlob) => {
    setErrorMsg("");
    setSpeechError("");
    setIsTranscribing(true);
    setLoading(true);
    setMessages((prev) => [
      ...prev,
      {
        id: "pending-user",
        sender: "user",
        content: isAm ? "ድምጽ በመተንተን ላይ..." : "Transcribing your voice...",
        inputType: "voice",
      },
    ]);

    try {
      const formData = new FormData();
      const extension = (audioBlob.type || "audio/webm").includes("ogg")
        ? "ogg"
        : (audioBlob.type || "").includes("mp4")
          ? "m4a"
          : "webm";
      formData.append("audio", audioBlob, `question.${extension}`);
      formData.append("explanation_language", language);
      formData.append("learning_level", learningLevel);
      formData.append("technical_term_mode", techTermMode);
      if (conversationId) {
        formData.append("conversation_id", conversationId);
      }

      const res = await api.submitVoiceTranscript(formData);
      if (res.status === "transcription_unavailable") {
        throw new Error(res.message || "Speech recognition unavailable");
      }
      const spoken = res.transcript || "";
      setTranscript(spoken);
      if (spoken) {
        editor.setText(spoken);
      }
      applyAssistantResponse(res, spoken || (isAm ? "[ድምጽ ጥያቄ]" : "[Voice question]"), "voice");
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== "pending-user"));
      setErrorMsg(
        err.message ||
          (isAm
            ? "የድምጽ መለያ አልተሳካም። እባክዎ በጽሑፍ ይጻፉ።"
            : "Voice recognition failed. Please type your question.")
      );
    } finally {
      setIsTranscribing(false);
      setLoading(false);
    }
  };

  const sendQuestion = async (textToSend, action = "explain") => {
    const cleanText = (textToSend ?? editor.value).trim();
    if (!cleanText && !selectedImage) {
      setErrorMsg(
        isAm
          ? "እባክዎ መጀመሪያ ጥያቄዎን ይጻፉ ወይም ምስል ይምረጡ።"
          : "Please enter a technology question or attach a screenshot first."
      );
      return;
    }

    setErrorMsg("");
    setSpeechError("");

    const userMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      content: cleanText || (isAm ? "[የተላከ ስክሪንሾት]" : "[Uploaded screenshot]"),
      imagePreview: imagePreview || null,
      inputType: selectedImage ? "image" : "text",
    };

    const nextHistory = messages.map((m) => ({
      sender: m.sender,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMessage]);
    if (!textToSend) {
      editor.resetAfterSend(cleanText);
    }
    setLoading(true);

    const streamMsgId = `streaming-${Date.now()}`;
    let hasStreamed = false;

    try {
      let res;
      if (selectedImage) {
        const formData = new FormData();
        formData.append("image", selectedImage);
        formData.append("question", cleanText);
        formData.append("explanation_language", language);
        formData.append("learning_level", learningLevel);
        if (conversationId) {
          formData.append("conversation_id", conversationId);
        }
        res = await api.analyzeImage(formData);
        clearImage();
      } else {
        res = await api.chatStream(
          {
            message: cleanText,
            explanation_language: language,
            learning_level: learningLevel,
            technical_term_mode: techTermMode,
            action,
            conversation_id: conversationId,
            history: nextHistory,
          },
          {
            onDelta: (chunkText) => {
              hasStreamed = true;
              setMessages((prev) => {
                const existingIdx = prev.findIndex((m) => m.id === streamMsgId);
                if (existingIdx === -1) {
                  return [
                    ...prev,
                    {
                      id: streamMsgId,
                      sender: "assistant",
                      content: chunkText,
                      isStreaming: true,
                    },
                  ];
                }
                const updated = [...prev];
                updated[existingIdx] = {
                  ...updated[existingIdx],
                  content: (updated[existingIdx].content || "") + chunkText,
                };
                return updated;
              });
            },
          }
        );
      }

      if (res.conversation_id) {
        setConversationId(res.conversation_id);
        if (user) {
          api
            .getConversations()
            .then((c) => setConversations(c.conversations || []))
            .catch(() => {});
        }
      }

      const aiMessage = {
        id: res.message_id || `ai-${Date.now()}`,
        sender: "assistant",
        content: res.answer,
        analogy: res.analogy,
        examples: res.examples || [],
        steps: res.steps || [],
        warnings: res.warnings || [],
        suggestedFollowUp: res.suggested_follow_up || [],
        providerError: res.provider_error,
      };
      setMessages((prev) => {
        if (hasStreamed) {
          return prev.map((m) => (m.id === streamMsgId ? aiMessage : m));
        }
        return [...prev, aiMessage];
      });
      prewarmSpeech(buildSpeakableText(aiMessage));
    } catch (err) {
      if (hasStreamed) {
        setMessages((prev) => prev.filter((m) => m.id !== streamMsgId));
      }
      setErrorMsg(err.message || "Failed to reach SkillVolt AI service.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuestion) {
      const q = initialQuestion;
      onClearInitialQuestion();
      sendQuestion(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  useEffect(() => {
    if (resumeConversationId) {
      const id = resumeConversationId;
      onClearResumeConversation?.();
      loadConversation(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeConversationId]);

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setErrorMsg(
        isAm
          ? "እባክዎ PNG, JPEG ወይም WebP ምስል ብቻ ይምረጡ።"
          : "Unsupported file type. Please select a PNG, JPEG, or WebP image."
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg(
        isAm
          ? "የምስሉ መጠን ከ5 MB መብለጥ የለበትም።"
          : "Image file is too large. Maximum allowed size is 5 MB."
      );
      return;
    }
    setErrorMsg("");
    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    setSelectedImage(null);
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setImagePreview("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleNewChat = () => {
    setMessages([]);
    setConversationId(null);
    setErrorMsg("");
    clearImage();
  };

  const loadConversation = async (id) => {
    try {
      const data = await api.getConversation(id);
      setConversationId(data.id);
      const loaded = (data.messages || []).map((m) => {
        let meta = {};
        if (m.metadata_json) {
          try {
            meta = JSON.parse(m.metadata_json);
          } catch {
            meta = {};
          }
        }
        return {
          id: m.id,
          sender: m.sender,
          content: m.content,
          analogy: meta.analogy,
          examples: meta.examples || [],
          steps: meta.steps || [],
          suggestedFollowUp: meta.suggested_follow_up || [],
        };
      });
      setMessages(loaded);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleDeleteConversation = async (id, e) => {
    e.stopPropagation();
    try {
      await api.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        handleNewChat();
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleLogout = async () => {
    handleNewChat();
    if (onLogout) {
      await onLogout();
    } else {
      await api.logout();
      window.location.assign("/login");
    }
  };

  const handleFeedback = async (messageId, rating, comment = null) => {
    try {
      await api.submitFeedback({ message_id: messageId, rating, comment });
      setFeedbackSent((prev) => ({ ...prev, [messageId]: rating }));
      if (comment && comment.trim()) {
        setFeedbackCommentDone((prev) => ({ ...prev, [messageId]: true }));
      }
    } catch {
      // Non-blocking feedback
    }
  };

  const formatMessageForCopyOrShare = (msg) => {
    const parts = [msg.content];
    if (msg.analogy) parts.push(`\n${t.analogyTitle}: ${msg.analogy}`);
    if (msg.examples?.length) {
      parts.push(`\n${t.examplesTitle}:\n- ${msg.examples.join("\n- ")}`);
    }
    if (msg.steps?.length) {
      parts.push(
        `\n${t.stepsTitle}:\n${msg.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`
      );
    }
    return parts.join("\n");
  };

  const handleCopyMessage = async (msg) => {
    const text = formatMessageForCopyOrShare(msg);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId((id) => (id === msg.id ? null : id)), 2000);
    } catch {
      setErrorMsg("Clipboard access denied. Select the text manually to copy.");
    }
  };

  const handleShareMessage = (msg) => {
    const text = `${formatMessageForCopyOrShare(msg)}\n\n— Shared via SkillVolt`;
    setShareText(text);
    setSharedMsgId(msg.id);
    setTimeout(() => setSharedMsgId((id) => (id === msg.id ? null : id)), 2000);
  };

  const renderExpandedSidebarBody = (onCloseDrawer = null) => {
    const closeIfDrawer = () => {
      if (onCloseDrawer) onCloseDrawer();
    };
    return (
      <>
        <div className="p-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              handleNewChat();
              closeIfDrawer();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition mb-1.5"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.newChat}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeIfDrawer();
              onOpenTopics();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="truncate">{t.topicsQuizzes}</span>
          </button>
          {user && (
            <button
              type="button"
              onClick={() => {
                closeIfDrawer();
                onOpenDashboard();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              <LayoutDashboard className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">{t.learningDashboard}</span>
            </button>
          )}
          {user?.role === "admin" && (
            <button
              type="button"
              onClick={() => {
                closeIfDrawer();
                onOpenAdmin();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              <Shield className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="truncate">{t.adminPanel}</span>
            </button>
          )}
          {user && user.role !== "admin" && onOpenFeedback && (
            <button
              type="button"
              onClick={() => {
                closeIfDrawer();
                onOpenFeedback();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              <ThumbsUp className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">{isAm ? "ግብረመልስ ስጥ" : "Send Feedback"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              closeIfDrawer();
              onBackHome();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            <ArrowLeft className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="truncate">{t.backHome}</span>
          </button>
        </div>

        <div className="px-4 pt-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <History className="w-3.5 h-3.5" />
          {t.history}
        </div>

        <div className="flex-1 overflow-y-auto px-3 space-y-1">
          {!user ? (
            <p className="text-xs text-slate-500 px-2 py-3 leading-relaxed">
              {t.signInPrompt}
            </p>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-slate-500 px-2 py-3">
              {t.noConversations}
            </p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                onClick={() => {
                  loadConversation(c.id);
                  closeIfDrawer();
                }}
                className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm cursor-pointer transition ${
                  conversationId === c.id
                    ? "bg-indigo-50 text-indigo-900 font-medium"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="truncate">{c.title}</span>
                <button
                  type="button"
                  onClick={(e) => handleDeleteConversation(c.id, e)}
                  className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 p-1"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="p-3 border-t border-slate-200">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <div className="flex items-center gap-2 min-w-0">
                {user.picture_url && (
                  <img
                    src={user.picture_url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover shrink-0 border border-slate-200"
                  />
                )}
                <span className="text-xs font-medium text-slate-700 truncate">
                  {user.full_name || user.email}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  closeIfDrawer();
                  handleLogout();
                }}
                className="text-xs text-slate-500 hover:text-rose-600 flex items-center gap-1 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t.signOut}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                closeIfDrawer();
                window.location.assign(api.getGoogleLoginUrl("/learn"));
              }}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-700 transition"
            >
              <LogIn className="w-4 h-4 text-[#4F46E5]" />
              {t.signInRegister}
            </button>
          )}
        </div>
      </>
    );
  };

  return (
    <div className="h-screen supports-[height:100dvh]:h-[100dvh] flex bg-slate-50 overflow-hidden">
      {/* Mobile / narrow-window drawer */}
      {mobileSidebarOpen && (
        <>
          <div
            className="fixed inset-0 z-30 bg-slate-900/40 md:hidden"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw] flex flex-col bg-white border-r border-slate-200 shadow-xl md:hidden">
            <div className="p-3 border-b border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setMobileSidebarOpen(false);
                  onBackHome();
                }}
                className="flex items-center gap-2 text-slate-900 font-bold hover:text-indigo-700 transition"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <span>SkillVolt</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition"
                title={isAm ? "ዝጋ" : "Close sidebar"}
                aria-label="Close sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
            {renderExpandedSidebarBody(() => setMobileSidebarOpen(false))}
          </aside>
        </>
      )}

      {/* Desktop / tablet sidebar */}
      <aside
        className={`hidden md:flex shrink-0 flex-col bg-white border-r border-slate-200 transition-all duration-200 ${
          sidebarCollapsed ? "md:w-14" : "md:w-64 lg:w-72"
        }`}
      >
        {/* Sidebar header */}
        <div
          className={`p-3 border-b border-slate-200 flex items-center ${
            sidebarCollapsed ? "justify-center" : "justify-between"
          }`}
        >
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={onBackHome}
              className="flex items-center gap-2 text-slate-900 font-bold hover:text-indigo-700 transition"
              title={isAm ? "ወደ ቤት" : "Home"}
            >
              <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <span>SkillVolt</span>
            </button>
          )}
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={onBackHome}
              className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center hover:bg-indigo-700 transition"
              title={isAm ? "ወደ ቤት" : "Home"}
            >
              <Zap className="w-4 h-4" />
            </button>
          )}
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition"
              title={isAm ? "አሳጥር" : "Collapse sidebar"}
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Collapsed: icon-only nav */}
        {sidebarCollapsed ? (
          <div className="flex flex-col items-center gap-1 p-2 flex-1">
            {/* Expand button */}
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition"
              title={isAm ? "አሳድግ" : "Expand sidebar"}
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNewChat}
              className="p-2 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
              title={isAm ? "አዲስ ውይይት" : "New Chat"}
            >
              <Plus className="w-4 h-4" />
            </button>
            <div className="w-full h-px bg-slate-100 my-1" />
            <button
              type="button"
              onClick={onOpenTopics}
              className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition"
              title={t.topicsQuizzes}
            >
              <BookOpen className="w-4 h-4 text-indigo-600" />
            </button>
            {user && (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition"
                title={t.learningDashboard}
              >
                <LayoutDashboard className="w-4 h-4 text-indigo-600" />
              </button>
            )}
            {user?.role === "admin" && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition"
                title={t.adminPanel}
              >
                <Shield className="w-4 h-4 text-amber-600" />
              </button>
            )}
            {user && user.role !== "admin" && onOpenFeedback && (
              <button
                type="button"
                onClick={onOpenFeedback}
                className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition"
                title={isAm ? "ግብረመልስ ስጥ" : "Send Feedback"}
              >
                <ThumbsUp className="w-4 h-4 text-indigo-600" />
              </button>
            )}
            <button
              type="button"
              onClick={onBackHome}
              className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition"
              title={t.backHome}
            >
              <ArrowLeft className="w-4 h-4 text-slate-500" />
            </button>
            <div className="flex-1" />
            {/* User icon at bottom */}
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-slate-100 transition"
                title={t.signOut}
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => window.location.assign(api.getGoogleLoginUrl("/learn"))}
                className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50 transition"
                title={t.signInRegister}
              >
                <LogIn className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : (
          /* Expanded sidebar */
          renderExpandedSidebarBody()
        )}
      </aside>

      {/* Main Learning Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Controls Bar */}
        <header className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2.5 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
          <div className="w-full flex items-center justify-between gap-2 md:hidden">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 shrink-0"
                title={isAm ? "ዝርዝር ክፈት" : "Open menu"}
                aria-label="Open menu"
              >
                <PanelLeftOpen className="w-4 h-4" />
                <span>{isAm ? "ሜኑ" : "Menu"}</span>
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 shrink-0"
                title={t.backHome}
                aria-label={t.backHome}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="font-bold text-slate-900 text-sm sm:text-base truncate">
                SkillVolt
              </span>
            </div>

            {onToggleTheme && (
              <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5 w-full md:w-auto md:flex md:flex-wrap md:items-center md:gap-2.5 min-w-0">
            {/* Language Selector (FR-04, FR-17) */}
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 min-w-0">
              <span className="hidden lg:inline">{t.languageLabel}</span>
              <select
                aria-label={t.languageLabel}
                title={t.languageLabel}
                value={language}
                onChange={(e) => onLanguageChange(e.target.value)}
                className="w-full md:w-auto md:max-w-[170px] lg:max-w-none truncate bg-slate-100 border border-slate-200 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {(languages.length > 0
                  ? languages.filter((l) => l.is_active)
                  : [
                      { code: "en", name: "English", native_name: "English" },
                      { code: "am", name: "Amharic", native_name: "አማርኛ" },
                      { code: "om", name: "Afaan Oromo", native_name: "Afaan Oromoo" },
                      { code: "ti", name: "Tigrinya", native_name: "ትግርኛ" },
                      { code: "so", name: "Somali", native_name: "Soomaali" },
                      { code: "sid", name: "Sidama", native_name: "Sidaamu Afoo" },
                    ]
                ).map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.native_name === l.name
                      ? l.name
                      : `${l.native_name} (${l.name})`}
                  </option>
                ))}
              </select>
            </label>

            {/* Learning Level Selector (FR-38 to FR-41) */}
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 min-w-0">
              <span className="hidden lg:inline">{t.levelLabel}</span>
              <select
                aria-label={t.levelLabel}
                title={t.levelLabel}
                value={learningLevel}
                onChange={(e) => onLearningLevelChange(e.target.value)}
                className="w-full md:w-auto md:max-w-[140px] lg:max-w-none truncate bg-slate-100 border border-slate-200 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="beginner">{t.levelBeginner}</option>
                <option value="intermediate">{t.levelIntermediate}</option>
                <option value="advanced">{t.levelAdvanced}</option>
              </select>
            </label>

            {/* Technical Term Mode (FR-21, FR-22) */}
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 min-w-0">
              <span className="hidden lg:inline">{t.termsLabel}</span>
              <select
                aria-label={t.termsLabel}
                title={t.termsLabel}
                value={techTermMode}
                onChange={(e) => onTechTermModeChange(e.target.value)}
                className="w-full md:w-auto md:max-w-[180px] lg:max-w-none truncate bg-slate-100 border border-slate-200 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="mixed">{t.termsMixed}</option>
                <option value="english">{t.termsEnglish}</option>
                <option value="translated">{t.termsTranslated}</option>
              </select>
            </label>
          </div>
          {onToggleTheme && (
            <div className="hidden md:flex shrink-0">
              <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            </div>
          )}
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
          {messages.length === 0 && (
            <div className="max-w-2xl mx-auto text-center py-6 sm:py-10 px-1">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                {t.emptyTitle}
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-600">
                {t.emptySubtitle}
              </p>
              <div className="mt-5 sm:mt-6 flex flex-wrap justify-center gap-2">
                {t.starterQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendQuestion(q)}
                    className="max-w-full text-xs sm:text-sm px-3 sm:px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-slate-700 transition text-left sm:text-center break-words"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`max-w-3xl mx-auto flex ${
                msg.sender === "user" ? "justify-end" : "justify-start"
              }`}
            >
              {msg.sender === "user" ? (
                <div className="group flex flex-col items-end gap-1 max-w-[90%] sm:max-w-[85%] min-w-0">
                  <div className="bg-indigo-600 text-white rounded-2xl rounded-br-sm px-3.5 sm:px-4 py-2.5 sm:py-3 shadow-xs max-w-full break-words">
                    {msg.imagePreview && (
                      <img
                        src={msg.imagePreview}
                        alt="Uploaded screenshot"
                        className="max-w-full max-h-48 object-contain rounded-lg mb-2 border border-indigo-400/40"
                      />
                    )}
                    <p className="text-sm sm:text-base whitespace-pre-wrap break-words">
                      {msg.content}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-slate-400">
                    <button
                      type="button"
                      onClick={() => {
                        editor.setText(msg.content);
                        requestAnimationFrame(() => textareaRef.current?.focus());
                      }}
                      title="Edit"
                      aria-label="Edit message"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium hover:text-indigo-700 hover:bg-indigo-50 transition"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg)}
                      title="Copy message"
                      aria-label="Copy message"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium hover:text-slate-700 hover:bg-slate-100 transition"
                    >
                      {copiedMsgId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShareMessage(msg)}
                      title="Share message"
                      aria-label="Share message"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium hover:text-slate-700 hover:bg-slate-100 transition"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm p-3.5 sm:p-5 max-w-[96%] sm:max-w-[92%] min-w-0 shadow-xs space-y-3.5 break-words">
                  {msg.providerError && (
                    <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <span>{msg.providerError}</span>
                    </div>
                  )}

                  <p className="text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {msg.content}
                    {msg.isStreaming && (
                      <span
                        aria-hidden="true"
                        className="inline-block w-1.5 h-4 ml-1 align-middle bg-indigo-600 animate-pulse rounded-xs"
                      />
                    )}
                  </p>

                  {msg.analogy && (
                    <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-3 text-sm text-amber-950 flex items-start gap-2.5">
                      <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold block text-xs uppercase tracking-wide text-amber-700 mb-0.5">
                          {t.analogyTitle}
                        </span>
                        {msg.analogy}
                      </div>
                    </div>
                  )}

                  {msg.examples?.length > 0 && (
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80">
                      <span className="font-semibold block text-xs uppercase tracking-wide text-slate-500 mb-1.5">
                        {t.examplesTitle}
                      </span>
                      <ul className="list-disc list-inside space-y-1 text-sm text-slate-700">
                        {msg.examples.map((ex, idx) => (
                          <li key={idx}>{ex}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.steps?.length > 0 && (
                    <div className="bg-indigo-50/60 rounded-xl p-3 border border-indigo-200/70">
                      <span className="font-semibold block text-xs uppercase tracking-wide text-indigo-700 mb-1.5">
                        {t.stepsTitle}
                      </span>
                      <ol className="list-decimal list-inside space-y-1 text-sm text-slate-800">
                        {msg.steps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {msg.warnings?.length > 0 && (
                    <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-sm text-rose-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        {msg.warnings.map((w, idx) => (
                          <p key={idx}>{w}</p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Action Controls: Audio Playback, Simplify, More Detail, Feedback */}
                  {!msg.isStreaming && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => speak(msg.id, buildSpeakableText(msg))}
                        className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                      >
                        {speakingId === msg.id ? (
                          audioLoadingId === msg.id ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                              <span>{isAm ? "ድምጽ በመጫን ላይ..." : "Loading voice..."}</span>
                            </>
                          ) : (
                            <>
                              <VolumeX className="w-3.5 h-3.5 text-rose-600" />
                              {t.stopAudio}
                            </>
                          )
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                            {t.playAudio}
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          sendQuestion(
                            isAm
                              ? "ይህንን በበለጠ ቀላል አማርኛ አብራራልኝ"
                              : `Please explain that even more simply in ${language}`,
                            "simplify"
                          )
                        }
                        className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition"
                      >
                        {t.explainSimpler}
                      </button>

                      <button
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          sendQuestion(
                            isAm
                              ? "ስለዚህ ርዕስ ተጨማሪ ዝርዝር ስጠኝ"
                              : `Give me more technical detail on this in ${language}`,
                            "elaborate"
                          )
                        }
                        className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                      >
                        {t.moreDetail}
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(msg)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs transition ${
                          copiedMsgId === msg.id
                            ? "bg-emerald-100 text-emerald-700"
                            : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                        }`}
                        title="Copy answer"
                        aria-label="Copy answer"
                      >
                        {copiedMsgId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShareMessage(msg)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs transition ${
                          sharedMsgId === msg.id
                            ? "bg-emerald-100 text-emerald-700"
                            : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                        }`}
                        title="Share answer"
                        aria-label="Share answer"
                      >
                        {sharedMsgId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Shared</span>
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Share</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleFeedback(msg.id, "helpful")}
                        className={`p-1.5 rounded-lg transition ${
                          feedbackSent[msg.id] === "helpful"
                            ? "bg-emerald-100 text-emerald-700"
                            : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                        }`}
                        title="Helpful"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeedback(msg.id, "not_helpful")}
                        className={`p-1.5 rounded-lg transition ${
                          feedbackSent[msg.id] === "not_helpful"
                            ? "bg-rose-100 text-rose-700"
                            : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                        }`}
                        title="Not helpful"
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  )}

                  {feedbackSent[msg.id] && !feedbackCommentDone[msg.id] && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const note = (feedbackComments[msg.id] || "").trim();
                        if (!note) return;
                        handleFeedback(msg.id, feedbackSent[msg.id], note);
                      }}
                      className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={500}
                        value={feedbackComments[msg.id] || ""}
                        onChange={(e) =>
                          setFeedbackComments((prev) => ({
                            ...prev,
                            [msg.id]: e.target.value,
                          }))
                        }
                        placeholder={
                          isAm
                            ? "ተጨማሪ አስተያየት ካለዎት ይጻፉ (አማራጭ)..."
                            : "Add optional note for the SkillVolt team..."
                        }
                        className="flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={!(feedbackComments[msg.id] || "").trim()}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-medium transition"
                      >
                        {isAm ? "ላክ" : "Send note"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFeedbackCommentDone((prev) => ({ ...prev, [msg.id]: true }))
                        }
                        className="px-2 py-1 text-xs text-slate-400 hover:text-slate-600"
                      >
                        {isAm ? "ዝጋ" : "Skip"}
                      </button>
                    </form>
                  )}

                  {/* Suggested Follow-up Questions */}
                  {msg.suggestedFollowUp?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.suggestedFollowUp.map((fq, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={loading}
                          onClick={() => sendQuestion(fq)}
                          className="text-xs px-3 py-1.5 rounded-full bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-slate-700 transition text-left"
                        >
                          {fq}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {loading && !messages.some((m) => m.isStreaming) && (
            <div className="max-w-3xl mx-auto flex justify-start">
              <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex items-center gap-2 text-sm text-slate-600 shadow-xs">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                {isAm ? "SkillVolt መልስ እያዘጋጀ ነው..." : "SkillVolt is preparing your explanation..."}
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Amharic voice capability notice (FR-29, FR-31) */}
        {voiceExperimental && voiceNotice && !errorMsg && !speechError && (
          <div className="max-w-3xl w-full mx-auto px-4 pb-2">
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{voiceNotice}</span>
            </div>
          </div>
        )}

        {/* Error / Speech Notice */}
        {(errorMsg || speechError) && (
          <div className="max-w-3xl w-full mx-auto px-4 pb-2">
            <div className="flex items-center justify-between gap-2 bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl">
              <span>{errorMsg || speechError}</span>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg("");
                  setSpeechError("");
                }}
                className="text-rose-500 hover:text-rose-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Input Composer */}
        <footer className="bg-white border-t border-slate-200 px-3 sm:px-4 py-2.5 sm:py-3">
          <div className="max-w-3xl mx-auto">
            {(isListening || isTranscribing) && (
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-900">
                <div className="flex items-center gap-2.5 min-w-0">
                  {isTranscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin text-rose-600 shrink-0" />
                  ) : (
                    <span className="relative flex h-3 w-3 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-600" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold flex items-center gap-2">
                      <span>
                        {isTranscribing
                          ? isAm
                            ? "ድምጽዎ ወደ ጽሑፍ እየተቀየረ ነው..."
                            : "Converting voice to text..."
                          : isAm
                            ? "ድምጽ በመቅዳት ላይ..."
                            : "Recording voice..."}
                      </span>
                      {isListening && (
                        <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                          {String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:
                          {String(recordingSeconds % 60).padStart(2, "0")}
                        </span>
                      )}
                    </div>
                    {transcript && isListening && (
                      <p className="text-xs text-rose-800/90 truncate mt-0.5">
                        {isAm ? "የተሰማው: " : "Heard: "}
                        {transcript}
                      </p>
                    )}
                  </div>
                </div>

                {isListening && (
                  <button
                    type="button"
                    onClick={stopListening}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition shrink-0"
                  >
                    <MicOff className="w-3.5 h-3.5" />
                    {useServerAsr
                      ? isAm
                        ? "አቁም እና ላክ"
                        : "Stop & Send"
                      : isAm
                        ? "ቅጂውን አቁም"
                        : "Stop"}
                  </button>
                )}
              </div>
            )}

            {imagePreview && (
              <div className="mb-2.5 inline-flex items-center gap-2 bg-slate-100 p-2 rounded-xl border border-slate-200">
                <img
                  src={imagePreview}
                  alt="Uploaded technology screenshot preview"
                  decoding="async"
                  className="w-12 h-12 object-cover rounded-lg"
                />
                <span className="text-xs text-slate-700 max-w-[180px] truncate">
                  {selectedImage?.name}
                </span>
                <button
                  type="button"
                  onClick={clearImage}
                  className="p-1 text-slate-500 hover:text-rose-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <TextEditorToolbar
              canUndo={editor.canUndo}
              canRedo={editor.canRedo}
              hasSelection={editor.hasSelection}
              hasText={Boolean(editor.value)}
              hasPromptHistory={editor.hasPromptHistory}
              editorNotice={editor.editorNotice}
              onUndo={editor.undo}
              onRedo={editor.redo}
              onCut={editor.cut}
              onCopy={editor.copy}
              onPaste={editor.paste}
              onSelectAll={editor.selectAll}
              onClear={editor.clear}
              onPreviousPrompt={editor.cyclePreviousPrompt}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion();
              }}
              className="flex items-end gap-2"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition shrink-0"
                title={isAm ? "ስክሪንሾት ላክ" : "Upload screenshot"}
              >
                <ImageIcon className="w-5 h-5" />
              </button>

              <button
                type="button"
                disabled={loading || isTranscribing}
                onClick={() => {
                  if (isListening) {
                    stopListening();
                    return;
                  }
                  if (useServerAsr) {
                    startListening((audioBlob) => sendVoiceAudio(audioBlob));
                  } else {
                    startListening((spoken) => sendQuestion(spoken));
                  }
                }}
                className={`p-2.5 rounded-xl border transition shrink-0 ${
                  isListening || isTranscribing
                    ? "bg-rose-600 border-rose-600 text-white animate-pulse"
                    : sttSupported
                      ? "border-slate-200 hover:bg-slate-100 text-slate-600"
                      : "border-slate-200 text-slate-400"
                }`}
                title={
                  isTranscribing
                    ? isAm
                      ? "ድምጽ በመተንተን ላይ..."
                      : "Transcribing..."
                    : isListening
                      ? useServerAsr
                        ? isAm
                          ? "ቅጂውን አቁም"
                          : "Stop recording"
                        : "Stop recording"
                      : useServerAsr
                        ? isAm
                          ? "በEthio-ASR በድምጽ ጠይቅ"
                          : "Ask by voice (Ethio-ASR)"
                        : isAm
                          ? "በድምጽ ጠይቅ"
                          : "Ask by voice"
                }
              >
                {isListening || isTranscribing ? (
                  <MicOff className="w-5 h-5" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={editor.value}
                onChange={editor.handleChange}
                onSelect={editor.syncSelection}
                onKeyUp={editor.syncSelection}
                onMouseUp={editor.syncSelection}
                onKeyDown={(e) => editor.handleKeyDown(e, () => sendQuestion())}
                placeholder={
                  isTranscribing
                    ? isAm
                      ? "ድምጽዎ ወደ ጽሑፍ እየተቀየረ ነው..."
                      : "Converting your speech to text..."
                    : isListening
                      ? useServerAsr
                        ? isAm
                          ? "እየቀዳሁ ነው... ሲጨርሱ ማይክሮፎኑን እንደገና ይጫኑ"
                          : "Recording... tap mic again when finished"
                        : isAm
                          ? "እያዳመጥኩ ነው... ይናገሩ"
                          : "Listening... speak your question"
                      : t.placeholder
                }
                className="flex-1 min-w-0 resize-none rounded-xl border border-slate-200 bg-slate-50 focus:bg-white px-3 sm:px-3.5 py-2.5 text-sm sm:text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />

              <button
                type="submit"
                disabled={loading}
                className="p-2.5 sm:px-4 sm:py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-medium flex items-center gap-1.5 transition shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline text-sm">
                  {t.send}
                </span>
              </button>
            </form>
          </div>
        </footer>
      </div>

      <ShareModal text={shareText} onClose={() => setShareText("")} />
    </div>
  );
}

