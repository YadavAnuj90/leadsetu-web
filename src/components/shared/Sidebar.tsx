'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Building2,
  Kanban,
  MessageSquare,
  CheckSquare,
  Workflow,
  BarChart3,
  FileText,
  ScrollText,
  FolderOpen,
  Package,
  ClipboardList,
  Settings,
  LogOut,
  Sparkles,
  Megaphone,
  LifeBuoy,
  UserCircle,
  Hash,
  PhoneCall,
  Webhook,
  X,
  ChevronDown,
  ChevronRight,
  PlugZap,
  GitBranch,
  SlidersHorizontal,
  Mail,
  ShieldCheck,
  Target,
  ShieldBan,
  CalendarClock,
  EyeOff,
  Headphones,
  BellRing,
  PhoneForwarded,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCallUiStore } from '@/store/call-ui.store';
import {
  isFeatureEnabled,
  isWorkspaceAdminRole,
  USER_FEATURE_CATALOG,
} from '@/lib/feature-access';
import {
  getBusinessModeMeta,
  getSidebarModuleLabel,
  isNavModuleHiddenForTenant,
} from '@/lib/business-modes';
import type { UserFeatureKey } from '@/types/contracts';

interface SidebarNavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  badge?: string;
  feature?: UserFeatureKey;
  adminOnly?: boolean;
  userOnly?: boolean;
}

interface SidebarNavGroup {
  id: string;
  label: string;
  icon: typeof LayoutDashboard;
  defaultOpen?: boolean;
  adminOnly?: boolean;
  items: SidebarNavItem[];
}

const SIDEBAR_GROUPS_STORAGE_KEY = 'dialmint-sidebar-open-groups';
const SIDEBAR_COLLAPSED_KEY = 'dialmint-sidebar-collapsed';
const SIDEBAR_WIDTH_KEY = 'dialmint-sidebar-width';
const DEFAULT_SIDEBAR_WIDTH = 256;
const MIN_SIDEBAR_WIDTH = 224;
const MAX_SIDEBAR_WIDTH = 340;
const COLLAPSED_SIDEBAR_WIDTH = 76;

const pinnedTopItem: SidebarNavItem = {
  label: 'Dashboard',
  href: '/dashboard',
  icon: LayoutDashboard,
};

