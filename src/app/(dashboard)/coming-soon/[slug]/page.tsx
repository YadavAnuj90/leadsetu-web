'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  EyeOff,
  Headphones,
  MessageSquareText,
  PhoneCall,
  PhoneForwarded,
  Radio,
  ShieldBan,
  Sparkles,
} from 'lucide-react';

interface ComingSoonMeta {
  title: string;
  category: string;
  subtitle: string;
  icon: typeof PhoneForwarded;
  highlights: string[];
  availableNowHref: string;
  availableNowLabel: string;
}

const COMING_SOON_CATALOG: Record<string, ComingSoonMeta> = {
  'did-numbers': {
    title: 'Business Caller ID (DID) & Voice KYC',
    category: 'DialMint Built-In Voice',
    subtitle:
      'Get your dedicated Indian virtual business number provisioned directly inside DialMint — zero third-party telecom logins or vendor setup required.',
    icon: PhoneForwarded,
    highlights: [
      'One-click GST / Business KYC upload inside DialMint',
      'Dedicated workspace Caller ID (DID) to protect brand trust & Truecaller score',
      'Built-in voice minute wallet & fair-usage tracking per plan',
      'Automatic routing from Progressive Auto-Dialer & inbound missed calls',
    ],
    availableNowHref: '/calls',
    availableNowLabel: 'Open Power Dialer',
  },
  'voice-scripts': {
    title: 'Call Pitch Scripts & Voice Templates',
    category: 'Templates & Enablement',
    subtitle:
      'Equip your sales team with live objection-handling pitch cards right inside the Progressive Auto-Dialer while speaking with buyers.',
    icon: PhoneCall,
    highlights: [
      'Stage-wise & source-wise call scripts (IndiaMART, Meta Ads, Renewal)',
      'Auto-populated {{lead_name}}, {{company}}, {{city}} dynamic variables',
      'One-click RNR follow-up voice & WhatsApp response templates',
      'Manager-approved talk tracks with conversion tracking',
    ],
    availableNowHref: '/calls',
    availableNowLabel: 'Open Power Dialer',
  },
  'sms-dlt': {
    title: 'SMS Templates & DLT Sender Headers',
    category: 'Templates & Outreach',
    subtitle:
      'Manage TRAI DLT-approved Sender IDs (Headers), Principal Entity IDs, and SMS fallback templates for leads without WhatsApp.',
    icon: MessageSquareText,
    highlights: [
      'Store multiple DLT Headers & approved Template IDs cleanly',
      'Auto-fallback SMS alerts on Missed Calls & RNR #2 sequences',
      'Variable preview & character/credit estimator before broadcast',
      'Unified delivery status log alongside WhatsApp Campaigns',
    ],
    availableNowHref: '/campaigns',
    availableNowLabel: 'Open Broadcast Campaigns',
  },
  'blacklist-dnd': {
    title: 'Blacklist & DND Number Vault',
    category: 'Calling Guardrails',
    subtitle:
      'Centralized workspace Do-Not-Dial & Do-Not-Disturb protection that stops accidental calls or blasts before any outreach leaves DialMint.',
    icon: ShieldBan,
    highlights: [
      'CSV import or 1-click block from Leads, Inbox, or Dialer',
      'Automatic pre-dial check in Progressive Auto-Dialer',
      'Automatic exclusion across all WhatsApp & Broadcast Campaigns',
      'Full audit trail of who blocked a number and why',
    ],
    availableNowHref: '/calls',
    availableNowLabel: 'Open Power Dialer',
  },
  'calling-hours': {
    title: 'Time Schedules & Holiday Guardrails',
    category: 'Calling Guardrails',
    subtitle:
      'Enforce TRAI-safe business calling windows (e.g., 9:00 AM – 8:00 PM IST) and company/national holidays automatically across your team.',
    icon: CalendarClock,
    highlights: [
      'Custom weekday shift windows & automatic night-time pause',
      'Pre-loaded Indian National & regional holiday calendar',
      'Auto-hold scheduled campaigns until the next valid window opens',
      'Admin override audit & compliance log',
    ],
    availableNowHref: '/workflows',
    availableNowLabel: 'Open Workflows',
  },
  'call-restrictions': {
    title: 'Call Restrictions & Number Masking',
    category: 'Calling Guardrails',
    subtitle:
      'Protect lead privacy with role-based customer phone masking (+91 98*** **210), daily dial caps, and export restrictions for agents.',
    icon: EyeOff,
    highlights: [
      'Hide raw customer mobile numbers from junior callers in DialMint Cloud Voice',
      'Configure per-agent daily max dials, max exports & break limits',
      'Prevent unauthorized CSV bulk downloads by telecallers',
      'Per-role rules for Sales Rep, Manager & BPO Desk',
    ],
    availableNowHref: '/settings/team',
    availableNowLabel: 'Manage Team Roles',
  },
  'live-call-monitor': {
    title: 'Live Call Monitoring (Listen / Whisper)',
    category: 'AI & Performance',
    subtitle:
      'Dedicated supervisor floor console to watch active calls in real time, monitor wrap-up speed, and coach reps live during high-value closes.',
    icon: Headphones,
    highlights: [
      'Live agent floor board (Ringing, Talking, Wrap-Up, On Break)',
      'Real-time call timer, queue depth & active campaign pacing',
      'Supervisor Listen & Whisper coaching controls (Built-In Cloud Voice)',
      'Instant AI sentiment flag if a buyer conversation escalates',
    ],
    availableNowHref: '/calls',
    availableNowLabel: 'View Basic Active Monitor',
  },
  'alert-rules': {
    title: 'Supervisor Alert Rules',
    category: 'AI & Performance',
    subtitle:
      'Instant manager notifications via WhatsApp, email, or in-app alerts when missed callbacks spike, SLA breaches approach, or dial pace drops.',
    icon: BellRing,
    highlights: [
      'Threshold alerts for unreturned missed calls (e.g., > 5 pending)',
      'Idle-rep & low dial-pace nudges for call-center managers',
      'High-value hot-lead escalation alerts to Owners',
      'Customizable alert channels per team department',
    ],
    availableNowHref: '/analytics',
    availableNowLabel: 'Open Analytics',
  },
};

