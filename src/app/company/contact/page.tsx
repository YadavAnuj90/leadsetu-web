'use client';

import { useCallback, useEffect, useMemo, useState, FormEvent } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Navbar from '@/components/landing/Navbar';
import CTABanner from '@/components/landing/CTABanner';
import Footer from '@/components/landing/Footer';
import CompanySubnav from '@/components/company/CompanySubnav';
import { getErrorMessage } from '@/lib/api-client';
import {
  bookPublicContactSlotApi,
  fetchPublicContactSlotsApi,
  submitPublicContactInquiryApi,
  type PublicContactBookSlotResponse,
  type PublicContactSlotsResponse,
} from '@/lib/contact-api';

const HQ_EXTERNAL_BOOKING_SLUG =
  process.env.NEXT_PUBLIC_HQ_BOOKING_SLUG?.trim() || '';

function buildUpcomingDates(
  daysCount = 10,
): Array<{ ymd: string; label: string; dow: number }> {
  const out: Array<{ ymd: string; label: string; dow: number }> = [];
  const now = new Date();
  for (let i = 0; i < daysCount; i++) {
    const d = new Date(now.getTime() + i * 86_400_000);
    const ist = new Date(d.getTime() + 5.5 * 3600_000);
    const ymd = ist.toISOString().slice(0, 10);
    const dow = ist.getUTCDay();
    const label =
      i === 0
        ? 'Today'
        : i === 1
          ? 'Tomorrow'
          : ist.toLocaleDateString('en-IN', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              timeZone: 'UTC',
            });
    out.push({ ymd, label, dow });
  }
  return out;
}

