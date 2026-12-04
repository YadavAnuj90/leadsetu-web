'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Crown,
  ImagePlus,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { BUSINESS_MODE_OPTIONS } from '@/lib/business-modes';
import { prepareOrganizationLogoDataUrl } from '@/lib/logo-upload';
import type { WorkspaceBusinessMode } from '@/types/contracts';

const ROLE_OPTIONS = [
  {
    id: 'company_owner',
    label: 'Company Owner / Founder',
    sub: 'Company Name & Business Email required',
    isOwner: true,
  },
  {
    id: 'sales_head',
    label: 'Head of Sales / VP',
    sub: 'Revenue & team leader',
    isOwner: false,
  },
  {
    id: 'operations_admin',
    label: 'Operations / Admin',
    sub: 'CRM, billing & setup',
    isOwner: false,
  },
  {
    id: 'sales_manager',
    label: 'Sales Manager',
    sub: 'Pipeline & rep coaching',
    isOwner: false,
  },
  {
    id: 'team_member',
    label: 'Sales Rep / Executive',
    sub: 'Daily calls & follow-ups',
    isOwner: false,
  },
] as const;

const TEAM_SIZE_OPTIONS = [
  { id: 'Just me (1)', label: 'Just me (1)' },
  { id: '2-5', label: '2 – 5 people' },
  { id: '6-15', label: '6 – 15 people' },
  { id: '16-50', label: '16 – 50 people' },
  { id: '50+', label: '50+ team' },
];

