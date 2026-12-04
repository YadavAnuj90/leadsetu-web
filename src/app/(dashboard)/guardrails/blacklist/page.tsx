'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldBan,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  addBlacklistEntriesApi,
  fetchBlacklistEntriesApi,
  removeBlacklistEntryApi,
  type CallingBlacklistEntry,
} from '@/lib/calls-api';
import { getErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/hooks/useAuth';
import { isWorkspaceAdminRole } from '@/lib/feature-access';

const SOURCE_LABELS: Record<CallingBlacklistEntry['source'], string> = {
  manual: 'Manual Entry',
  csv_import: 'Bulk Import',
  dialer_dnd: 'Dialer DND',
  campaign_opt_out: 'Campaign Opt-Out',
};

export default function BlacklistDndVaultPage() {
  const { user } = useAuth();
  const canDelete =
    isWorkspaceAdminRole(user) || user?.role === 'manager';

  const [entries, setEntries] = useState<CallingBlacklistEntry[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Single-add form
  const [phoneInput, setPhoneInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [reasonInput, setReasonInput] = useState('Customer requested DND');

  // Bulk import toggle
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');

  const loadEntries = useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const res = await fetchBlacklistEntriesApi(q);
      setEntries(res.data || []);
      setTotalCount(res.total || 0);
    } catch (err) {
      setToast({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEntries(search);
  }, [loadEntries, search]);

  async function handleAddSingle(e: FormEvent) {
    e.preventDefault();
    if (!phoneInput.trim()) return;
    setSubmitting(true);
    setToast(null);
    try {
      const res = await addBlacklistEntriesApi({
        phone: phoneInput.trim(),
        name: nameInput.trim(),
        reason: reasonInput.trim() || 'Do Not Call / DND',
      });
      setPhoneInput('');
      setNameInput('');
      setToast({
        type: 'ok',
        text: `Blocked number added to DND Vault (${res.total} total protected).`,
      });
      await loadEntries(search);
    } catch (err) {
      setToast({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBulkImport() {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed: Array<{ phone: string; name?: string; reason?: string }> = [];
    for (const line of lines) {
      const parts = line.split(/[,\t]+/).map((p) => p.trim());
      if (parts.length === 1) {
        parsed.push({ phone: parts[0], reason: 'Bulk DND Import' });
      } else {
        // Support either `phone,name,reason` or `name,phone,reason`
        const firstDigits = parts[0].replace(/\D/g, '');
        if (firstDigits.length >= 10) {
          parsed.push({
            phone: parts[0],
            name: parts[1] || '',
            reason: parts[2] || 'Bulk DND Import',
          });
        } else {
          parsed.push({
            phone: parts[1] || '',
            name: parts[0] || '',
            reason: parts[2] || 'Bulk DND Import',
          });
        }
      }
    }

    setSubmitting(true);
    setToast(null);
    try {
      const res = await addBlacklistEntriesApi({
        entries: parsed,
        reason: 'Bulk DND Import',
      });
      setBulkText('');
      setBulkOpen(false);
      setToast({
        type: 'ok',
        text: `Imported ${res.addedCount} new + ${res.updatedCount} existing numbers (${res.skippedInvalid} invalid skipped).`,
      });
      await loadEntries(search);
    } catch (err) {
      setToast({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(entry: CallingBlacklistEntry) {
    setRemovingId(entry.id);
    setToast(null);
    try {
      await removeBlacklistEntryApi(entry.id, true);
      setToast({
        type: 'ok',
        text: `Removed ${entry.normalizedPhone} from DND Vault and unblocked matching CRM lead.`,
      });
      await loadEntries(search);
    } catch (err) {
      setToast({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <Link
            href="/calls"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand-blue mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Power Dialer
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-black text-brand-navy dark:text-white flex items-center gap-2.5">
              <ShieldBan className="w-7 h-7 text-rose-500" />
              Blacklist &amp; DND Number Vault
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              Active Guardrail · {totalCount} Blocked
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Every number listed here is automatically blocked across{' '}
            <strong>Progressive Auto-Dialer</strong> (queue exclusion + pre-dial block),{' '}
            <strong>DialMint Cloud Voice</strong>, and{' '}
            <strong>WhatsApp / CSV Broadcast Campaigns</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/guardrails/schedule"
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628] text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-brand-blue"
          >
            Calling Hours &amp; Holidays
          </Link>
          <button
            type="button"
            onClick={() => setBulkOpen((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-brand-navy dark:bg-white/10 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{bulkOpen ? 'Hide Bulk Import' : 'Bulk Paste / CSV'}</span>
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

      {/* Single Number Add Card */}
      <form
        onSubmit={(e) => void handleAddSingle(e)}
        className="rounded-3xl bg-white dark:bg-[#0D1628] border border-slate-200 dark:border-white/10 p-5 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-3">
          <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
            Mobile / Phone Number *
          </label>
          <input
            type="text"
            required
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="+91 98XXXXXXXX"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-brand-navy dark:text-white"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
            Buyer / Company Name
          </label>
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Optional label"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 text-xs text-brand-navy dark:text-white"
          />
        </div>
        <div className="md:col-span-4">
          <label className="block text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
            Reason
          </label>
          <input
            type="text"
            value={reasonInput}
            onChange={(e) => setReasonInput(e.target.value)}
            placeholder="e.g. TRAI DND / Opted out"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 text-xs text-brand-navy dark:text-white"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>Block Number</span>
          </button>
        </div>
      </form>

      {/* Bulk Paste Drawer */}
      {bulkOpen && (
        <div className="rounded-3xl bg-slate-50 dark:bg-[#0B1424] border border-slate-200 dark:border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-brand-navy dark:text-white">
                Bulk Paste DND Numbers (up to 500 at once)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                One number per line (`9811223344` or `9811223344, Rajesh, DND`).
              </p>
            </div>
          </div>
          <textarea
            rows={5}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={'+91 98112 23344, Rajesh Traders, DND\n9876543210'}
            className="w-full rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 p-3 text-xs font-mono text-brand-navy dark:text-white"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || !bulkText.trim()}
              onClick={() => void handleBulkImport()}
              className="btn-primary-brand px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Import Into Blacklist</span>
            </button>
          </div>
        </div>
      )}

      {/* Search & Table */}
      <div className="rounded-3xl bg-white dark:bg-[#0D1628] border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search phone, name, or reason..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 text-xs text-brand-navy dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadEntries(search)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-brand-blue"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading DND Vault...
          </div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <PhoneCall className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <div className="text-sm font-bold text-brand-navy dark:text-white">
              No Blacklisted Numbers Found
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Add DND numbers above or mark any buyer as{' '}
              <strong>6 · DND</strong> in your Power Dialer to block them automatically across the workspace.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Blocked Number</th>
                  <th className="py-3 px-4">Contact Label</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Added By</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-rose-600 dark:text-rose-300">
                      {entry.normalizedPhone}
                    </td>
                    <td className="py-3 px-4 font-semibold text-brand-navy dark:text-white">
                      {entry.name || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {entry.reason || 'DND'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                        {SOURCE_LABELS[entry.source] || entry.source}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                      {entry.addedByName || 'System'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canDelete ? (
                        <button
                          type="button"
                          disabled={removingId === entry.id}
                          onClick={() => void handleRemove(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:border-rose-300 disabled:opacity-50"
                        >
                          {removingId === entry.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Trash2 className="w-3 h-3" />
                          )}
                          <span>Unblock</span>
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400">Protected</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