const navGroups: SidebarNavGroup[] = [
  {
    id: 'crm_pipeline',
    label: 'Leads & Pipeline',
    icon: Target,
    defaultOpen: true,
    items: [
      { label: 'Leads & Inquiries', href: '/leads', icon: Users, badge: 'AI', feature: 'leads' },
      { label: 'Instant Lead Forms', href: '/lead-forms', icon: ClipboardList, badge: 'New', feature: 'leads' },
      { label: 'Contacts (B2B)', href: '/contacts', icon: Building2, feature: 'contacts' },
      { label: 'Deals Pipeline', href: '/deals', icon: Kanban, feature: 'deals' },
      { label: 'Tasks & Follow-ups', href: '/tasks', icon: CheckSquare, feature: 'tasks' },
    ],
  },
  {
    id: 'voice_outreach',
    label: 'Voice & Outreach',
    icon: PhoneCall,
    defaultOpen: true,
    items: [
      { label: 'Power Dialer & Phone', href: '/calls', icon: PhoneCall, badge: 'Voice' },
      { label: 'WhatsApp Live Inbox', href: '/inbox', icon: MessageSquare, badge: 'Live', feature: 'whatsappCloud' },
      { label: 'Broadcast Campaigns', href: '/campaigns', icon: Megaphone, feature: 'whatsappBroadcasts' },
      { label: 'Business Caller ID (DID)', href: '/coming-soon/did-numbers', icon: PhoneForwarded, badge: 'Soon', adminOnly: true },
      { label: 'Call & Pitch Scripts', href: '/coming-soon/voice-scripts', icon: PhoneCall, badge: 'Soon' },
      { label: 'Email & Templates', href: '/settings/email', icon: Mail, adminOnly: true },
      { label: 'SMS & DLT Headers', href: '/coming-soon/sms-dlt', icon: MessageSquareText, badge: 'Soon', adminOnly: true },
    ],
  },
  {
    id: 'calling_guardrails',
    label: 'Guardrails & Compliance',
    icon: ShieldBan,
    defaultOpen: false,
    items: [
      { label: 'Blacklist / DND Numbers', href: '/guardrails/blacklist', icon: ShieldBan },
      { label: 'Calling Hours & Holidays', href: '/guardrails/schedule', icon: CalendarClock, adminOnly: true },
      { label: 'Call Restrictions & Masking', href: '/coming-soon/call-restrictions', icon: EyeOff, badge: 'Soon', adminOnly: true },
    ],
  },
  {
    id: 'ai_automation',
    label: 'AI & Performance',
    icon: BarChart3,
    defaultOpen: false,
    items: [
      { label: 'Sales & Call Analytics', href: '/analytics', icon: BarChart3, feature: 'analytics' },
      { label: 'Live Call Monitoring', href: '/coming-soon/live-call-monitor', icon: Headphones, badge: 'Soon' },
      { label: 'Supervisor Alert Rules', href: '/coming-soon/alert-rules', icon: BellRing, badge: 'Soon', adminOnly: true },
      { label: 'Workflow Automation', href: '/workflows', icon: Workflow, feature: 'aiWorkflows' },
      { label: 'SLA Support Desk', href: '/tickets', icon: LifeBuoy, feature: 'slaTickets' },
    ],
  },
  {
    id: 'billing_docs',
    label: 'Quotes, GST & Docs',
    icon: FileText,
    defaultOpen: false,
    items: [
      { label: 'Products & HSN', href: '/products', icon: Package, feature: 'products' },
      { label: 'Quotations', href: '/quotations', icon: ScrollText, badge: 'PDF', feature: 'gstBilling' },
      { label: 'GST Invoices', href: '/invoices', icon: FileText, feature: 'gstBilling' },
      { label: 'Document Center', href: '/documents', icon: FolderOpen, feature: 'documentVault' },
    ],
  },
  {
    id: 'integrations_rules',
    label: 'Integrations & Rules',
    icon: PlugZap,
    defaultOpen: false,
    adminOnly: true,
    items: [
      { label: '3rd-Party Integrations', href: '/settings/integrations', icon: PlugZap, adminOnly: true },
      { label: 'Webhooks & API Hub', href: '/webhooks', icon: Webhook, badge: 'HTTPS', adminOnly: true },
      { label: 'Lead Routing Rules', href: '/settings/routing', icon: GitBranch, adminOnly: true },
      { label: 'Pipeline Stages', href: '/settings/pipelines', icon: SlidersHorizontal, adminOnly: true },
    ],
  },
];

const utilityBottomItems: SidebarNavItem[] = [
  { label: 'Team & Permissions', href: '/settings/team', icon: Users, adminOnly: true },
  { label: 'Security & Settings', href: '/settings', icon: ShieldCheck, adminOnly: true },
  { label: 'Audit & Activity Logs', href: '/settings/audit', icon: Settings, adminOnly: true },
  { label: 'My Profile', href: '/profile', icon: UserCircle, userOnly: true },
];

