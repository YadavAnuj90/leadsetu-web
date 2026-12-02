'use client';

import React, { useState } from 'react';
import {
  Check,
  Chrome,
  Copy,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { issueChromeExtensionTokenApi } from '@/lib/leads-capture-api';
import { getErrorMessage } from '@/lib/api-client';

export default function ChromeExtensionPanel() {
  const [generating, setGenerating] = useState(false);
  const [tokenData, setTokenData] = useState<{
    token: string;
    expiresInDays: number;
    email: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apiBaseUrl =
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/v1';
  const webBaseUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'http://localhost:3000';

  const copyText = (id: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
  };

  const handleGenerateToken = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await issueChromeExtensionTokenApi();
      setTokenData(res);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="bg-white dark:bg-[#0D1628] rounded-2xl border border-slate-200 dark:border-white/10 p-6 shadow-sm space-y-5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-white/10 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-blue/15 text-brand-blue flex items-center justify-center shrink-0">
            <Chrome className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-brand-navy dark:text-white">
              DialMint 1-Click CRM Clipper (Manifest V3 Chrome Side Panel)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Auto-extract buyer name, +91 mobile, email, company &amp; inquiry context directly from LinkedIn, Gmail, WhatsApp Web, IndiaMART &amp; TradeIndia tabs.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={generating}
          onClick={() => void handleGenerateToken()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-blue hover:bg-blue-700 text-white font-extrabold disabled:opacity-50"
        >
          {generating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <KeyRound className="w-3.5 h-3.5" />
          )}
          <span>Generate 30-Day Extension Token</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 font-semibold">
          {error}
        </div>
      )}

      {tokenData && (
        <div className="p-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              <span>
                30-Day Bearer Token Issued ({tokenData.email} · Valid {tokenData.expiresInDays} days)
              </span>
            </div>
            <button
              type="button"
              onClick={() => copyText('extToken', tokenData.token)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold"
            >
              {copiedId === 'extToken' ? (
                <Check className="w-3 h-3" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>{copiedId === 'extToken' ? 'Copied Token!' : 'Copy Token'}</span>
            </button>
          </div>
          <div className="p-2.5 rounded-xl bg-white dark:bg-[#0D1628] border border-emerald-200/80 dark:border-white/10 font-mono text-[11px] break-all text-slate-700 dark:text-slate-200">
            {tokenData.token}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#111D33] border border-slate-200 dark:border-white/10">
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-slate-400 uppercase">
              API Base URL (Paste in Extension ⚙)
            </div>
            <div className="font-mono text-[11px] truncate text-brand-navy dark:text-slate-200">
              {apiBaseUrl}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyText('apiBase', apiBaseUrl)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 font-bold shrink-0"
          >
            {copiedId === 'apiBase' ? (
              <Check className="w-3 h-3 text-emerald-600" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>Copy</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#111D33] border border-slate-200 dark:border-white/10">
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-slate-400 uppercase">
              Web App URL (For 360° Lead Links)
            </div>
            <div className="font-mono text-[11px] truncate text-brand-navy dark:text-slate-200">
              {webBaseUrl}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyText('webBase', webBaseUrl)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 font-bold shrink-0"
          >
            {copiedId === 'webBase' ? (
              <Check className="w-3 h-3 text-emerald-600" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>Copy</span>
          </button>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#111D33] border border-slate-200/80 dark:border-white/10 space-y-2">
        <div className="inline-flex items-center gap-1.5 font-extrabold text-brand-navy dark:text-white">
          <Sparkles className="w-3.5 h-3.5 text-brand-blue" />
          <span>4-Step Load Unpacked Guide (Works in Chrome, Edge &amp; Brave)</span>
        </div>
        <ol className="list-decimal pl-5 space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
          <li>
            Open <span className="font-mono bg-white dark:bg-[#0D1628] px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10">chrome://extensions</span> and turn <strong>Developer mode</strong> ON (top-right).
          </li>
          <li>
            Click <strong>Load unpacked</strong> and select the project&apos;s <span className="font-mono bg-white dark:bg-[#0D1628] px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/10">leadsetu-chrome-extension</span> folder.
          </li>
          <li>
            Click the <strong>DialMint 1-Click CRM Clipper</strong> icon in Chrome toolbar to open the Side Panel, click <span className="font-mono">⚙</span>, and paste your API URL + 30-day token.
          </li>
          <li>
            Browse LinkedIn, Gmail, WhatsApp Web, IndiaMART, or TradeIndia and click <strong>1-Click Save to DialMint CRM</strong> (auto-checks existing CRM deals + creates optional follow-up tasks!).
          </li>
        </ol>
      </div>
    </div>
  );
}