export default function OnboardingPage() {
  const router = useRouter();
  const {
    user,
    tenant,
    isAuthenticated,
    isHydrated,
    isLoading,
    error,
    clearError,
    completeOnboarding,
    requestLogout,
  } = useAuth();

  const [yourRole, setYourRole] = useState<string>('company_owner');
  const [companyName, setCompanyName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [teamSize, setTeamSize] = useState('2-5');
  const [businessMode, setBusinessMode] = useState<WorkspaceBusinessMode>('b2b');
  const [city, setCity] = useState('New Delhi');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoError, setLogoError] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!isHydrated) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    if (user?.role === 'super_admin') {
      router.replace('/super-admin');
      return;
    }
    if (tenant?.onboardingCompleted === true) {
      router.replace('/dashboard');
    }
  }, [
    isHydrated,
    isAuthenticated,
    user?.role,
    tenant?.onboardingCompleted,
    router,
  ]);

  useEffect(() => {
    if (!user && !tenant) return;
    const rawCompany = (tenant?.companyName || '').trim();
    const isAutoPlaceholder =
      !rawCompany ||
      rawCompany === 'DialMint Workspace' ||
      rawCompany.endsWith("'s Workspace");
    if (!companyName && !isAutoPlaceholder) {
      setCompanyName(rawCompany);
    }
    if (!businessEmail && (tenant?.email || user?.email)) {
      setBusinessEmail(tenant?.email || user?.email || '');
    }
    if (!phone && (user?.phone || tenant?.phone)) {
      const cleaned = (user?.phone || tenant?.phone || '').replace(/^\+91\s*/, '');
      setPhone(cleaned);
    }
    if (tenant?.businessMode) {
      setBusinessMode(tenant.businessMode);
    }
    if (tenant?.city) {
      setCity(tenant.city);
    }
  }, [user, tenant]); // eslint-disable-line react-hooks/exhaustive-deps

  const isCompanyOwner = yourRole === 'company_owner';
  const activeRoleMeta =
    ROLE_OPTIONS.find((r) => r.id === yourRole) || ROLE_OPTIONS[0];
  const activeModeMeta =
    BUSINESS_MODE_OPTIONS.find((m) => m.id === businessMode) ||
    BUSINESS_MODE_OPTIONS[0];

  const handleLogoPick = async (file?: File | null) => {
    if (!file) return;
    setLogoError(null);
    try {
      const prepared = await prepareOrganizationLogoDataUrl(file);
      setLogoUrl(prepared);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Unable to load logo.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);

    if (isCompanyOwner && !companyName.trim()) {
      setLocalError('Company Name is required when registering as Company Owner.');
      return;
    }
    if (
      isCompanyOwner &&
      (!businessEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail.trim()))
    ) {
      setLocalError('Valid Business Email is required for Company Owners.');
      return;
    }

    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setLocalError('Please enter a valid 10-digit Phone / WhatsApp number.');
      return;
    }

    const formattedPhone = phone.trim().startsWith('+')
      ? phone.trim()
      : `+91 ${phone.trim()}`;

    try {
      await completeOnboarding({
        yourRole,
        companyName: companyName.trim() || undefined,
        businessEmail: businessEmail.trim() || undefined,
        phone: formattedPhone,
        teamSize,
        businessMode,
        city,
        ...(logoUrl ? { logoUrl } : {}),
      });
    } catch {
      // handled in useAuth error state
    }
  };

  if (!isHydrated || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFF] dark:bg-[#070D19]">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-brand-navy dark:text-slate-100">
          <Loader2 className="w-5 h-5 animate-spin text-brand-blue" />
          <span>Loading workspace setup...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans antialiased relative overflow-hidden">
      {/* Prismatic Light & Executive Dark Background */}
      <div
        className="pointer-events-none fixed inset-0 dark:hidden"
        style={{
          background:
            'radial-gradient(circle at 12% 18%, #D6EDFF 0%, transparent 45%), radial-gradient(circle at 82% 14%, #DDFBF4 0%, transparent 48%), radial-gradient(circle at 22% 86%, #FFDAD6 0%, transparent 50%), radial-gradient(circle at 88% 82%, #D4EBFF 0%, transparent 52%), linear-gradient(125deg, #F3F9FF 0%, #E7F9F5 46%, #FFF1ED 78%, #E4F1FF 100%)',
        }}
      />
      <div
        className="pointer-events-none fixed inset-0 hidden dark:block"
        style={{
          background:
            'radial-gradient(circle at 15% 20%, rgba(0, 87, 255, 0.25) 0%, transparent 50%), radial-gradient(circle at 85% 20%, rgba(16, 185, 129, 0.14) 0%, transparent 48%), linear-gradient(145deg, #070D19 0%, #0D172B 55%, #091322 100%)',
        }}
      />

      {/* Top Executive Step Bar */}
      <header className="relative z-10 border-b border-slate-200/70 dark:border-white/10 bg-white/75 dark:bg-[#0D1628]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative w-9 h-9 rounded-xl shadow-md shadow-emerald-500/20 ring-1 ring-emerald-400/35 bg-[#060b0f] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="DialMint Logo"
                className="w-full h-full object-cover rounded-xl"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-[#070E1C]" />
            </div>
            <div className="leading-none">
              <div className="font-brand font-extrabold text-base tracking-tight text-slate-950 dark:text-white">
                Dial<span className="text-emerald-500">Mint</span>
              </div>
              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                CRM Workspace Setup
              </div>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs font-extrabold">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <CheckCircle2 className="w-3.5 h-3.5" /> 1. Account Created
            </span>
            <span className="text-slate-400">→</span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#0057FF] text-white shadow-sm">
              <span>2. Complete Company Profile</span>
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="hidden md:inline font-semibold text-slate-600 dark:text-slate-300">
              Signed in as <strong>{user?.name}</strong>
            </span>
            <button
              type="button"
              onClick={requestLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/5 text-slate-600 dark:text-slate-300 font-bold hover:text-rose-600 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Live Tailored Workspace Preview */}
          <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-8">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-blue-500/30 text-[#0057FF] dark:text-sky-300 shadow-sm">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Step 2 of 2 · Tailoring Your DialMint OS</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.1]">
              Tell us about your business,{' '}
              <span className="text-[#0057FF] dark:text-sky-400">
                {user?.name?.split(' ')[0] || 'Founder'}
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              We use these details to pre-configure your CRM pipeline stages, GST billing profile,
              team seat permissions, and WhatsApp lead workflows — just like top global CRMs.
            </p>

            {/* Live Workspace Card */}
            <div className="rounded-3xl bg-white/90 dark:bg-[#0D1628]/95 backdrop-blur-xl border border-white dark:border-white/10 shadow-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0057FF] to-[#17243A] text-white font-black text-lg flex items-center justify-center overflow-hidden shrink-0">
                    {logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logoUrl}
                        alt="Workspace logo"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (companyName.trim()[0] || user?.name?.[0] || 'D').toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-950 dark:text-white truncate">
                      {companyName.trim() || 'Your Company Name'}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                      Account #{tenant?.accountId || 'LIVE'} · {city}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 shrink-0">
                  12-Day Free Sandbox
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Your Role
                  </div>
                  <div className="font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                    {activeRoleMeta.label}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Team Size
                  </div>
                  <div className="font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                    {teamSize}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 col-span-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Workspace Preset
                  </div>
                  <div className="font-extrabold text-[#0057FF] dark:text-sky-300 mt-0.5">
                    {activeModeMeta.shortBadge} — {activeModeMeta.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeModeMeta.tagline}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {activeModeMeta.highlights.map((h) => (
                      <span
                        key={h}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-[10px] font-bold text-slate-600 dark:text-slate-200"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>
                  Next: Choose Starter (₹999), Growth (₹2,399) or Enterprise in Billing to go live.
                </span>
              </div>
            </div>
          </div>

          {/* Right: Complete Profile Onboarding Card */}
          <div className="lg:col-span-7">
            <div className="rounded-[32px] bg-white/90 dark:bg-[#0D1628]/95 backdrop-blur-2xl border border-white dark:border-white/10 shadow-[0_28px_80px_-20px_rgba(15,23,42,0.18)] p-6 sm:p-9">
              <div className="mb-6">
                <h2 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white">
                  Complete your Workspace Profile
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Takes ~20 seconds. You can refine team permissions or GST details anytime in Settings.
                </p>
              </div>

              {(localError || error) && (
                <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>{localError || error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                {/* 1. Your Role */}
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                    1. Your Role *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ROLE_OPTIONS.map((roleOpt) => {
                      const active = yourRole === roleOpt.id;
                      return (
                        <button
                          key={roleOpt.id}
                          type="button"
                          onClick={() => setYourRole(roleOpt.id)}
                          className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                            active
                              ? 'border-[#0057FF] bg-[#0057FF]/10 text-[#0057FF] dark:text-sky-300 shadow-xs'
                              : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] text-slate-700 dark:text-slate-200 hover:border-[#0057FF]/50'
                          }`}
                        >
                          {roleOpt.isOwner ? (
                            <Crown className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                          ) : (
                            <Briefcase className="w-4 h-4 shrink-0 mt-0.5 opacity-75" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold leading-tight">
                              {roleOpt.label}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {roleOpt.sub}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Company Name & Business Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                      <span>2. Company Name {isCompanyOwner ? '*' : ''}</span>
                      {isCompanyOwner && (
                        <span className="text-[10px] font-bold normal-case text-amber-700 dark:text-amber-300">
                          Required for Owner
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required={isCompanyOwner}
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="e.g. RS Electricals Pvt. Ltd."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0057FF] focus:ring-2 focus:ring-[#0057FF]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                      <span>3. Business Email {isCompanyOwner ? '*' : ''}</span>
                      {isCompanyOwner && (
                        <span className="text-[10px] font-bold normal-case text-amber-700 dark:text-amber-300">
                          Required for Owner
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required={isCompanyOwner}
                        value={businessEmail}
                        onChange={(e) => setBusinessEmail(e.target.value)}
                        placeholder="billing@rselectricals.in"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0057FF] focus:ring-2 focus:ring-[#0057FF]/15"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Phone Number & City */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                      4. Phone / WhatsApp Number *
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-[#0057FF] focus-within:ring-2 focus-within:ring-[#0057FF]/15 overflow-hidden">
                      <span className="px-3 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" /> +91
                      </span>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="98112 34567"
                        className="flex-1 px-3 py-2.5 bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                      Primary City / Hub
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0057FF] focus:ring-2 focus:ring-[#0057FF]/15"
                      >
                        <option value="New Delhi">New Delhi</option>
                        <option value="Noida / Greater Noida">Noida / Greater Noida</option>
                        <option value="Gurugram">Gurugram</option>
                        <option value="Faridabad / Ghaziabad">Faridabad / Ghaziabad</option>
                        <option value="Mumbai / Pune">Mumbai / Pune</option>
                        <option value="Bengaluru / Other">Bengaluru / Other</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 5. Team Size */}
                <div>
                  <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                    <Users className="w-3.5 h-3.5 text-[#0057FF]" />
                    <span>5. Team Size *</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {TEAM_SIZE_OPTIONS.map((size) => {
                      const active = teamSize === size.id;
                      return (
                        <button
                          key={size.id}
                          type="button"
                          onClick={() => setTeamSize(size.id)}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                            active
                              ? 'border-[#0057FF] bg-[#0057FF] text-white shadow-xs'
                              : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] text-slate-700 dark:text-slate-200 hover:border-[#0057FF]/50'
                          }`}
                        >
                          {size.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Business Type */}
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                    6. Business Type * <span className="font-normal normal-case text-slate-400">(Shapes CRM sidebar &amp; modules)</span>
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {BUSINESS_MODE_OPTIONS.map((mode) => {
                      const active = businessMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setBusinessMode(mode.id)}
                          className={`px-3 py-2.5 rounded-2xl border text-left transition-all ${
                            active
                              ? 'border-[#0057FF] bg-[#0057FF]/10 text-[#0057FF] dark:text-sky-300 shadow-xs'
                              : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] text-slate-700 dark:text-slate-200 hover:border-[#0057FF]/50'
                          }`}
                        >
                          <div className="text-xs font-extrabold leading-tight">
                            {mode.shortBadge}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {mode.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Logo Upload */}
                <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                      {logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={logoUrl}
                          alt="Organization Logo Preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImagePlus className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Company Logo <span className="font-normal text-slate-400">(Optional)</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Shown on your CRM header, Quotes &amp; GST Invoices
                      </div>
                      {logoError && (
                        <div className="text-[11px] font-semibold text-rose-600 mt-0.5">
                          {logoError}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#0057FF] text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors inline-flex items-center gap-1.5">
                      <ImagePlus className="w-3.5 h-3.5 text-[#0057FF]" />
                      <span>{logoUrl ? 'Change' : 'Upload Logo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={(e) => void handleLogoPick(e.target.files?.[0])}
                      />
                    </label>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoUrl('');
                          setLogoError(null);
                        }}
                        className="p-1.5 rounded-xl border border-rose-200 dark:border-rose-800/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Remove logo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3.5 rounded-2xl font-extrabold text-sm tracking-wide text-white bg-gradient-to-r from-[#0057FF] to-[#1D4ED8] hover:opacity-95 shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5 disabled:opacity-60"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>CONFIGURING YOUR WORKSPACE...</span>
                    </>
                  ) : (
                    <>
                      <span>COMPLETE PROFILE &amp; ENTER DIALMINT CRM</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