export default function Sidebar({
  mobileOpen = false,
  onCloseMobile,
}: {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}) {
  const pathname = usePathname();
  const { user, tenant, requestLogout } = useAuth();
  const pendingMissed = useCallUiStore(
    (s) => s.historyStats.pendingCallbacks || 0,
  );
  const isAdmin = isWorkspaceAdminRole(user);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {};
    for (const g of navGroups) defaults[g.id] = Boolean(g.defaultOpen);
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(SIDEBAR_GROUPS_STORAGE_KEY);
        if (saved) return { ...defaults, ...(JSON.parse(saved) as Record<string, boolean>) };
      } catch {
        // ignore storage errors
      }
    }
    return defaults;
  });

  const [collapsed, setCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const dragStartRef = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    try {
      const savedCollapsed = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (savedCollapsed === 'true') setCollapsed(true);
      const savedWidth = Number(window.localStorage.getItem(SIDEBAR_WIDTH_KEY));
      if (Number.isFinite(savedWidth) && savedWidth >= MIN_SIDEBAR_WIDTH && savedWidth <= MAX_SIDEBAR_WIDTH) {
        setSidebarWidth(savedWidth);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistCollapsed = useCallback((next: boolean) => {
    setCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistWidth = useCallback((nextWidth: number) => {
    const clamped = Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(nextWidth)));
    setSidebarWidth(clamped);
    try {
      window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!isResizing) return;
    const onMouseMove = (e: MouseEvent) => {
      const drag = dragStartRef.current;
      if (!drag) return;
      const rawWidth = drag.startWidth + (e.clientX - drag.startX);
      if (rawWidth < 140) {
        persistCollapsed(true);
      } else {
        if (collapsed) persistCollapsed(false);
        persistWidth(rawWidth);
      }
    };
    const onMouseUp = () => {
      setIsResizing(false);
      dragStartRef.current = null;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [collapsed, isResizing, persistCollapsed, persistWidth]);

  const isHrefActive = (href: string) => {
    if (href === '/settings') return pathname === '/settings';
    return pathname === href || Boolean(pathname?.startsWith(`${href}/`));
  };

  useEffect(() => {
    onCloseMobile?.();
    const activeGroup = navGroups.find((g) => g.items.some((item) => isHrefActive(item.href)));
    if (activeGroup) {
      setOpenGroups((prev) => {
        if (prev[activeGroup.id]) return prev;
        const next = { ...prev, [activeGroup.id]: true };
        try {
          window.localStorage.setItem(SIDEBAR_GROUPS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    }
    // Close mobile drawer and ensure active group is expanded whenever route changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try {
        window.localStorage.setItem(SIDEBAR_GROUPS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const canShowNavItem = (item: SidebarNavItem) => {
    if (item.adminOnly && !isAdmin) return false;
    if (item.userOnly && isAdmin) return false;
    if (isNavModuleHiddenForTenant(tenant, item.feature)) return false;
    if (!item.feature) return true;
    if (isFeatureEnabled(tenant, item.feature, user)) return true;
    // During 12-Day Sandbox (or plan-tier restrictions), keep Pro modules visible with a PRO tag so users can inspect & upgrade cleanly
    const detail =
      item.feature && tenant?.effectiveFeatureDetails
        ? (tenant.effectiveFeatureDetails as Record<string, { source?: string } | undefined>)[
            item.feature
          ]
        : undefined;
    return isAdmin && detail?.source === 'plan';
  };

  const visibleGroups = useMemo(
    () =>
      navGroups
        .filter((g) => !(g.adminOnly && !isAdmin))
        .map((g) => ({ ...g, items: g.items.filter(canShowNavItem) }))
        .filter((g) => g.items.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin, tenant, user],
  );

  const visibleBottomItems = useMemo(
    () => utilityBottomItems.filter(canShowNavItem),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin, tenant, user],
  );

  const modeMeta = getBusinessModeMeta(tenant?.businessMode);
  const aiOn = isFeatureEnabled(tenant, 'aiScoring', user);
  const waOn = isFeatureEnabled(tenant, 'whatsappCloud', user);
  const assignedCount = USER_FEATURE_CATALOG.filter((f) =>
    isFeatureEnabled(tenant, f.key, user),
  ).length;
  const roleDisplay =
    user?.role === 'manager'
      ? 'Sales Manager'
      : user?.role === 'agent'
        ? 'Sales User'
        : user?.role === 'support'
          ? 'Support Engineer'
          : user?.role === 'owner'
            ? 'Owner'
            : 'Workspace Admin';

  const homeHref = user?.role === 'support' ? '/tickets' : '/dashboard';

  const renderNavLink = (
    item: SidebarNavItem,
    isDrawer: boolean,
    nested = false,
    isCompact = false,
  ) => {
    const Icon = item.icon;
    const active = isHrefActive(item.href);
    const labelText = getSidebarModuleLabel(tenant?.businessMode, item.href, item.label);
    const isCallsAlert = item.href === '/calls' && pendingMissed > 0;
    const isPlanLockedNav =
      Boolean(item.feature) && !isFeatureEnabled(tenant, item.feature!, user);
    const badgeText = isPlanLockedNav
      ? 'PRO'
      : item.href === '/leads' && !aiOn
        ? undefined
        : isCallsAlert
          ? `${pendingMissed} Missed`
          : item.badge;

    return (
      <Link
        key={item.href}
        href={item.href}
        title={isCompact ? labelText : undefined}
        onClick={() => isDrawer && onCloseMobile?.()}
        className={`relative flex items-center rounded-xl font-semibold transition-all ${
          isCompact
            ? 'justify-center px-2 py-2.5'
            : nested
              ? 'justify-between px-3 py-2 text-[12px]'
              : 'justify-between px-3.5 py-2.5 text-xs'
        } ${
          active
            ? 'bg-brand-blue text-white shadow-md'
            : 'text-slate-300/85 hover:text-white hover:bg-white/[0.06]'
        }`}
      >
        <span className={`flex items-center ${isCompact ? 'justify-center' : 'gap-2.5 min-w-0'}`}>
          <Icon className={`${nested && !isCompact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0`} />
          {!isCompact && <span className="truncate">{labelText}</span>}
        </span>
        {isCompact && isCallsAlert && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#0D1628]" />
        )}
        {!isCompact && badgeText && (
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
              isCallsAlert
                ? 'bg-rose-500 text-white'
                : active
                  ? 'bg-white/20 text-white'
                  : badgeText === 'Soon'
                    ? 'bg-amber-400/15 text-amber-300 border border-amber-400/25'
                    : 'bg-brand-blue/20 text-brand-sky'
            }`}
          >
            {badgeText}
          </span>
        )}
      </Link>
    );
  };

  const sidebarContent = (isDrawer: boolean) => {
    const isCompact = !isDrawer && collapsed;
    return (
      <aside
        style={!isDrawer ? { width: isCompact ? COLLAPSED_SIDEBAR_WIDTH : sidebarWidth } : undefined}
        className={`sidebar-theme-surface relative h-full flex-shrink-0 flex flex-col text-white border-r border-white/10 overflow-hidden ${
          isResizing
            ? 'transition-none select-none'
            : 'transition-[width,background-color] duration-200 ease-out'
        } ${isDrawer ? 'w-72 max-w-[85vw] shadow-2xl' : 'hidden md:flex'}`}
      >
        {/* Brand Header + Collapse/Expand Toggle */}
        <div
          className={`flex-shrink-0 flex ${
            isCompact
              ? 'flex-col items-center gap-2.5 px-2.5 pt-4 pb-3'
              : 'items-center justify-between gap-2 px-4 pt-5 pb-3.5'
          }`}
        >
          <Link
            href={homeHref}
            title={isCompact ? tenant?.companyName?.trim() || 'DialMint' : undefined}
            onClick={() => isDrawer && onCloseMobile?.()}
            className={`flex items-center ${isCompact ? 'justify-center' : 'gap-2.5 min-w-0 flex-1'}`}
          >
            <div className="w-9 h-9 rounded-xl overflow-hidden shadow-md ring-1 ring-emerald-400/30 flex-shrink-0 bg-[#060b0f]">
              <img
                src={tenant?.logoUrl || '/logo.png'}
                alt={tenant?.companyName?.trim() || 'DialMint Logo'}
                className="w-full h-full object-cover"
              />
            </div>
            {!isCompact && (
              <div className="truncate min-w-0">
                <div className="font-brand font-bold text-lg leading-tight tracking-[-0.03em] text-white">
                  Dial
                  <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                    Mint
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {tenant?.companyName?.trim() || 'AI CRM Workspace'}
                </div>
                <div className="text-[10px] font-bold text-brand-sky/90 uppercase tracking-wider truncate mt-0.5">
                  {modeMeta.shortBadge}
                </div>
              </div>
            )}
          </Link>

          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => persistCollapsed(!collapsed)}
              title={isCompact ? 'Expand Sidebar' : 'Collapse Sidebar'}
              aria-label={isCompact ? 'Expand Sidebar' : 'Collapse Sidebar'}
              className="p-1.5 rounded-xl bg-white/[0.05] border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              {isCompact ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Independent Scrollable Dropdown Navigation */}
        <nav
          className={`flex-1 overflow-y-auto overscroll-contain pb-4 space-y-1.5 ${
            isCompact ? 'px-2.5' : 'px-3.5'
          }`}
        >
          {renderNavLink(pinnedTopItem, isDrawer, false, isCompact)}

          <div className="pt-1 space-y-1.5">
            {visibleGroups.map((group) => {
              const GroupIcon = group.icon;
              const isOpen = !isCompact && Boolean(openGroups[group.id]);
              const hasActiveChild = group.items.some((item) => isHrefActive(item.href));
              const showGroupMissedAlert =
                group.id === 'voice_outreach' && (!isOpen || isCompact) && pendingMissed > 0;

              return (
                <div key={group.id} className="space-y-1">
                  <button
                    type="button"
                    title={isCompact ? `${group.label} (Click to open)` : undefined}
                    onClick={() => {
                      if (isCompact) {
                        persistCollapsed(false);
                        setOpenGroups((prev) => {
                          const next = { ...prev, [group.id]: true };
                          try {
                            window.localStorage.setItem(
                              SIDEBAR_GROUPS_STORAGE_KEY,
                              JSON.stringify(next),
                            );
                          } catch {
                            // ignore storage errors
                          }
                          return next;
                        });
                        return;
                      }
                      toggleGroup(group.id);
                    }}
                    aria-expanded={isOpen}
                    className={`relative w-full flex items-center rounded-xl text-xs font-bold transition-all ${
                      isCompact ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2'
                    } ${
                      hasActiveChild && !isOpen
                        ? 'bg-brand-blue/25 text-white border border-brand-blue/40'
                        : hasActiveChild
                          ? 'text-white bg-white/[0.06]'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <span
                      className={`flex items-center ${
                        isCompact ? 'justify-center' : 'gap-2.5 min-w-0'
                      }`}
                    >
                      <GroupIcon className="w-4 h-4 shrink-0 text-brand-sky/90" />
                      {!isCompact && <span className="truncate">{group.label}</span>}
                    </span>
                    {isCompact ? (
                      showGroupMissedAlert && (
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#0D1628]" />
                      )
                    ) : (
                      <span className="flex items-center gap-1.5 shrink-0">
                        {showGroupMissedAlert && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500 text-white">
                            {pendingMissed}
                          </span>
                        )}
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </span>
                    )}
                  </button>

                  {isOpen && !isCompact && (
                    <div className="ml-3.5 pl-2.5 border-l border-white/10 space-y-0.5">
                      {group.items.map((item) => renderNavLink(item, isDrawer, true, false))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {visibleBottomItems.length > 0 && (
            <div className="pt-2.5 mt-2 border-t border-white/10 space-y-0.5">
              {visibleBottomItems.map((item) => renderNavLink(item, isDrawer, false, isCompact))}
            </div>
          )}
        </nav>

        {/* Bottom User Card */}
        <div className={`border-t border-white/10 flex-shrink-0 ${isCompact ? 'p-2.5 space-y-2' : 'p-4 space-y-3'}`}>
          {isCompact ? (
            <>
              {isAdmin && (
                <Link
                  href="/settings/billing"
                  title={
                    tenant?.hasPaidPlan === false && !tenant?.planExpired
                      ? `12-Day Sandbox · ${Math.max(1, tenant?.daysUntilExpiry ?? 12)}d Left`
                      : `${tenant?.plan || 'Growth'} Plan`
                  }
                  className="flex items-center justify-center p-2.5 rounded-xl bg-brand-blue/15 border border-brand-blue/30 text-brand-sky hover:border-brand-sky/50 transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                </Link>
              )}
              <div className="flex flex-col items-center gap-2">
                <Link
                  href={isAdmin ? '/settings' : '/profile'}
                  title={user?.name || 'DialMint User'}
                  className="relative"
                >
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0057FF] via-[#2563EB] to-[#38BDF8] flex items-center justify-center text-xs font-black text-white shadow-md ring-1 ring-white/25">
                    {user?.name?.[0]?.toUpperCase() || 'U'}
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0D1628]" />
                </Link>
                <button
                  type="button"
                  onClick={requestLogout}
                  title="Sign Out"
                  aria-label="Sign Out"
                  className="p-2 rounded-xl bg-white/[0.07] border border-white/10 text-slate-300 hover:text-rose-300 hover:bg-rose-500/20 hover:border-rose-400/40 transition-all"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              {isAdmin ? (
                <Link
                  href="/settings/billing"
                  onClick={() => isDrawer && onCloseMobile?.()}
                  className="block p-3 rounded-xl bg-brand-blue/15 border border-brand-blue/30 hover:border-brand-sky/50 transition-colors"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-brand-sky">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="capitalize truncate">
                      {tenant?.hasPaidPlan === false && !tenant?.planExpired
                        ? `12-Day Sandbox · ${Math.max(1, tenant?.daysUntilExpiry ?? 12)}d Left`
                        : tenant?.planExpired
                          ? 'Trial Ended · Activate Plan'
                          : `${tenant?.plan || 'Growth'} Plan · ${tenant?.status === 'active' ? 'Active' : 'Trial'}`}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5 truncate">
                    {tenant?.hasPaidPlan === false && !tenant?.planExpired
                      ? `${Math.max(0, (tenant?.quotas?.maxMonthlyAiCalls ?? 25) - (tenant?.quotas?.aiCallsUsed ?? 0))} Free AI Coins · Core CRM Ready`
                      : tenant?.planExpired
                        ? 'Choose Starter / Growth via Razorpay'
                        : aiOn && waOn
                          ? 'SetuAI & WhatsApp Active'
                          : aiOn
                            ? 'SetuAI Active · WhatsApp Off'
                            : waOn
                              ? 'WhatsApp Active · AI Paused'
                              : 'Modules Managed by Plan'}
                  </div>
                </Link>
              ) : (
                <Link
                  href="/profile"
                  onClick={() => isDrawer && onCloseMobile?.()}
                  className="block p-3 rounded-xl bg-brand-blue/15 border border-brand-blue/30 hover:border-brand-sky/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-brand-sky">
                    <span className="truncate">{roleDisplay}</span>
                    <span className="font-mono text-[10px] text-emerald-300 shrink-0">
                      {assignedCount} {assignedCount === 1 ? 'Module' : 'Modules'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5 flex items-center gap-1 font-mono">
                    <Hash className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">UID #{user?.userCode || '—'}</span>
                  </div>
                </Link>
              )}

              <div className="flex items-center justify-between gap-2 p-2 rounded-2xl bg-white/[0.06] border border-white/10 shadow-inner">
                <Link
                  href={isAdmin ? '/settings' : '/profile'}
                  onClick={() => isDrawer && onCloseMobile?.()}
                  className="flex items-center gap-2.5 min-w-0 flex-1 group"
                >
                  <div className="relative flex-shrink-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0057FF] via-[#2563EB] to-[#38BDF8] flex items-center justify-center text-xs font-black text-white shadow-md ring-1 ring-white/25 group-hover:scale-105 transition-transform">
                      {user?.name?.[0]?.toUpperCase() || 'U'}
                    </div>
                    <span
                      className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0D1628]"
                      title="Online"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-white capitalize truncate">
                        {user?.name || 'DialMint User'}
                      </span>
                      <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/25 shrink-0">
                        {user?.role === 'owner'
                          ? 'Owner'
                          : user?.role === 'admin'
                            ? 'Admin'
                            : user?.role === 'manager'
                              ? 'Mgr'
                              : user?.role === 'support'
                                ? 'Support'
                                : 'Rep'}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-300/80 truncate mt-0.5">
                      {user?.email || ''}
                    </div>
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    if (isDrawer) onCloseMobile?.();
                    requestLogout();
                  }}
                  title="Sign Out"
                  aria-label="Sign Out"
                  className="p-2 rounded-xl bg-white/[0.07] border border-white/10 text-slate-300 hover:text-rose-300 hover:bg-rose-500/20 hover:border-rose-400/40 transition-all shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Desktop Drag-to-Stretch Resize Handle */}
        {!isDrawer && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar width"
            title="Drag to stretch or shrink sidebar · Double-click to reset"
            onDoubleClick={() => {
              persistCollapsed(false);
              persistWidth(DEFAULT_SIDEBAR_WIDTH);
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              dragStartRef.current = {
                startX: e.clientX,
                startWidth: isCompact ? COLLAPSED_SIDEBAR_WIDTH : sidebarWidth,
              };
              setIsResizing(true);
            }}
            className="hidden md:block absolute top-0 right-0 w-1.5 h-full cursor-col-resize group z-20"
          >
            <div
              className={`w-0.5 h-full ml-auto transition-colors ${
                isResizing ? 'bg-brand-sky' : 'bg-transparent group-hover:bg-brand-sky/60'
              }`}
            />
          </div>
        )}
      </aside>
    );
  };

  return (
    <>
      {sidebarContent(false)}

      {/* Mobile & Small Tablet Slide-Out Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent(true)}</div>
        </div>
      )}
    </>
  );
}
