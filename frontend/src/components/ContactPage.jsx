import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  Shield,
} from "lucide-react";
import { api } from "../services/api";
import Footer from "./Footer";
import PublicNavbar from "./PublicNavbar";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function ContactPage({
  language = "en",
  onLanguageChange,
  languages = [],
  onNavigate,
  onStartLearning,
  onOpenFeedback = null,
  onOpenAdminSection = null,
  user = null,
  theme = "light",
  onToggleTheme,
  contactInfo = null,
}) {
  const isAm = language === "am";
  const isAdmin = user?.role === "admin";

  const [form, setForm] = useState({
    full_name: user?.full_name || "",
    email: user?.email || "",
    subject: "",
    message: "",
    website: "", // hidden honeypot field
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [showAdminPreviewForm, setShowAdminPreviewForm] = useState(false);
  const [myMessages, setMyMessages] = useState([]);

  useEffect(() => {
    if (!user) {
      setMyMessages([]);
      return;
    }
    setForm((prev) => ({
      ...prev,
      full_name: prev.full_name || user.full_name || "",
      email: prev.email || user.email || "",
    }));
    if (user.role !== "admin") {
      api
        .getMyContactMessages()
        .then((res) => setMyMessages(res?.messages || []))
        .catch(() => {});
    }
  }, [user]);

  const email = contactInfo?.email || null;
  const phone = contactInfo?.phone || null;
  const location = contactInfo?.location || null;
  const socialLinks = Array.isArray(contactInfo?.social_links)
    ? contactInfo.social_links
    : [];
  const hasAnyContactInfo = Boolean(email || phone || location || socialLinks.length > 0);

  const validate = () => {
    const errors = {};
    const name = form.full_name.trim();
    const mail = form.email.trim();
    const subj = form.subject.trim();
    const msg = form.message.trim();

    if (!name) {
      errors.full_name = "Please enter your full name.";
    } else if (name.length < 2) {
      errors.full_name = "Full name must be at least 2 characters.";
    }

    if (!mail) {
      errors.email = "Please enter your email address.";
    } else if (!EMAIL_REGEX.test(mail)) {
      errors.email = "Please enter a valid email address (e.g., name@example.com).";
    }

    if (!subj) {
      errors.subject = "Please enter a subject.";
    } else if (subj.length < 3) {
      errors.subject = "Subject must be at least 3 characters.";
    }

    if (!msg) {
      errors.message = "Please enter your message.";
    } else if (msg.length < 10) {
      errors.message = "Message must be at least 10 characters.";
    }

    return errors;
  };

  const handleChange = (field) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
    if (submitError) setSubmitError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitError("");
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.submitContact({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
        website: form.website,
      });
      setSubmittedRecord(response);
      setFieldErrors({});
      setForm({
        full_name: user?.full_name || "",
        email: user?.email || "",
        subject: "",
        message: "",
        website: "",
      });
      if (user && !isAdmin) {
        api
          .getMyContactMessages()
          .then((res) => setMyMessages(res?.messages || []))
          .catch(() => {});
      }
    } catch (err) {
      setSubmitError(
        err?.message || "We could not send your message right now. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <PublicNavbar
        activeView="contact"
        language={language}
        onLanguageChange={onLanguageChange}
        languages={languages}
        onNavigate={onNavigate}
        onStartLearning={onStartLearning}
        onOpenAdminSection={onOpenAdminSection}
        user={user}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
        {/* Header Banner */}
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold">
            <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>{isAm ? "ያግኙን" : "Contact Us"}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            {isAm ? "ከSkillVolt ቡድን ጋር ይገናኙ" : "Get in touch with the SkillVolt team"}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            {isAm
              ? "ስለ አገልግሎት ድጋፍ፣ መለያ እርዳታ ወይም የትብብር ጥያቄዎች ካለዎት ለSkillVolt ቡድን መልእክት ይላኩ።"
              : "Need help from our team, partnership info, or support inquiries? Send us a direct message and our team can reply by email."}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Contact Information Panel */}
          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-6 shadow-xs">
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-slate-900">
                {isAm ? "የመገኛ መረጃ" : "Contact Information"}
              </h2>
              <p className="text-sm text-slate-600">
                Direct channels configured for SkillVolt support and outreach.
              </p>
            </div>

            {hasAnyContactInfo ? (
              <div className="space-y-4 text-sm">
                {email && (
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 inline-flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-500">Email</div>
                      <a
                        href={`mailto:${email}`}
                        className="font-semibold text-slate-900 hover:text-indigo-600 transition break-all"
                      >
                        {email}
                      </a>
                    </div>
                  </div>
                )}

                {phone && (
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 inline-flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Phone</div>
                      <a
                        href={`tel:${phone}`}
                        className="font-semibold text-slate-900 hover:text-indigo-600 transition"
                      >
                        {phone}
                      </a>
                    </div>
                  </div>
                )}

                {location && (
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 inline-flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-xs font-medium text-slate-500">Location</div>
                      <div className="font-semibold text-slate-900">{location}</div>
                    </div>
                  </div>
                )}

                {socialLinks.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-xs font-medium text-slate-500">Social Channels</div>
                    <div className="flex flex-wrap gap-2">
                      {socialLinks.map((s) => (
                        <a
                          key={s.id}
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
                        >
                          <span>{s.label}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4 text-sm text-indigo-900 space-y-1.5">
                <p className="font-semibold">Message Form Active</p>
                <p className="text-xs leading-relaxed opacity-90">
                  Direct email, phone, or social links have not been configured yet. Use the form on this page to submit your inquiry directly into SkillVolt's database.
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 leading-relaxed space-y-1.5">
              <p>You do not need an account to contact us. Every valid message submitted here goes straight to the team inbox for email follow-up.</p>
              <p className="text-slate-600">
                <strong>Tip:</strong> Want to rate an AI lesson, report a bug, or suggest a topic? Sign in and use the in-app <strong>Feedback</strong> button.
              </p>
            </div>
          </aside>

          {/* Contact Form OR Admin Console Notice */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
            {isAdmin && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                  <Shield className="w-4 h-4 text-indigo-600" />
                  <span>{isAm ? "የአስተዳዳሪ እይታ" : "Administrator Mode"}</span>
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900">
                    {isAm
                      ? "የተጠቃሚ መልዕክቶችን በአስተዳዳሪ ሳጥን ውስጥ ያስተዳድሩ"
                      : "Manage incoming inquiries in Team Contact Inbox"}
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {isAm
                      ? "በአስተዳዳሪ መለያ ገብተዋል። ተማሪዎች እና ጎብኚዎች የሚልኩትን መልዕክት ማየት እና መመለስ ከፈለጉ ወደ Team Contact Inbox ይሂዱ።"
                      : "You are signed in as an Administrator. Instead of sending a support ticket to yourself, open Team Contact Inbox to review messages and reply to learners."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAdminSection ? onOpenAdminSection("inbox") : onNavigate("admin")
                    }
                    className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition"
                  >
                    <span>{isAm ? "የእውቂያ ሳጥን ክፈት" : "Open Team Contact Inbox"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAdminPreviewForm((v) => !v)}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 transition"
                  >
                    {showAdminPreviewForm
                      ? isAm
                        ? "ቅድመ-እይታ ደብቅ"
                        : "Hide public form preview"
                      : isAm
                        ? "የህዝብ ቅጹን አሳይ"
                        : "Preview public contact form"}
                  </button>
                </div>
              </div>
            )}

            {(!isAdmin || showAdminPreviewForm) && (
              <>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 mb-1">
                    {isAm ? "መልእክት ይላኩ" : "Send us a Message"}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    All fields marked below are required.
                  </p>
                </div>

            {submittedRecord && (
              <div
                role="status"
                className="mb-6 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-4 flex items-start gap-3"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-sm space-y-1">
                  <p className="font-semibold">{submittedRecord.message}</p>
                  <p className="text-xs opacity-85">
                    Reference ID: <span className="font-mono">{submittedRecord.id}</span>
                  </p>
                </div>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mb-6 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 flex items-start gap-3 text-sm"
              >
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Honeypot anti-spam field — invisible to real users */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="contact-website">Leave this blank</label>
                <input
                  id="contact-website"
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.website}
                  onChange={handleChange("website")}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-name"
                    className="block text-xs sm:text-sm font-medium text-slate-800"
                  >
                    Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={form.full_name}
                    onChange={handleChange("full_name")}
                    placeholder="Abebe Bikila"
                    aria-invalid={Boolean(fieldErrors.full_name)}
                    aria-describedby={fieldErrors.full_name ? "err-name" : undefined}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 ${
                      fieldErrors.full_name ? "border-rose-400" : "border-slate-200"
                    }`}
                  />
                  {fieldErrors.full_name && (
                    <p id="err-name" role="alert" className="text-xs text-rose-700">
                      {fieldErrors.full_name}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-email"
                    className="block text-xs sm:text-sm font-medium text-slate-800"
                  >
                    Email Address <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={handleChange("email")}
                    placeholder="you@example.com"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? "err-email" : undefined}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 ${
                      fieldErrors.email ? "border-rose-400" : "border-slate-200"
                    }`}
                  />
                  {fieldErrors.email && (
                    <p id="err-email" role="alert" className="text-xs text-rose-700">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="contact-subject"
                  className="block text-xs sm:text-sm font-medium text-slate-800"
                >
                  Subject <span className="text-rose-600">*</span>
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={form.subject}
                  onChange={handleChange("subject")}
                  placeholder="Question about Amharic learning topics"
                  aria-invalid={Boolean(fieldErrors.subject)}
                  aria-describedby={fieldErrors.subject ? "err-subject" : undefined}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 ${
                    fieldErrors.subject ? "border-rose-400" : "border-slate-200"
                  }`}
                />
                {fieldErrors.subject && (
                  <p id="err-subject" role="alert" className="text-xs text-rose-700">
                    {fieldErrors.subject}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="contact-message"
                  className="block text-xs sm:text-sm font-medium text-slate-800"
                >
                  Message <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  required
                  value={form.message}
                  onChange={handleChange("message")}
                  placeholder="Tell us how we can help..."
                  aria-invalid={Boolean(fieldErrors.message)}
                  aria-describedby={fieldErrors.message ? "err-message" : undefined}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 resize-y ${
                    fieldErrors.message ? "border-rose-400" : "border-slate-200"
                  }`}
                />
                {fieldErrors.message && (
                  <p id="err-message" role="alert" className="text-xs text-rose-700">
                    {fieldErrors.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold px-6 py-3 rounded-xl shadow-xs transition text-sm sm:text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending message...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Send Message</span>
                  </>
                )}
              </button>
            </form>
              </>
            )}
          </section>
        </div>

        {/* Signed-in learner's Contact Inquiries & Team Replies */}
        {user && !isAdmin && myMessages.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                {isAm ? "የእርስዎ መልዕክቶች እና የቡድን መልሶች" : "Your Contact Inquiries & Team Replies"}
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {myMessages.length} {isAm ? "ተልኳል" : myMessages.length === 1 ? "message" : "messages"}
              </span>
            </div>
            <div className="space-y-3">
              {myMessages.map((m) => (
                <article
                  key={m.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">{m.subject}</span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          m.status === "resolved"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : m.status === "read"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">
                      {new Date(m.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">
                    {m.message}
                  </p>
                  {m.admin_reply && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-indigo-700">
                        <span>{isAm ? "የSkillVolt ቡድን መልስ" : "SkillVolt Team Reply"}</span>
                        {m.replied_at && (
                          <span className="font-normal text-indigo-600/80">
                            {new Date(m.replied_at).toLocaleString()}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-800 whitespace-pre-wrap break-words">
                        {m.admin_reply}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer
        language={language}
        onNavigate={onNavigate}
        onStartLearning={onStartLearning}
        onOpenFeedback={onOpenFeedback}
        onOpenAdminSection={onOpenAdminSection}
        user={user}
        contactInfo={contactInfo}
      />
    </div>
  );
}

