'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  fetchCallingScheduleApi,
  updateCallingScheduleApi,
  type CallingHolidayEntry,
  type CallingScheduleConfig,
  type CallingScheduleStatus,
} from '@/lib/calls-api';
import { getErrorMessage } from '@/lib/api-client';

const WEEK_DAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 0, label: 'Sun' },
];

export default function CallingScheduleGuardrailsPage() {
  const [schedule, setSchedule] = useState<CallingScheduleConfig | null>(null);
  const [status, setStatus] = useState<CallingScheduleStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Add Holiday form
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchCallingScheduleApi();
      setSchedule(res.schedule);
      setStatus(res.status);
    } catch (err) {
      setToast({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  function toggleWorkingDay(dayId: number) {
    if (!schedule) return;
    const exists = schedule.workingDays.includes(dayId);
    const next = exists
      ? schedule.workingDays.filter((d) => d !== dayId)
      : [...schedule.workingDays, dayId];
    if (next.length === 0) return;
    setSchedule({ ...schedule, workingDays: next });
  }

  function handleAddHoliday(e: FormEvent) {
    e.preventDefault();
    if (!schedule || !newHolidayDate) return;
    const name = newHolidayName.trim() || 'Company Holiday';
    const filtered = schedule.holidays.filter((h) => h.date !== newHolidayDate);
    const next: CallingHolidayEntry[] = [
      ...filtered,
      { date: newHolidayDate, name },
    ].sort((a, b) => a.date.localeCompare(b.date));
    setSchedule({ ...schedule, holidays: next });
    setNewHolidayDate('');
    setNewHolidayName('');
  }

  function removeHoliday(date: string) {
    if (!schedule) return;
    setSchedule({
      ...schedule,
      holidays: schedule.holidays.filter((h) => h.date !== date),
    });
  }

  async function saveSchedule(nextPayload?: Partial<CallingScheduleConfig>) {
    const payload = nextPayload || schedule;
    if (!payload) return;
    setSaving(true);
    setToast(null);
    try {
      const res = await updateCallingScheduleApi(payload);
      setSchedule(res.schedule);
      setStatus(res.status);
      setToast({
        type: 'ok',
        text: res.schedule.enabled
          ? 'Calling Hours & Holiday Guardrails saved and active.'
          : 'Calling Hours enforcement turned OFF (unlimited hours allowed).',
      });
    } catch (err) {
      setToast({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  function applyTraiPreset() {
    if (!schedule) return;
    const preset: CallingScheduleConfig = {
      ...schedule,
      enabled: true,
      startHour: '09:00',
      endHour: '20:00',
      workingDays: [1, 2, 3, 4, 5, 6],
      blockHolidays: true,
      applyToDialer: true,
      applyToCampaigns: true,
    };
    setSchedule(preset);
    void saveSchedule(preset);
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <Link
            href="/calls"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand-blue mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Power Dialer
          </Link>
          <h1 className="text-2xl font-black text-brand-navy dark:text-white flex items-center gap-2.5">
            <CalendarClock className="w-7 h-7 text-brand-blue" />
            Calling Hours &amp; Holiday Guardrails
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Automatically pause outbound Progressive Dialer calls and Broadcast launches outside approved IST working shifts and on Indian holidays.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/guardrails/blacklist"
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628] text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-brand-blue"
          >
            Blacklist / DND Vault
          </Link>
          <button
            type="button"
            disabled={saving || !schedule}
            onClick={applyTraiPreset}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Apply TRAI Safe (9 AM – 8 PM Mon–Sat)</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2 border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700/40'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 border-rose-200 dark:border-rose-700/40'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {loading || !schedule ? (
        <div className="p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading Calling Schedule...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Live Status Banner */}
          {status && (
            <div
              className={`rounded-3xl p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                status.allowed
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-500/35'
              }`}
            >
              <div className="flex items-start gap-3">
                {status.allowed ? (
                  <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Clock className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-brand-navy dark:text-white">
                    Current Status ({status.istDate} · {status.istTime} IST):{' '}
                    <span
                      className={
                        status.allowed
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }
                    >
                      {status.allowed ? 'CALLING OPEN' : 'OUTBOUND PAUSED'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    {status.reason}
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-white dark:bg-[#0D1628] border border-slate-200 dark:border-white/10 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={schedule.enabled}
                  onChange={(e) =>
                    setSchedule({ ...schedule, enabled: e.target.checked })
                  }
                  className="rounded border-slate-300 text-brand-blue w-4 h-4"
                />
                <span className="text-xs font-extrabold text-brand-navy dark:text-white">
                  Enforce Guardrail
                </span>
              </label>
            </div>
          )}

          {/* Working Hours & Days Card */}
          <div className="rounded-3xl bg-white dark:bg-[#0D1628] border border-slate-200 dark:border-white/10 p-6 shadow-sm space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1.5">
                  Daily Calling Start Time (IST)
                </label>
                <input
                  type="time"
                  value={schedule.startHour}
                  onChange={(e) =>
                    setSchedule({ ...schedule, startHour: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 text-sm font-mono font-bold text-brand-navy dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1.5">
                  Daily Calling Cutoff Time (IST)
                </label>
                <input
                  type="time"
                  value={schedule.endHour}
                  onChange={(e) =>
                    setSchedule({ ...schedule, endHour: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 text-sm font-mono font-bold text-brand-navy dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-2">
                Allowed Working Days
              </label>
              <div className="flex flex-wrap gap-2">
                {WEEK_DAYS.map((day) => {
                  const selected = schedule.workingDays.includes(day.id);
                  return (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => toggleWorkingDay(day.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
                        selected
                          ? 'bg-brand-blue text-white border-brand-blue shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/15'
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
              <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedule.applyToDialer}
                  onChange={(e) =>
                    setSchedule({ ...schedule, applyToDialer: e.target.checked })
                  }
                  className="rounded border-slate-300 text-brand-blue"
                />
                <span>Guard Progressive Dialer</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedule.applyToCampaigns}
                  onChange={(e) =>
                    setSchedule({
                      ...schedule,
                      applyToCampaigns: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-brand-blue"
                />
                <span>Guard Broadcast Launches</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedule.blockHolidays}
                  onChange={(e) =>
                    setSchedule({ ...schedule, blockHolidays: e.target.checked })
                  }
                  className="rounded border-slate-300 text-brand-blue"
                />
                <span>Pause on Configured Holidays</span>
              </label>
            </div>
          </div>

          {/* Holidays Card */}
          <div className="rounded-3xl bg-white dark:bg-[#0D1628] border border-slate-200 dark:border-white/10 p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-brand-navy dark:text-white">
                  Holiday Calendar ({schedule.holidays.length})
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Outbound auto-dialing &amp; campaign launches pause automatically on these dates (IST).
                </p>
              </div>
            </div>

            <form
              onSubmit={handleAddHoliday}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="sm:col-span-4">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Holiday Date
                </label>
                <input
                  type="date"
                  required
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 text-xs text-brand-navy dark:text-white"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Holiday Name
                </label>
                <input
                  type="text"
                  required
                  value={newHolidayName}
                  onChange={(e) => setNewHolidayName(e.target.value)}
                  placeholder="e.g. Diwali / Holi / Company Offsite"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 text-xs text-brand-navy dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full px-3 py-2 rounded-xl border border-brand-blue/40 bg-brand-blue/10 text-brand-blue dark:text-sky-300 text-xs font-extrabold inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Date
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-white/5 border border-slate-200/80 dark:border-white/10 rounded-2xl overflow-hidden">
              {schedule.holidays.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  No holidays configured yet.
                </div>
              ) : (
                schedule.holidays.map((h) => (
                  <div
                    key={h.date}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs bg-white dark:bg-transparent"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-brand-blue dark:text-sky-300">
                        {h.date}
                      </span>
                      <span className="font-semibold text-brand-navy dark:text-white">
                        {h.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeHoliday(h.date)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="Remove Holiday"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSchedule()}
                className="btn-primary-brand px-6 py-2.5 rounded-xl text-xs font-extrabold text-white inline-flex items-center gap-2 shadow-sm disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Save Guardrail Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
