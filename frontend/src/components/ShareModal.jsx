import React, { useState } from "react";
import { Check, Copy, ExternalLink, Mail, Share2, X } from "lucide-react";

export default function ShareModal({ text, onClose }) {
  const [copied, setCopied] = useState(false);

  if (!text) return null;

  const appUrl =
    typeof window !== "undefined" ? window.location.origin : "https://skillvolt.onrender.com";
  const encodedText = encodeURIComponent(text);
  const encodedUrl = encodeURIComponent(appUrl);
  const encodedSubject = encodeURIComponent("Shared from SkillVolt — AI Tech Learning");

  const targets = [
    {
      name: "Telegram",
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      color: "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100",
    },
    {
      name: "WhatsApp",
      href: `https://wa.me/?text=${encodedText}`,
      color: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
    },
    {
      name: "X (Twitter)",
      href: `https://twitter.com/intent/tweet?text=${encodedText.slice(0, 800)}`,
      color: "bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200",
    },
    {
      name: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
      color: "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100",
    },
    {
      name: "LinkedIn",
      href: `https://www.linkedin.com/feed/?shareActive=true&mini=true&text=${encodedText}`,
      color: "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100",
    },
  ];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({
        title: "SkillVolt Tech Learning",
        text,
        url: appUrl,
      });
      onClose();
    } catch {
      // User cancelled or unsupported
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-lg text-slate-900">Share Message</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs sm:text-sm text-slate-700 max-h-36 overflow-y-auto whitespace-pre-wrap">
          {text}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {targets.map((item) => (
            <a
              key={item.name}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition ${item.color}`}
            >
              <span>{item.name}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
            </a>
          ))}
          <a
            href={`mailto:?subject=${encodedSubject}&body=${encodedText}`}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 text-xs sm:text-sm font-semibold transition"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email</span>
          </a>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Text</span>
              </>
            )}
          </button>

          {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              <Share2 className="w-4 h-4" />
              <span>More Apps</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

