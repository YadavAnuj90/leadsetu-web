'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import Sidebar from '@/components/shared/Sidebar';
import Header from '@/components/shared/Header';
import CrmCallingOverlay from '@/components/calling/CrmCallingOverlay';
import WhatsAppQuickSendModal from '@/components/inbox/WhatsAppQuickSendModal';
import SubscriptionDunningBanner from '@/components/settings/SubscriptionDunningBanner';
import { useAuth } from '@/hooks/useAuth';
import { getRouteFeatureRestriction, isWorkspaceAdminRole } from '@/lib/feature-access';
import { Loader2, ShieldAlert, Lock, ArrowLeft, UserCircle, CreditCard, ShieldCheck } from 'lucide-react';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { isAuthenticated, isHydrated, refreshProfile, user, tenant } = useAuth();

  useEffect(() => {
    if (isHydrated && !isAuthenticated) {
      router.replace('/login');
    } else if (isHydrated && isAuthenticated) {
      if (user?.role !== 'super_admin' && tenant?.onboardingCompleted === false) {
        router.replace('/onboarding');
        return;
      }
      refreshProfile();
    }
  }, [
    isHydrated,
    isAuthenticated,
    pathname,
    router,
    refreshProfile,
    user?.role,
    tenant?.onboardingCompleted,
  ]);

  useEffect(() => {
    if (!isHydrated || !isAuthenticated) return;
    const onFocus = () => {
      refreshProfile();
    };
    const onPlanExpired = () => {
      refreshProfile();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('leadsetu:plan-expired', onPlanExpired);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('leadsetu:plan-expired', onPlanExpired);
    };
  }, [isHydrated, isAuthenticated, refreshProfile]);

  const isAdmin = isWorkspaceAdminRole(user);
  const isBillingRoute = pathname?.startsWith('/settings/billing');
  const isPlanLocked =
    Boolean(tenant?.planExpired) &&
    user?.role !== 'super_admin' &&
    !(isAdmin && isBillingRoute);
  const restriction = getRouteFeatureRestriction(pathname, tenant, user);

  if (!isHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFF] dark:bg-[#070D19]">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-brand-navy dark:text-slate-100">
          <Loader2 className="w-5 h-5 animate-spin text-brand-blue" />
          <span>Loading your DialMint workspace...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="dashboard-shell dashboard-shell-surface h-[100dvh] md:h-screen overflow-hidden flex dark:text-slate-100 transition-colors">
      <Sidebar
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <Header onOpenMobileMenu={() => setMobileNavOpen(true)} />
        <SubscriptionDunningBanner
          enabled={
            user?.role !== 'super_admin' && tenant?.hasPaidPlan !== false
          }
          isAdmin={isAdmin}
        />
        {user?.role !== 'super_admin' &&
          tenant?.hasPaidPlan === false &&
          !tenant?.planExpired && (
            <div className="px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 border-b bg-gradient-to-r from-emerald-500/15 via-sky-500/15 to-indigo-500/15 text-brand-navy dark:text-sky-100 border-emerald-500/30">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  12-Day Free Sandbox ({Math.max(1, tenant?.daysUntilExpiry ?? 12)} days left) ·{' '}
                  {Math.max(
                    0,
                    (tenant?.quotas?.maxMonthlyAiCalls ?? 25) -
                      (tenant?.quotas?.aiCallsUsed ?? 0),
                  )}{' '}
                  Free AI Coins · Core CRM &amp; SIM Dialer Unlocked (Pro Broadcasts, Workflows &amp; Webhooks require a plan)
                </span>
              </div>
              {isAdmin && (
                <Link
                  href="/settings/billing"
                  className="px-3 py-1 rounded-lg bg-[#0057FF] hover:bg-blue-700 text-white text-[11px] font-extrabold shadow-xs whitespace-nowrap"
                >
                  Choose Starter / Growth Plan →
                </Link>
              )}
            </div>
          )}
        {(tenant?.quotas?.aiWarning ||
          tenant?.quotas?.waWarning ||
          tenant?.quotas?.aiExceeded ||
          tenant?.quotas?.waExceeded) && (
          <div
            className={`px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 border-b ${
              tenant.quotas.aiExceeded || tenant.quotas.waExceeded
                ? 'bg-rose-600/95 text-white border-rose-500'
                : 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/30'
            }`}
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {tenant.quotas.aiExceeded || tenant.quotas.waExceeded
                  ? 'Monthly Quota Limit Reached (100%):'
                  : 'High Quota Usage Alert (80%+):'}{' '}
                SetuAI {tenant.quotas.aiCallsUsed}/{tenant.quotas.maxMonthlyAiCalls} ({tenant.quotas.aiPct}%) · WhatsApp {tenant.quotas.whatsappUsed}/{tenant.quotas.maxMonthlyWhatsapp} ({tenant.quotas.waPct}%)
              </span>
            </div>
            {isAdmin && (
              <Link
                href="/settings"
                className="px-2.5 py-1 rounded-lg bg-white/90 text-slate-900 hover:bg-white text-[11px] font-extrabold"
              >
                Upgrade / Add-On Pack →
              </Link>
            )}
          </div>
        )}
        <main className="flex-1 p-2.5 sm:p-4 lg:p-6 overflow-y-auto overscroll-contain">
          {tenant?.maintenanceMode && user?.role !== 'super_admin' ? (
            <div className="max-w-xl mx-auto mt-12 rounded-3xl border border-rose-500/30 bg-white dark:bg-[#0D1628] p-8 text-center shadow-xl space-y-4">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-black text-brand-navy dark:text-white">
                Platform Maintenance Mode Active
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                DialMint Cloud has temporarily paused workspace access for scheduled maintenance. All CRM records remain safely preserved.
              </p>
            </div>
          ) : isPlanLocked ? (
            <div className="max-w-xl mx-auto mt-12 rounded-3xl border border-rose-500/35 bg-white dark:bg-[#0D1628] p-8 text-center shadow-2xl space-y-5">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
                <Lock className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-300">
                  {tenant?.hasPaidPlan === false
                    ? 'Subscription Activation Required'
                    : 'Subscription Plan Expired'}
                </span>
                <h2 className="text-xl font-black text-brand-navy dark:text-white">
                  {tenant?.hasPaidPlan === false
                    ? 'Activate a Plan to Unlock Your CRM'
                    : 'All Manual & AI Features Are Paused'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tenant?.hasPaidPlan === false ? (
                    <>
                      Your workspace profile is ready! DialMint does not assign a free Growth plan automatically — please choose Starter (₹999/mo), Growth (₹2,399/mo), or Enterprise (₹5,499/mo) and complete payment to unlock CRM modules.
                    </>
                  ) : (
                    <>
                      Your workspace subscription ended
                      {tenant?.trialEndsAt
                        ? ` on ${new Date(tenant.trialEndsAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}`
                        : ''}
                      . Your account remains open and all CRM data is safe, but Admin, Manager, and Team members cannot use any manual or AI module until the plan is renewed.
                    </>
                  )}
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-700/50 px-3.5 py-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Zero Data Loss — All Leads, Deals, Invoices &amp; Call History Safe
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {isAdmin ? (
                  <Link
                    href="/settings/billing"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0057FF] px-5 py-2.5 text-xs font-extrabold text-white shadow-md hover:bg-blue-700 transition"
                  >
                    <CreditCard className="w-4 h-4" />
                    {tenant?.hasPaidPlan === false
                      ? 'Choose Plan & Pay via Razorpay'
                      : 'Open Platform Billing & Renew Plan'}
                  </Link>
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Please ask your Workspace Owner / Admin to renew in Platform Billing.
                  </div>
                )}
              </div>
            </div>
          ) : restriction ? (
            <div className="max-w-xl mx-auto mt-12 rounded-3xl border border-amber-500/30 bg-white dark:bg-[#0D1628] p-8 text-center shadow-xl space-y-5">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
                <Lock className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-300">
                  {restriction.source === 'admin_only'
                    ? 'Admin Access Only'
                    : restriction.source === 'user_restricted'
                      ? 'Not Assigned to Your Profile'
                      : restriction.source === 'kill_switch'
                        ? 'Module Temporarily Unavailable'
                        : restriction.source === 'plan'
                          ? tenant?.hasPaidPlan === false
                            ? 'Pro Feature · Included in Starter / Growth'
                            : 'Plan Entitlement Lock'
                          : 'Module Disabled'}
                </span>
                <h2 className="text-xl font-black text-brand-navy dark:text-white">
                  {restriction.source === 'admin_only'
                    ? 'Reserved for Workspace Admin'
                    : restriction.source === 'plan' && tenant?.hasPaidPlan === false
                      ? `Upgrade to Unlock ${restriction.label}`
                      : `${restriction.label} Is Disabled`}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {restriction.source === 'plan' && tenant?.hasPaidPlan === false
                    ? `You are exploring the 12-Day Free Sandbox (Core CRM, Leads, Kanban, Forms & 25 Free AI Coins). Activate Starter (₹999/mo), Growth (₹2,399/mo), or Enterprise (₹5,499/mo) to unlock ${restriction.label}.`
                    : restriction.reasonText}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {restriction.source === 'plan' && isAdmin && (
                  <Link
                    href="/settings/billing"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-extrabold text-white shadow-md transition"
                  >
                    <CreditCard className="w-4 h-4" />
                    Choose Plan &amp; Unlock Now
                  </Link>
                )}
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0057FF] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Return to Dashboard
                </Link>
                {!isAdmin && (
                  <Link
                    href="/profile"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-4 py-2.5 text-xs font-bold text-brand-navy dark:text-slate-100 hover:border-brand-blue transition"
                  >
                    <UserCircle className="w-3.5 h-3.5 text-brand-blue" />
                    Open My Profile
                  </Link>
                )}
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      <CrmCallingOverlay />
      <WhatsAppQuickSendModal />
    </div>
  );
}