const DEFAULT_META: ComingSoonMeta = {
  title: 'New DialMint Capability',
  category: 'Platform Roadmap',
  subtitle:
    'This module is actively being wired directly into DialMint so everything works out of the box with zero third-party setup.',
  icon: Sparkles,
  highlights: [
    '100% Built-In under your DialMint workspace',
    'Role-aware controls for Owners, Managers & Sales Reps',
    'Unified with Leads, Progressive Dialer & Analytics',
  ],
  availableNowHref: '/dashboard',
  availableNowLabel: 'Back to Dashboard',
};

export default function ComingSoonFeaturePage() {
  const params = useParams<{ slug?: string }>();
  const slug = String(params?.slug || '').trim().toLowerCase();
  const meta = COMING_SOON_CATALOG[slug] || DEFAULT_META;
  const Icon = meta.icon;

  const [notified, setNotified] = useState(false);

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={meta.availableNowHref}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-brand-blue dark:hover:text-sky-300 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{meta.availableNowLabel}</span>
        </Link>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
          <Radio className="w-3.5 h-3.5" />
          Coming Soon · Built-In Module
        </span>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#0D1628] border border-slate-200 dark:border-white/10 shadow-xl overflow-hidden">
        <div className="p-6 sm:p-8 bg-gradient-to-br from-[#0B1424] via-[#101F3B] to-[#0B1424] text-white border-b border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-brand-blue/25 border border-sky-400/35 flex items-center justify-center shrink-0">
              <Icon className="w-7 h-7 text-sky-300" />
            </div>
            <div className="space-y-2 flex-1">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                {meta.category}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                {meta.title}
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                {meta.subtitle}
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              What&apos;s Included When This Launches
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {meta.highlights.map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                    {item}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-white/10">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All underlying carrier &amp; compliance controls will work natively inside DialMint with zero third-party vendor setup.
            </p>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setNotified(true)}
                className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all ${
                  notified
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30'
                    : 'btn-primary-brand text-white shadow-sm'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{notified ? 'Early Access Noted' : 'Notify Me When Live'}</span>
              </button>

              <Link
                href={meta.availableNowHref}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
              >
                {meta.availableNowLabel}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
