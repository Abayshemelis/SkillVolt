import React from "react";
import { ArrowRight, ExternalLink, Mail, MapPin, Phone, Zap } from "lucide-react";

export default function Footer({
  language = "en",
  onNavigate,
  onStartLearning,
  onOpenFeedback = null,
  onOpenAdminSection = null,
  user = null,
  contactInfo = null,
  fullWidth = false,
}) {
  const isAm = language === "am";
  const isAdmin = user?.role === "admin";
  const year = new Date().getFullYear();

  const email = contactInfo?.email || null;
  const phone = contactInfo?.phone || null;
  const location = contactInfo?.location || null;
  const socialLinks = Array.isArray(contactInfo?.social_links)
    ? contactInfo.social_links
    : [];
  const hasDirectContact = Boolean(email || phone || location || socialLinks.length > 0);

  const linkClass =
    "text-sm text-slate-600 hover:text-indigo-600 transition text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded";

  return (
    <footer className="bg-white border-t border-slate-200 mt-auto">
      <div
        className={
          fullWidth
            ? "w-full px-4 sm:px-6 lg:px-8 py-12"
            : "max-w-6xl mx-auto px-4 sm:px-6 py-12"
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
          {/* Column 1 — SkillVolt */}
          <div className="space-y-3">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("landing");
              }}
              className="inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded-lg"
            >
              <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white inline-flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </span>
              <span className="font-bold text-lg text-slate-900 tracking-tight">
                SkillVolt
              </span>
            </a>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isAm
                ? "በAI የተደገፈ፣ ተደራሽ እና ባለብዙ ቋንቋ ትምህርት ተማሪዎችን እናበረታታለን።"
                : "Empowering learners through AI-powered, accessible, and multilingual education."}
            </p>
          </div>

          {/* Column 2 — Quick Links */}
          <nav aria-label="Quick links" className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              {isAm ? "ፈጣን አገናኞች" : "Quick Links"}
            </h2>
            <ul className="space-y-2">
              <li>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("landing");
                  }}
                  className={linkClass}
                >
                  {isAm ? "መነሻ" : "Home"}
                </a>
              </li>
              <li>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("about");
                  }}
                  className={linkClass}
                >
                  {isAm ? "ስለ እኛ" : "About Us"}
                </a>
              </li>
              {isAdmin ? (
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAdminSection ? onOpenAdminSection("inbox") : onNavigate("admin")
                    }
                    className={linkClass}
                  >
                    {isAm ? "የእውቂያ ሳጥን" : "Contact Inbox"}
                  </button>
                </li>
              ) : (
                <li>
                  <a
                    href="/contact"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate("contact");
                    }}
                    className={linkClass}
                  >
                    {isAm ? "ያግኙን" : "Contact Us"}
                  </a>
                </li>
              )}
              <li>
                <a
                  href="/features"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("features");
                  }}
                  className={linkClass}
                >
                  {isAm ? "ባህሪያት" : "Features"}
                </a>
              </li>
              {isAdmin ? (
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAdminSection ? onOpenAdminSection("feedback") : onNavigate("admin")
                    }
                    className={linkClass}
                  >
                    {isAm ? "የተማሪዎች ግብረመልስ" : "Feedback Queue"}
                  </button>
                </li>
              ) : (
                onOpenFeedback && (
                  <li>
                    <button
                      type="button"
                      onClick={onOpenFeedback}
                      className={linkClass}
                    >
                      {isAm ? "ግብረመልስ" : "Feedback"}
                    </button>
                  </li>
                )
              )}
            </ul>
          </nav>

          {/* Column 3 — Learning */}
          <nav aria-label="Learning features" className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              {isAm ? "መማር" : "Learning"}
            </h2>
            <ul className="space-y-2">
              <li>
                <a
                  href="/learn"
                  onClick={(e) => {
                    e.preventDefault();
                    onStartLearning();
                  }}
                  className={linkClass}
                >
                  {isAm ? "የAI መምህር ረዳት" : "AI Learning Assistant"}
                </a>
              </li>
              <li>
                <a
                  href="/about#text-to-speech"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("about", "text-to-speech");
                  }}
                  className={linkClass}
                >
                  {isAm ? "ጽሑፍ ወደ ድምጽ (TTS)" : "Text-to-Speech"}
                </a>
              </li>
              <li>
                <a
                  href="/about#speech-to-text"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("about", "speech-to-text");
                  }}
                  className={linkClass}
                >
                  {isAm ? "ድምጽ ወደ ጽሑፍ (STT)" : "Speech-to-Text"}
                </a>
              </li>
              <li>
                <a
                  href="/#languages"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("landing", "languages");
                  }}
                  className={linkClass}
                >
                  {isAm ? "የሚደገፉ ቋንቋዎች" : "Supported Languages"}
                </a>
              </li>
            </ul>
          </nav>

          {/* Column 4 — Contact */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
              {isAm ? "መገኛ" : "Contact"}
            </h2>
            {hasDirectContact ? (
              <div className="space-y-2.5 text-sm text-slate-600">
                {email && (
                  <a
                    href={`mailto:${email}`}
                    className="flex items-center gap-2 hover:text-indigo-600 transition break-all"
                  >
                    <Mail className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>{email}</span>
                  </a>
                )}
                {phone && (
                  <a
                    href={`tel:${phone}`}
                    className="flex items-center gap-2 hover:text-indigo-600 transition"
                  >
                    <Phone className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>{phone}</span>
                  </a>
                )}
                {location && (
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{location}</span>
                  </div>
                )}
                {socialLinks.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {socialLinks.map((s) => (
                      <a
                        key={s.id}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
                      >
                        <span>{s.label}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
                {isAdmin && (
                  <div className="pt-2 border-t border-slate-100 flex flex-col items-start gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenAdminSection ? onOpenAdminSection("inbox") : onNavigate("admin")
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition"
                    >
                      <span>{isAm ? "የእውቂያ ሳጥን ክፈት" : "Open Contact Inbox"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenAdminSection ? onOpenAdminSection("feedback") : onNavigate("admin")
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-indigo-600 transition"
                    >
                      <span>{isAm ? "ግብረመልስ ክፈት" : "Review Feedback Queue"}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            ) : isAdmin ? (
              <div className="space-y-2.5 text-sm text-slate-600">
                <p className="leading-relaxed">
                  {isAm
                    ? "የአስተዳዳሪ መለያ ገብተዋል። የተጠቃሚ ጥያቄዎችን እና ግብረመልሶችን በቀጥታ ያስተዳድሩ።"
                    : "Signed in as Admin. Manage incoming inquiries and learner feedback in the Admin Console."}
                </p>
                <div className="flex flex-col items-start gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAdminSection ? onOpenAdminSection("inbox") : onNavigate("admin")
                    }
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                  >
                    <span>{isAm ? "የእውቂያ ሳጥን ክፈት" : "Open Contact Inbox"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAdminSection ? onOpenAdminSection("feedback") : onNavigate("admin")
                    }
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                  >
                    <span>{isAm ? "ግብረመልሶችን ይገምግሙ" : "Review Feedback Queue"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 text-sm text-slate-600">
                <p className="leading-relaxed">
                  {isAm
                    ? "ጥያቄ ወይም የድጋፍ እርዳታ ካስፈለገዎት ለቡድናችን በቀጥታ መልእክት ይላኩ።"
                    : "Questions, support, or partnerships? Reach the SkillVolt team directly."}
                </p>
                <div className="flex flex-col items-start gap-2">
                  <a
                    href="/contact"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate("contact");
                    }}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                  >
                    <span>{isAm ? "መልእክት ይላኩ" : "Open Contact Form"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  {onOpenFeedback && (
                    <button
                      type="button"
                      onClick={onOpenFeedback}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                    >
                      <span>{isAm ? "ግብረመልስ ይስጡ" : "Share Learning Feedback"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="mt-10 pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {year} SkillVolt. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("about");
              }}
              className="hover:text-indigo-600 transition"
            >
              {isAm ? "ስለ እኛ" : "About Us"}
            </a>
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onOpenAdminSection ? onOpenAdminSection("inbox") : onNavigate("admin")
                  }
                  className="hover:text-indigo-600 transition"
                >
                  {isAm ? "የእውቂያ ሳጥን" : "Contact Inbox"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenAdminSection ? onOpenAdminSection("feedback") : onNavigate("admin")
                  }
                  className="hover:text-indigo-600 transition"
                >
                  {isAm ? "ግብረመልስ" : "Feedback Queue"}
                </button>
              </>
            ) : (
              <>
                <a
                  href="/contact"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate("contact");
                  }}
                  className="hover:text-indigo-600 transition"
                >
                  {isAm ? "ያግኙን" : "Contact Us"}
                </a>
                {onOpenFeedback && (
                  <button
                    type="button"
                    onClick={onOpenFeedback}
                    className="hover:text-indigo-600 transition"
                  >
                    {isAm ? "ግብረመልስ" : "Feedback"}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}

