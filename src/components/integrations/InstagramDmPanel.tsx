'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  Instagram,
  Loader2,
  MessageSquareHeart,
  Save,
} from 'lucide-react';
import {
  fetchInstagramConfigApi,
  simulateInstagramEventApi,
  updateInstagramConfigApi,
  type InstagramConfigDto,
} from '@/lib/inbox-api';
import { getErrorMessage } from '@/lib/api-client';

function resolveBackendBaseUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/v1';
  return configured.replace(/\/v1\/?$/, '');
}

export default function InstagramDmPanel() {
  const [config, setConfig] = useState<InstagramConfigDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [simulating, setSimulating] = useState<'dm' | 'comment' | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [enabled, setEnabled] = useState(true);
  const [verifyToken, setVerifyToken] = useState('');
  const [igBusinessAccountId, setIgBusinessAccountId] = useState('');
  const [igUsername, setIgUsername] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [autoCommentToDm, setAutoCommentToDm] = useState(true);
  const [commentKeywords, setCommentKeywords] = useState(
    'price, rate, quote, dm, info, details, link, buy',
  );
  const [autoReplyDmText, setAutoReplyDmText] = useState('');

  const hydrate = useCallback((res: InstagramConfigDto) => {
    setConfig(res);
    setEnabled(res.enabled);
    setVerifyToken(res.verifyToken);
    setIgBusinessAccountId(res.igBusinessAccountId);
    setIgUsername(res.igUsername);
    setAccessToken('');
    setAutoCommentToDm(res.autoCommentToDm);
    setCommentKeywords(res.commentKeywords);
    setAutoReplyDmText(res.autoReplyDmText);
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchInstagramConfigApi();
      hydrate(res);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [hydrate]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const copyValue = (id: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(id);
    setTimeout(() => setCopiedKey((c) => (c === id ? null : c)), 1800);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await updateInstagramConfigApi({
        enabled,
        verifyToken: verifyToken.trim() || undefined,
        igBusinessAccountId: igBusinessAccountId.trim(),
        igUsername: igUsername.trim(),
        accessToken: accessToken.trim() || undefined,
        autoCommentToDm,
        commentKeywords: commentKeywords.trim(),
        autoReplyDmText: autoReplyDmText.trim(),
      });
      hydrate(res);
      setNotice('Saved Instagram DM & Comment-to-DM automation settings.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSimulate = async (type: 'dm' | 'comment') => {
    setSimulating(type);
    setNotice(null);
    setError(null);
    try {
      const thread = await simulateInstagramEventApi({ type });
      setNotice(
        type === 'comment'
          ? `Simulated Comment-to-DM workflow -> Thread opened for ${thread.contactName} in /inbox.`
          : `Simulated Instagram DM from ${thread.contactName} -> Visible live in /inbox.`,
      );
      await loadConfig();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSimulating(null);
    }
  };

  if (loading || !config) {
    return (
      <div className="bg-white dark:bg-[#0D1628] rounded-2xl border border-slate-200 dark:border-white/10 p-6 text-xs text-slate-400 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading Instagram DM &amp; Comment-to-DM settings...
      </div>
    );
  }

  const webhookUrl = `${resolveBackendBaseUrl()}${config.webhookPath}`;

  return (
    <div className="bg-white dark:bg-[#0D1628] rounded-2xl border border-slate-200 dark:border-white/10 p-6 shadow-sm space-y-5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-400 flex items-center justify-center shrink-0">
            <Instagram className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-brand-navy dark:text-white">
              Instagram DM &amp; Reel Comment-to-DM Unified Inbox
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Route Instagram DMs and Reel/Post keyword comments (&quot;price&quot;, &quot;quote&quot;, &quot;dm&quot;) straight into Leadsetu `/inbox` with CRM Lead creation and Graph API DM replies.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={simulating !== null}
            onClick={() => void handleSimulate('dm')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-pink-500/15 text-pink-700 dark:text-pink-300 border border-pink-500/30 font-extrabold disabled:opacity-50"
          >
            {simulating === 'dm' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FlaskConical className="w-3.5 h-3.5" />
            )}
            <span>Simulate IG DM</span>
          </button>
          <button
            type="button"
            disabled={simulating !== null}
            onClick={() => void handleSimulate('comment')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-extrabold disabled:opacity-50"
          >
            {simulating === 'comment' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <MessageSquareHeart className="w-3.5 h-3.5" />
            )}
            <span>Simulate Comment-to-DM</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-200 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 font-semibold">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#111D33] border border-slate-200 dark:border-white/10">
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-slate-400 uppercase">
              Instagram Webhook Callback URL
            </div>
            <div className="font-mono text-[11px] truncate text-brand-navy dark:text-slate-200">
              {webhookUrl}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyValue('igUrl', webhookUrl)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 font-bold shrink-0"
          >
            {copiedKey === 'igUrl' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            <span>Copy</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#111D33] border border-slate-200 dark:border-white/10">
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-slate-400 uppercase">
              Meta Verify Token (`hub.verify_token`)
            </div>
            <div className="font-mono text-[11px] truncate text-brand-navy dark:text-slate-200">
              {verifyToken}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyValue('igVerify', verifyToken)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 font-bold shrink-0"
          >
            {copiedKey === 'igVerify' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            <span>Copy</span>
          </button>
        </div>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold mb-1">IG Business Account ID</label>
            <input
              type="text"
              value={igBusinessAccountId}
              onChange={(e) => setIgBusinessAccountId(e.target.value)}
              placeholder="e.g. 1784140..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628] font-mono"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Instagram Handle</label>
            <input
              type="text"
              value={igUsername}
              onChange={(e) => setIgUsername(e.target.value)}
              placeholder="@yourbrand"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628]"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">
              Instagram / Page Access Token (Encrypted)
            </label>
            <input
              type="password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder={
                config.hasAccessToken
                  ? `Stored: ${config.accessTokenMask}`
                  : 'EAA...'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628] font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold mb-1">
              Comment-to-DM Trigger Keywords (comma-separated)
            </label>
            <input
              type="text"
              value={commentKeywords}
              onChange={(e) => setCommentKeywords(e.target.value)}
              placeholder="price, rate, quote, dm, info, details, link, buy"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628]"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">
              Comment-to-DM Instant Auto-Reply Message
            </label>
            <input
              type="text"
              value={autoReplyDmText}
              onChange={(e) => setAutoReplyDmText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              <span>Enable Instagram DM Inbox Sync</span>
            </label>
            <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={autoCommentToDm}
                onChange={(e) => setAutoCommentToDm(e.target.checked)}
              />
              <span>Auto-send private DM when reel/post comments match keywords</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy hover:bg-slate-800 text-white font-extrabold disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Instagram Settings</span>
          </button>
        </div>

        {config.lastSummary && (
          <div className="p-2.5 rounded-xl bg-pink-50/70 dark:bg-pink-500/10 border border-pink-200/80 dark:border-pink-500/20 text-[11px] text-pink-700 dark:text-pink-300 font-semibold">
            Last Activity ({config.lastReceivedAt?.slice(0, 16).replace('T', ' ')} UTC): {config.lastSummary}
          </div>
        )}
      </form>
    </div>
  );
}
