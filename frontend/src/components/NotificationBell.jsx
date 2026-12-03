import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  CheckCheck,
  Mail,
  MessageSquare,
  ThumbsUp,
  UserPlus,
} from "lucide-react";
import { api } from "../services/api";

const KIND_META = {
  contact_submitted: { icon: Mail, tone: "bg-indigo-50 text-indigo-600" },
  feedback_submitted: { icon: ThumbsUp, tone: "bg-amber-50 text-amber-700" },
  user_registered: { icon: UserPlus, tone: "bg-emerald-50 text-emerald-700" },
  contact_replied: { icon: MessageSquare, tone: "bg-indigo-50 text-indigo-600" },
  feedback_replied: { icon: MessageSquare, tone: "bg-indigo-50 text-indigo-600" },
};

function formatTimeAgo(isoStr) {
  if (!isoStr) return "";
  try {
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoStr).getTime()) / 1000));
    if (diffSec < 60) return "Just now";
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return new Date(isoStr).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export default function NotificationBell({
  user = null,
  language = "en",
  theme = "light",
  onSelectNotification = null,
}) {
  const isAm = language === "am";
  const isDark = theme === "dark";
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyAll, setBusyAll] = useState(false);
  const containerRef = useRef(null);

  const loadNotifications = useCallback(() => {
    if (!user) return Promise.resolve();
    return api
      .getNotifications()
      .then((res) => {
        setItems(res?.notifications || []);
        setUnreadCount(Number(res?.unread_count || 0));
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setUnreadCount(0);
      return undefined;
    }
    loadNotifications();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadNotifications();
      }
    }, 45000);
    return () => clearInterval(timer);
  }, [user, loadNotifications]);

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) loadNotifications();
  };

  const handleMarkAll = async () => {
    if (busyAll || unreadCount === 0) return;
    setBusyAll(true);
    try {
      await api.markAllNotificationsRead();
      setItems((prev) => prev.map((it) => ({ ...it, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore transient error
    } finally {
      setBusyAll(false);
    }
  };

  const handleItemClick = async (item) => {
    if (!item.is_read) {
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, is_read: true } : it))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      api.markNotificationRead(item.id).catch(() => {});
    }
    setOpen(false);
    onSelectNotification?.(item);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isAm ? "ማሳወቂያዎች" : "Notifications"}
        aria-expanded={open}
        title={isAm ? "ማሳወቂያዎች" : "Notifications"}
        className={`relative p-2 rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
          isDark
            ? "border-[#2e2e2e] bg-[#1a1a1a] text-zinc-200 hover:bg-[#242424]"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold leading-[18px] text-center shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label={isAm ? "ማሳወቂያዎች ዝርዝር" : "Notifications list"}
          className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-16 sm:top-full sm:mt-2 sm:w-88 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-slate-900">
                {isAm ? "ማሳወቂያዎች" : "Notifications"}
              </span>
              {unreadCount > 0 && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                  {unreadCount} {isAm ? "አዲስ" : "new"}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={busyAll}
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 disabled:opacity-50 transition"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{isAm ? "ሁሉንም አንብብ" : "Mark all read"}</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs sm:text-sm text-slate-500">
                {isAm ? "ገና ምንም ማሳወቂያ የለም።" : "You are all caught up — no alerts yet."}
              </div>
            ) : (
              items.map((item) => {
                const meta = KIND_META[item.kind] || KIND_META.contact_replied;
                const Icon = meta.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full px-4 py-3 text-left flex items-start gap-3 transition hover:bg-slate-50 ${
                      !item.is_read ? "bg-indigo-50/70" : ""
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.tone}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-1">
                          {item.title}
                        </span>
                        {!item.is_read && (
                          <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0 mt-1.5" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {item.body}
                      </p>
                      <div className="text-[11px] text-slate-400">
                        {formatTimeAgo(item.created_at)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