export default function ContactOfficesPage() {
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('Enterprise Demo & Migration');
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<{
    inquiryId: string;
    name: string;
    company: string;
    email: string;
    topic: string;
  } | null>(null);

  // Post-submit Instant Auto-Slot Scheduler State
  const upcomingDates = useMemo(() => buildUpcomingDates(10), []);
  const [selectedDate, setSelectedDate] = useState(
    upcomingDates.find((d) => d.dow !== 0)?.ymd || upcomingDates[0]?.ymd || '',
  );
  const [slotsData, setSlotsData] = useState<PublicContactSlotsResponse | null>(
    null,
  );
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedTime24, setSelectedTime24] = useState('');
  const [bookingSlotBusy, setBookingSlotBusy] = useState(false);
  const [bookedSlot, setBookedSlot] =
    useState<PublicContactBookSlotResponse | null>(null);

  const loadSlots = useCallback(async (dateYmd: string) => {
    if (!dateYmd) return;
    setLoadingSlots(true);
    setSlotsError(null);
    setSelectedTime24('');
    try {
      const res = await fetchPublicContactSlotsApi(dateYmd);
      setSlotsData(res);
    } catch (err) {
      setSlotsError(getErrorMessage(err));
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    if (submittedRecord && !bookedSlot) {
      void loadSlots(selectedDate);
    }
  }, [submittedRecord, bookedSlot, selectedDate, loadSlots]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !company.trim() || !email.trim() || !message.trim()) {
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await submitPublicContactInquiryApi({
        name: name.trim(),
        company: company.trim(),
        email: email.trim(),
        phone: phone.trim(),
        topic,
        message: message.trim(),
      });
      setSubmittedRecord({
        inquiryId: res.inquiryId,
        name: res.name,
        company: res.company,
        email: res.email,
        topic: res.topic,
      });
      setBookedSlot(null);
      setName('');
      setCompany('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch (err) {
      setSubmitError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSlot = async () => {
    if (!submittedRecord || !selectedDate || !selectedTime24) return;
    setBookingSlotBusy(true);
    setSlotsError(null);
    try {
      const res = await bookPublicContactSlotApi(submittedRecord.inquiryId, {
        dateYmd: selectedDate,
        time24: selectedTime24,
      });
      setBookedSlot(res);
    } catch (err) {
      setSlotsError(getErrorMessage(err));
      void loadSlots(selectedDate);
    } finally {
      setBookingSlotBusy(false);
    }
  };

  const handleDownloadIcs = () => {
    if (!bookedSlot?.icsContent) return;
    const blob = new Blob([bookedSlot.icsContent], {
      type: 'text/calendar;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leadsetu-demo-${bookedSlot.bookingRef}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="min-h-screen font-sans antialiased bg-white dark:bg-[#070D19]">
      <Navbar />

      {/* ─── Hero Header ──────────────────────────────────────────────── */}
      <section className="relative pt-28 pb-16 md:pt-36 md:pb-20 overflow-hidden border-b border-slate-200/70 dark:border-slate-800">
        <div
          className="pointer-events-none absolute top-0 left-0 right-0 h-[440px] dark:opacity-35"
          style={{
            background:
              'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(0, 87, 255, 0.14) 0%, transparent 100%)',
          }}
        />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <CompanySubnav />

          <div className="block">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border bg-blue-50/90 dark:bg-[#0057FF]/15 text-[#0057FF] dark:text-sky-300 border-[#0057FF]/25">
              <MapPin className="w-3.5 h-3.5" /> Contact &amp; Corporate Desk
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900 dark:text-white leading-[1.1] max-w-3xl mx-auto">
            Talk directly with our{' '}
            <span className="bg-gradient-to-r from-[#0057FF] to-[#2563EB] dark:from-sky-400 dark:to-blue-400 bg-clip-text text-transparent">
              DialMint HQ team.
            </span>
          </h1>

          <p className="text-slate-600 dark:text-slate-300 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
            Whether you need an enterprise rollout across 50+ reps, Tally/ERP
            integration, or a live WhatsApp Cloud walkthrough, our specialists
            reply within 2 business hours.
          </p>
        </div>
      </section>

      {/* ─── Offices & Direct Inquiry Grid ────────────────────────────── */}
      <section className="py-16 md:py-24 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Office & SLA Cards */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl p-7 bg-[#FAFCFF] dark:bg-[#0D1628] border border-slate-200/85 dark:border-slate-800 shadow-sm space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0057FF] dark:text-sky-400">
                <MapPin className="w-4 h-4" /> DialMint Cloud HQ
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Product, AI &amp; Engineering Hub
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Dedicated cloud architecture, onboarding specialists, and
                pan-India B2B implementation engineering desk.
              </p>
            </div>

            <div className="rounded-3xl p-7 bg-[#FAFCFF] dark:bg-[#0D1628] border border-slate-200/85 dark:border-slate-800 shadow-sm space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0057FF] dark:text-sky-400">
                <Building2 className="w-4 h-4" /> Corporate Entity &amp; Sales
                Desk
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Executive, Sales &amp; GST Advisory Desk
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                DialMint Technologies (Anujali Technologies Pvt. Ltd.) ·
                Enterprise Billing, Compliance &amp; Partner Program.
              </p>
            </div>

            <div className="rounded-3xl p-7 bg-[#0D1628] text-white border border-white/10 shadow-xl space-y-3.5 text-xs">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                Direct Channels
              </div>
              <a
                href="tel:+918851520832"
                className="flex items-center gap-2.5 text-sm font-bold text-white hover:text-sky-300 transition-colors"
              >
                <Phone className="w-4 h-4 text-sky-400" />
                <span>+91 8851520832 (Mon–Sat, 9 AM – 8 PM IST)</span>
              </a>
              <a
                href="mailto:hello@dialmint.in"
                className="flex items-center gap-2.5 text-sm font-bold text-white hover:text-sky-300 transition-colors"
              >
                <Mail className="w-4 h-4 text-sky-400" />
                <span>hello@dialmint.in</span>
              </a>
              <a
                href="mailto:billing@dialmint.in"
                className="flex items-center gap-2.5 text-sm font-bold text-slate-300 hover:text-white transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>billing@dialmint.in (GST &amp; Procurement)</span>
              </a>
              <div className="pt-2 border-t border-white/10 flex items-center gap-2 text-emerald-300 font-semibold">
                <Clock className="w-3.5 h-3.5" />
                <span>
                  Average enterprise response time: under 2 business hours
                </span>
              </div>
            </div>
          </div>

          {/* Right Contact Inquiry + Auto-Slot Booking Card */}
          <div className="lg:col-span-7 rounded-[32px] p-7 sm:p-9 bg-white dark:bg-[#0D1628] border border-slate-200/85 dark:border-slate-800 shadow-lg">
            <div className="mb-6">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0057FF] dark:text-sky-400 mb-1">
                <MessageSquare className="w-3.5 h-3.5" /> Send a Message
              </div>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                Request an Executive Walkthrough
              </h2>
            </div>

            {submittedRecord ? (
              <div className="space-y-5">
                <div className="rounded-2xl p-5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 font-extrabold text-sm">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        Inquiry logged with DialMint HQ ({submittedRecord.company})
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-600/15">
                      Ref #{submittedRecord.inquiryId.slice(-6).toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed">
                    Topic: <strong>{submittedRecord.topic}</strong> · Updates
                    sent to <strong>{submittedRecord.email}</strong>.
                  </p>
                </div>

                {bookedSlot ? (
                  <div className="rounded-2xl p-6 bg-gradient-to-br from-[#0D1B38] to-[#081020] border border-[#0057FF]/40 text-white space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[11px] font-extrabold text-emerald-300">
                        <Sparkles className="w-3.5 h-3.5" /> Live Walkthrough
                        Confirmed
                      </span>
                      <span className="font-mono text-xs font-bold text-sky-300">
                        {bookedSlot.bookingRef}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="text-lg font-black">
                        {new Date(`${bookedSlot.dateYmd}T00:00:00Z`).toLocaleDateString(
                          'en-IN',
                          {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            timeZone: 'UTC',
                          },
                        )}{' '}
                        · {bookedSlot.slotLabel}
                      </div>
                      <p className="text-xs text-slate-300">
                        {bookedSlot.durationMinutes}-minute executive session
                        locked for <strong>{bookedSlot.name}</strong> (
                        {bookedSlot.company}).
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadIcs}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-950 hover:bg-sky-50 text-xs font-extrabold"
                      >
                        <Download className="w-4 h-4 text-[#0057FF]" />
                        <span>Add to Calendar (.ics)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSubmittedRecord(null);
                          setBookedSlot(null);
                        }}
                        className="text-xs font-bold text-slate-300 hover:text-white underline"
                      >
                        Submit another inquiry
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl p-5 sm:p-6 bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/90 dark:border-slate-800 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#0057FF] dark:text-sky-400">
                          <Calendar className="w-3.5 h-3.5" /> Skip Waiting ·
                          Book Live 30-Min Walkthrough Now
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Pick an available IST calendar slot below to confirm
                          your demo instantly.
                        </p>
                      </div>

                      {HQ_EXTERNAL_BOOKING_SLUG && (
                        <a
                          href={`/book/${HQ_EXTERNAL_BOOKING_SLUG}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0057FF] hover:underline dark:text-sky-400"
                        >
                          <span>Open Full Scheduler</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {/* Date Strip */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {upcomingDates.map((d) => {
                        const isSel = selectedDate === d.ymd;
                        return (
                          <button
                            key={d.ymd}
                            type="button"
                            disabled={d.dow === 0}
                            onClick={() => setSelectedDate(d.ymd)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold shrink-0 border transition-all ${
                              d.dow === 0
                                ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                                : isSel
                                  ? 'bg-[#0057FF] border-[#0057FF] text-white shadow-sm'
                                  : 'bg-white dark:bg-[#0D1628] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0057FF]'
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Available IST Slots */}
                    {slotsError && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                        {slotsError}
                      </div>
                    )}

                    {loadingSlots ? (
                      <div className="py-6 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0057FF]" />
                        <span>Checking live IST slots...</span>
                      </div>
                    ) : slotsData?.closedReason ? (
                      <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 py-3">
                        {slotsData.closedReason}
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {(slotsData?.slots || []).map((slot) => {
                          const picked = selectedTime24 === slot.time24;
                          return (
                            <button
                              key={slot.time24}
                              type="button"
                              disabled={!slot.available}
                              onClick={() => setSelectedTime24(slot.time24)}
                              className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all ${
                                !slot.available
                                  ? 'opacity-40 line-through cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                                  : picked
                                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                                    : 'bg-white dark:bg-[#0D1628] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0057FF]'
                              }`}
                            >
                              {slot.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setSubmittedRecord(null)}
                        className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white underline"
                      >
                        No slot needed · Done
                      </button>

                      <button
                        type="button"
                        disabled={!selectedTime24 || bookingSlotBusy}
                        onClick={handleConfirmSlot}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0057FF] hover:bg-[#0046D5] text-white text-xs font-extrabold shadow-md shadow-[#0057FF]/25 disabled:opacity-50"
                      >
                        {bookingSlotBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Calendar className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {selectedTime24
                            ? `Confirm ${slotsData?.slots.find((s) => s.time24 === selectedTime24)?.label || selectedTime24}`
                            : 'Select a Time Slot'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                {submitError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Rajesh Sharma"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-[#0057FF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Company Name
                    </label>
                    <input
                      type="text"
                      required
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="RS Electricals Pvt. Ltd."
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-[#0057FF]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Work Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.in"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-[#0057FF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Phone / WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-[#0057FF]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Inquiry Topic
                  </label>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-semibold outline-none focus:border-[#0057FF]"
                  >
                    <option>Enterprise Demo &amp; Migration</option>
                    <option>WhatsApp Cloud &amp; IndiaMART Setup</option>
                    <option>Custom ERP / Tally Integration</option>
                    <option>Partnership &amp; Channel Program</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    How can we help?
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share your team size, current workflow, or questions..."
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-[#0057FF]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#0057FF] to-[#2563EB] hover:from-[#0046D5] hover:to-[#1D4ED8] text-white font-extrabold text-sm shadow-lg shadow-[#0057FF]/25 inline-flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>
                    {submitting
                      ? 'Submitting to DialMint HQ...'
                      : 'Send Message & Pick Demo Slot'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      <CTABanner />
      <Footer />
    </main>
  );
}
