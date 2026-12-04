'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { io } from 'socket.io-client';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coffee,
  Filter,
  Flame,
  Gauge,
  Keyboard,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Pause,
  Phone,
  PhoneCall,
  PhoneForwarded,
  PhoneMissed,
  PhoneOff,
  Play,
  RefreshCw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Square,
  Timer,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  claimPowerQueueLeadApi,
  fetchCloudTelephonyConfigApi,
  fetchPowerQueueApi,
  initiateBridgeDialApi,
  releasePowerQueueLockApi,
  submitPowerDialOutcomeApi,
  type CloudTelephonyConfigResponse,
  type PowerDialDisposition,
  type PowerQueueLeadItem,
  type PowerQueueResponse,
} from '@/lib/calls-api';
import {
  executeDialTrigger,
  type DialTransportChannel,
  type DialTransportMode,
} from '@/lib/dial-transport';
import { getErrorMessage } from '@/lib/api-client';
import { websocketConfig } from '@/lib/websocket';
import { useAuthStore } from '@/store/auth.store';
import { useWhatsappWebRtc } from '@/hooks/useWhatsappWebRtc';
import WhatsappCallDrawer from '@/components/inbox/WhatsappCallDrawer';
import { formatCallDuration } from '@/store/call-ui.store';
import PreCallContextCard from '@/components/calling/PreCallContextCard';

interface PowerDialerDeckProps {
  onOutcomeLogged?: () => Promise<void> | void;
}

type ProgressiveSessionState = 'idle' | 'countdown' | 'calling' | 'paused';

const DISPOSITION_BUTTONS: Array<{
  id: PowerDialDisposition;
  hotkey: string;
  label: string;
  hint: string;
  tone: string;
  iconClass: string;
  icon: typeof Phone;
}> = [
  {
    id: 'interested',
    hotkey: '1',
    label: 'Interested',
    hint: 'Qualify + AI 85',
    tone: 'bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-500/30',
    iconClass: 'text-emerald-600 dark:text-emerald-300',
    icon: CheckCircle2,
  },
  {
    id: 'rnr',
    hotkey: '2',
    label: 'RNR (No Answer)',
    hint: '#1 +2h · #2 WA',
    tone: 'bg-amber-50/80 hover:bg-amber-100/80 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-500/30',
    iconClass: 'text-amber-600 dark:text-amber-300',
    icon: PhoneMissed,
  },
  {
    id: 'busy',
    hotkey: '3',
    label: 'Busy',
    hint: 'Auto-Retry',
    tone: 'bg-orange-50/80 hover:bg-orange-100/80 dark:bg-orange-500/10 dark:hover:bg-orange-500/20 text-orange-800 dark:text-orange-200 border-orange-200 dark:border-orange-500/30',
    iconClass: 'text-orange-600 dark:text-orange-300',
    icon: PhoneOff,
  },
  {
    id: 'callback',
    hotkey: '4',
    label: 'Callback',
    hint: 'Schedule Time',
    tone: 'bg-blue-50/80 hover:bg-blue-100/80 dark:bg-brand-blue/15 dark:hover:bg-brand-blue/25 text-brand-blue dark:text-sky-200 border-blue-200 dark:border-sky-500/30',
    iconClass: 'text-brand-blue dark:text-sky-300',
    icon: CalendarClock,
  },
  {
    id: 'not_interested',
    hotkey: '5',
    label: 'Not Interested',
    hint: 'Close Lost',
    tone: 'bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/[0.05] dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/15',
    iconClass: 'text-slate-500 dark:text-slate-400',
    icon: XCircle,
  },
  {
    id: 'dnd',
    hotkey: '6',
    label: 'DND',
    hint: 'Block Calls & WA',
    tone: 'bg-rose-50/80 hover:bg-rose-100/80 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-500/30',
    iconClass: 'text-rose-600 dark:text-rose-300',
    icon: Ban,
  },
];

export default function PowerDialerDeck({ onOutcomeLogged }: PowerDialerDeckProps) {
  const [queue, setQueue] = useState<PowerQueueLeadItem[]>([]);
  const [stats, setStats] = useState<PowerQueueResponse['stats']>({
    queueTotal: 0,
    dueNowCount: 0,
    freshCount: 0,
    rnrRetryPendingCount: 0,
    dndCount: 0,
    completedTodayCount: 0,
    connectedTodayCount: 0,
    todayTalkSeconds: 0,
    todayConnectRatePct: 0,
    lockedByOthersCount: 0,
    blacklistCount: 0,
  });
  const [guardrailStatus, setGuardrailStatus] =
    useState<PowerQueueResponse['guardrailStatus']>(undefined);

  // Queue Filters
  const [onlyDue, setOnlyDue] = useState(true);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [bucketFilter, setBucketFilter] = useState<'all' | 'due_retry' | 'fresh'>('all');
  const [cityFilter, setCityFilter] = useState('');
  const [minAiScore, setMinAiScore] = useState(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<PowerDialDisposition | null>(null);
  const [autoAdvance, setAutoAdvance] = useState(true);

  // Progressive Session Controls
  const [sessionState, setSessionState] = useState<ProgressiveSessionState>('idle');
  const [wrapUpSeconds, setWrapUpSeconds] = useState<number>(3);
  const [countdownRemaining, setCountdownRemaining] = useState<number>(0);
  const [transportMode, setTransportMode] = useState<DialTransportMode>('auto');
  const [lastDialChannel, setLastDialChannel] = useState<DialTransportChannel>('sim_mobile');
  const [hotkeysEnabled, setHotkeysEnabled] = useState(true);
  const [claimingLeadId, setClaimingLeadId] = useState<string | null>(null);
  const [lockedLeadId, setLockedLeadId] = useState<string | null>(null);

  // DialMint Built-In Cloud Voice State
  const accessToken = useAuthStore((s) => s.accessToken);
  const tenant = useAuthStore((s) => s.tenant);
  const isUnpaidSandbox =
    tenant?.hasPaidPlan === false && tenant?.status === 'trial';
  const [bridgeConfig, setBridgeConfig] = useState<CloudTelephonyConfigResponse | null>(null);
  const [activeBridgeCall, setActiveBridgeCall] = useState<{
    callId: string;
    provider: string;
    providerCallSid: string;
    status: string;
  } | null>(null);
  const activeBridgeCallIdRef = useRef<string | null>(null);
  activeBridgeCallIdRef.current = activeBridgeCall?.callId || null;

  // Live Session Telemetry HUD
  const [sessionStartedAtMs, setSessionStartedAtMs] = useState<number | null>(null);
  const [sessionElapsedSec, setSessionElapsedSec] = useState(0);
  const [sessionDials, setSessionDials] = useState(0);
  const [sessionConnected, setSessionConnected] = useState(0);
  const [sessionTalkSec, setSessionTalkSec] = useState(0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [dialingActive, setDialingActive] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [notes, setNotes] = useState('');
  const [callbackPickerOpen, setCallbackPickerOpen] = useState(false);
  const [callbackAt, setCallbackAt] = useState('');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeLead = queue[activeIndex] || null;
  const sessionStateRef = useRef<ProgressiveSessionState>(sessionState);
  sessionStateRef.current = sessionState;

  // Embedded WhatsApp Cloud WebRTC Calling Engine
  const waCall = useWhatsappWebRtc({
    activeLeadId: activeLead?.id,
    isWhatsappChannel: true,
  });

  const isWaCallLive = Boolean(
    waCall.activeCall && waCall.activeCall.phase !== 'ended',
  );

  // Check DialMint Built-In Cloud Voice availability & subscribe to real-time call status events
  useEffect(() => {
    fetchCloudTelephonyConfigApi()
      .then((cfg) => {
        setBridgeConfig(cfg);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    const sock = io(`${websocketConfig.url}/calls`, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    sock.on(
      'calls:telephony-status',
      (evt: {
        callId: string;
        provider: string;
        providerCallSid: string;
        status: string;
        durationSeconds: number;
      }) => {
        if (!evt?.callId || evt.callId !== activeBridgeCallIdRef.current) return;
        setActiveBridgeCall({
          callId: evt.callId,
          provider: evt.provider,
          providerCallSid: evt.providerCallSid,
          status: evt.status,
        });
        if (['completed', 'busy', 'no_answer', 'failed'].includes(evt.status)) {
          setDialingActive(false);
          if (evt.durationSeconds > 0) {
            setElapsedSec(evt.durationSeconds);
          }
        }
      },
    );
    return () => {
      sock.disconnect();
    };
  }, [accessToken]);

  // Release any lead claim locks when navigating away
  useEffect(() => {
    return () => {
      void releasePowerQueueLockApi().catch(() => {});
    };
  }, []);

  const loadQueue = useCallback(async (): Promise<PowerQueueLeadItem[]> => {
    setLoading(true);
    try {
      const res = await fetchPowerQueueApi({
        onlyDue,
        limit: 60,
        source: sourceFilter,
        city: cityFilter,
        minAiScore: minAiScore > 0 ? minAiScore : undefined,
        bucket: bucketFilter,
      });
      const items = res.data || [];
      setQueue(items);
      setStats(res.stats);
      setGuardrailStatus(res.guardrailStatus);
      setActiveIndex(0);
      return items;
    } catch (err) {
      setToast({ type: 'err', text: getErrorMessage(err) });
      return [];
    } finally {
      setLoading(false);
    }
  }, [onlyDue, sourceFilter, cityFilter, minAiScore, bucketFilter]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  // Call talk timer
  useEffect(() => {
    if (!dialingActive) return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [dialingActive]);

  // Progressive session elapsed clock
  useEffect(() => {
    if (!sessionStartedAtMs || sessionState === 'idle') return;
    const timer = setInterval(() => {
      setSessionElapsedSec(Math.floor((Date.now() - sessionStartedAtMs) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionStartedAtMs, sessionState]);

  // Sync WhatsApp WebRTC call timer cleanly if call ends externally
  const prevWaCallRef = useRef<typeof waCall.activeCall>(null);
  useEffect(() => {
    const prev = prevWaCallRef.current;
    const curr = waCall.activeCall;
    if (curr && curr.phase === 'connected') {
      setElapsedSec(curr.elapsedSeconds);
    }
    if (prev && prev.phase !== 'ended' && (!curr || curr.phase === 'ended')) {
      setDialingActive(false);
      if (prev.elapsedSeconds > elapsedSec) {
        setElapsedSec(prev.elapsedSeconds);
      }
    }
    prevWaCallRef.current = curr;
  }, [waCall.activeCall, elapsedSec]);

  // Atomic multi-rep claim lock helper — auto-skips if another rep holds the lock
  const claimAvailableLead = useCallback(
    async (
      items: PowerQueueLeadItem[],
      startIdx: number,
    ): Promise<{ lead: PowerQueueLeadItem; index: number } | null> => {
      for (let i = startIdx; i < items.length; i++) {
        const candidate = items[i];
        setClaimingLeadId(candidate.id);
        try {
          const res = await claimPowerQueueLeadApi(candidate.id, 300);
          if (res.claimed) {
            setLockedLeadId(candidate.id);
            setActiveIndex(i);
            return { lead: candidate, index: i };
          }
          setToast({
            type: 'err',
            text: `${candidate.name} was just claimed by ${res.lockedByName} — advancing to next lead.`,
          });
        } catch {
          // If claim fails temporarily, continue scanning queue
        } finally {
          setClaimingLeadId(null);
        }
      }
      return null;
    },
    [],
  );

  // Trigger dial via cleanly decoupled Multi-Transport Strategy (Path 2 Bridge / WA Voice / SIM tel:)
  const triggerDialForLead = useCallback(
    async (lead: PowerQueueLeadItem) => {
      setElapsedSec(0);
      setActiveBridgeCall(null);
      setDialingActive(true);
      if (sessionStateRef.current !== 'idle') {
        setSessionState('calling');
      }

      const outcome = await executeDialTrigger({
        lead,
        transportMode,
        cloudBridgeConfigured: Boolean(bridgeConfig?.configured),
        cloudBridgeProvider: bridgeConfig?.provider,
        whatsappPermitted: Boolean(
          lead.whatsappCallPermitted || waCall.permission?.isPermitted,
        ),
        initiateCloudBridge: initiateBridgeDialApi,
        startWhatsappVoiceCall: waCall.startOutboundCall,
      });

      setLastDialChannel(outcome.channel);

      if (!outcome.ok) {
        setDialingActive(false);
        if (sessionStateRef.current !== 'idle') {
          setSessionState('paused');
        }
        setToast({
          type: 'err',
          text: outcome.error || 'Could not start call on selected transport.',
        });
        return;
      }

      if (outcome.channel === 'cloud_telephony' && outcome.callId) {
        setActiveBridgeCall({
          callId: outcome.callId,
          provider: 'DialMint Cloud Voice',
          providerCallSid: outcome.providerCallSid || '',
          status: outcome.status || 'ringing',
        });
      }
    },
    [transportMode, bridgeConfig, waCall],
  );

  useEffect(() => {
    if (waCall.callError) {
      setToast({ type: 'err', text: waCall.callError });
      setDialingActive(false);
    }
  }, [waCall.callError]);

  // Progressive countdown ticker -> automatically fires dial at 0
  useEffect(() => {
    if (sessionState !== 'countdown') return;
    if (countdownRemaining <= 0) {
      if (activeLead && !isWaCallLive) {
        void triggerDialForLead(activeLead);
      } else {
        setSessionState('idle');
      }
      return;
    }
    const timer = setTimeout(() => {
      setCountdownRemaining((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [sessionState, countdownRemaining, activeLead, isWaCallLive, triggerDialForLead]);

  const handleStartProgressiveSession = async () => {
    if (isUnpaidSandbox) {
      setToast({
        type: 'err',
        text: 'Progressive Auto-Dialer unlocks on paid Starter (₹999/mo) or Growth (₹2,399/mo). Use Manual Dial Now below during your 12-Day Free Sandbox.',
      });
      return;
    }
    if (queue.length === 0) return;
    setToast(null);
    const claimed = await claimAvailableLead(queue, activeIndex);
    if (!claimed) {
      setToast({
        type: 'err',
        text: 'No unclaimed leads remaining in this filter. Refresh queue or broaden filters.',
      });
      return;
    }
    if (!sessionStartedAtMs) {
      setSessionStartedAtMs(Date.now());
    }
    if (wrapUpSeconds === 0) {
      setSessionState('calling');
      void triggerDialForLead(claimed.lead);
    } else {
      setCountdownRemaining(wrapUpSeconds);
      setSessionState('countdown');
    }
  };

  const handlePauseSession = () => {
    setSessionState('paused');
    setCountdownRemaining(0);
  };

  const handleResumeSession = async () => {
    if (!activeLead) return;
    const claimed = await claimAvailableLead(queue, activeIndex);
    if (!claimed) {
      setSessionState('idle');
      return;
    }
    if (wrapUpSeconds === 0) {
      setSessionState('calling');
      void triggerDialForLead(claimed.lead);
    } else {
      setCountdownRemaining(wrapUpSeconds);
      setSessionState('countdown');
    }
  };

  const handleEndProgressiveSession = async () => {
    setSessionState('idle');
    setCountdownRemaining(0);
    setDialingActive(false);
    if (isWaCallLive) {
      await waCall.hangupCall().catch(() => {});
    }
    if (lockedLeadId) {
      await releasePowerQueueLockApi().catch(() => {});
      setLockedLeadId(null);
    }
  };

  const handleStartManualCall = async () => {
    if (!activeLead) return;
    const claimed = await claimAvailableLead(queue, activeIndex);
    if (!claimed) return;
    void triggerDialForLead(claimed.lead);
  };

  const handleStopTimer = async () => {
    setDialingActive(false);
    if (isWaCallLive) {
      await waCall.hangupCall().catch(() => {});
    }
  };

  const handleSkipNext = useCallback(async () => {
    if (queue.length <= 1) return;
    setDialingActive(false);
    setElapsedSec(0);
    setNotes('');
    setCallbackPickerOpen(false);
    if (lockedLeadId) {
      await releasePowerQueueLockApi(lockedLeadId).catch(() => {});
      setLockedLeadId(null);
    }
    const nextIdx = (activeIndex + 1) % queue.length;
    if (sessionStateRef.current === 'countdown' || sessionStateRef.current === 'calling') {
      const claimed = await claimAvailableLead(queue, nextIdx);
      if (claimed) {
        setCountdownRemaining(wrapUpSeconds);
        setSessionState('countdown');
      } else {
        setSessionState('idle');
      }
    } else {
      setActiveIndex(nextIdx);
    }
  }, [queue, activeIndex, lockedLeadId, claimAvailableLead, wrapUpSeconds]);

  const submitOutcome = useCallback(
    async (disposition: PowerDialDisposition, customCallbackIso?: string) => {
      if (!activeLead) return;
      setSubmitting(disposition);
      setToast(null);
      setDialingActive(false);

      const finalDurationSec = Math.max(
        elapsedSec,
        waCall.activeCall?.elapsedSeconds || 0,
      );
      if (isWaCallLive) {
        await waCall.hangupCall().catch(() => {});
      }

      const wasProgressive =
        sessionStateRef.current === 'calling' ||
        sessionStateRef.current === 'countdown';

      try {
        const res = await submitPowerDialOutcomeApi({
          leadId: activeLead.id,
          disposition,
          durationSeconds: finalDurationSec,
          notes: notes.trim() || undefined,
          callbackAt: customCallbackIso || undefined,
          sendWhatsAppOnRnr: true,
          callChannel: lastDialChannel,
        });

        setSessionDials((d) => d + 1);
        if (['interested', 'callback', 'not_interested', 'dnd'].includes(disposition)) {
          setSessionConnected((c) => c + 1);
          setSessionTalkSec((s) => s + finalDurationSec);
        }

        const parts: string[] = [
          `Logged ${disposition.toUpperCase()} for ${activeLead.name}`,
        ];
        if (res.retryAction.type === 'retry_1_2h') {
          parts.push('Retry #1 (+2 hrs)');
        } else if (res.retryAction.type === 'retry_2_next_day_whatsapp') {
          parts.push(
            res.retryAction.whatsappSent
              ? 'Retry #2 (Tomorrow) + Auto WhatsApp'
              : 'Retry #2 (Tomorrow)',
          );
        } else if (res.retryAction.type === 'callback_scheduled') {
          parts.push('Callback scheduled');
        } else if (res.retryAction.type === 'qualified_hot') {
          parts.push('Promoted to Qualified Hot');
        } else if (res.retryAction.type === 'dnd_suppressed') {
          parts.push('DND blocked');
        }

        setToast({ type: 'ok', text: parts.join(' · ') });
        setElapsedSec(0);
        setNotes('');
        setCallbackPickerOpen(false);
        setCallbackAt('');
        setLockedLeadId(null);

        if (autoAdvance || wasProgressive) {
          const nextQueue = await loadQueue();
          if (wasProgressive) {
            if (nextQueue.length === 0) {
              setSessionState('idle');
              setCountdownRemaining(0);
            } else {
              const claimed = await claimAvailableLead(nextQueue, 0);
              if (claimed) {
                if (wrapUpSeconds === 0) {
                  setSessionState('calling');
                  void triggerDialForLead(claimed.lead);
                } else {
                  setCountdownRemaining(wrapUpSeconds);
                  setSessionState('countdown');
                }
              } else {
                setSessionState('idle');
              }
            }
          }
        } else {
          await loadQueue();
        }
        if (onOutcomeLogged) {
          await onOutcomeLogged();
        }
      } catch (err) {
        setToast({ type: 'err', text: getErrorMessage(err) });
        if (wasProgressive) {
          setSessionState('paused');
        }
      } finally {
        setSubmitting(null);
      }
    },
    [
      activeLead,
      elapsedSec,
      waCall,
      isWaCallLive,
      notes,
      lastDialChannel,
      autoAdvance,
      loadQueue,
      claimAvailableLead,
      wrapUpSeconds,
      triggerDialForLead,
      onOutcomeLogged,
    ],
  );

  const handleDispositionClick = useCallback(
    (disposition: PowerDialDisposition) => {
      if (disposition === 'callback') {
        const defaultIso = new Date(Date.now() + 2 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 16);
        setCallbackAt(defaultIso);
        setCallbackPickerOpen((prev) => !prev);
        return;
      }
      void submitOutcome(disposition);
    },
    [submitOutcome],
  );

  // Speed Keyboard Hotkeys: 1-6 Dispositions, Space Pause/Resume/Dial, S Skip
  useEffect(() => {
    if (!hotkeysEnabled || !activeLead) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() || '';
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (submitting) return;

      const dispMap: Record<string, PowerDialDisposition> = {
        '1': 'interested',
        '2': 'rnr',
        '3': 'busy',
        '4': 'callback',
        '5': 'not_interested',
        '6': 'dnd',
      };
      if (dispMap[e.key]) {
        e.preventDefault();
        handleDispositionClick(dispMap[e.key]);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (sessionState === 'countdown') {
          setCountdownRemaining(0);
        } else if (sessionState === 'calling') {
          handlePauseSession();
        } else if (sessionState === 'paused') {
          void handleResumeSession();
        } else if (!dialingActive) {
          void handleStartManualCall();
        } else {
          void handleStopTimer();
        }
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        void handleSkipNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const sessionDialsPerHour =
    sessionElapsedSec >= 30
      ? Math.round((sessionDials / sessionElapsedSec) * 3600)
      : sessionDials * 20;
  const sessionConnectPct =
    sessionDials > 0 ? Math.round((sessionConnected / sessionDials) * 100) : 0;
  const sessionAvgTalk =
    sessionConnected > 0 ? Math.round(sessionTalkSec / sessionConnected) : 0;

  return (
    <section className="rounded-2xl sm:rounded-3xl bg-white dark:bg-[#0D1628] border border-slate-200/80 dark:border-white/[0.08] shadow-xs overflow-hidden">
      {/* Header + Progressive Session Bar */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-white/[0.07] flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/80 dark:bg-white/[0.02]">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-brand-blue">
            <Zap className="w-3.5 h-3.5" /> DialMint Progressive Auto-Dialer
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-brand-navy dark:text-white flex flex-wrap items-center gap-2">
            <span>Progressive Dialing Engine &amp; Multi-Rep Queue</span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-brand-blue/15 text-brand-blue">
              {stats.dueNowCount} Due Now
            </span>
            {(stats.lockedByOthersCount || 0) > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                <Lock className="w-3 h-3" /> {stats.lockedByOthersCount} Dialed by Team
              </span>
            )}
            <Link
              href="/guardrails/blacklist"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 hover:bg-rose-500/20"
              title="Open Blacklist / DND Number Vault"
            >
              <Ban className="w-3 h-3" /> {stats.blacklistCount ?? 0} Blacklisted
            </Link>
          </h2>
        </div>

        {/* Progressive Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={transportMode}
            onChange={(e) => setTransportMode(e.target.value as DialTransportMode)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
            title="Choose DialMint Dialer Transport"
          >
            <option value="auto">
              {bridgeConfig?.configured
                ? 'Auto: DialMint Voice → WA → SIM'
                : 'Auto: WA Voice → SIM'}
            </option>
            <option value="sim_mobile">SIM Mobile Only (tel:)</option>
            <option value="whatsapp_voice">WhatsApp Voice Only</option>
            <option value="cloud_telephony">DialMint Cloud Voice (Built-In)</option>
          </select>

          {bridgeConfig?.configured && (
            <span
              className="px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-700 text-[11px] font-bold inline-flex items-center gap-1"
              title="DialMint Built-In Cloud Voice is active for your workspace"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>DialMint Voice ON</span>
            </span>
          )}

          <select
            value={wrapUpSeconds}
            onChange={(e) => setWrapUpSeconds(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
            title="Wrap-Up Countdown before next call"
          >
            <option value={3}>3s Pacing</option>
            <option value={5}>5s Wrap-Up</option>
            <option value={10}>10s Wrap-Up</option>
            <option value={0}>0s Instant Dial</option>
          </select>

          {sessionState === 'idle' ? (
            <button
              type="button"
              disabled={
                loading ||
                queue.length === 0 ||
                guardrailStatus?.dialingAllowedNow === false
              }
              onClick={() => void handleStartProgressiveSession()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" /> Start Progressive Session
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              {sessionState === 'paused' ? (
                <button
                  type="button"
                  onClick={() => void handleResumeSession()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> Resume
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePauseSession}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <Coffee className="w-3.5 h-3.5" /> Pause / Break
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleEndProgressiveSession()}
                className="px-3 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold inline-flex items-center gap-1"
              >
                <Square className="w-3.5 h-3.5" /> End
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setHotkeysEnabled((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 ${
              hotkeysEnabled
                ? 'border-brand-blue bg-brand-blue/10 text-brand-blue'
                : 'border-slate-200 text-slate-500 bg-white'
            }`}
            title="Toggle keyboard shortcuts (1-6 Dispose, Space Dial/Pause, S Skip)"
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>{hotkeysEnabled ? 'Keys ON' : 'Keys OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadQueue()}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-brand-blue text-slate-600 dark:text-slate-300"
            title="Refresh Queue"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Calling Hours / Holiday Guardrail Alert */}
      {guardrailStatus?.dialingAllowedNow === false && (
        <div className="px-6 py-2.5 border-b border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{guardrailStatus.reason}</span>
          </div>
          <Link
            href="/guardrails/schedule"
            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold shrink-0"
          >
            Adjust Calling Hours
          </Link>
        </div>
      )}

      {/* Live Countdown Pacing Banner */}
      {(sessionState === 'countdown' || sessionState === 'paused') && activeLead && (
        <div
          className={`px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
            sessionState === 'countdown'
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}
        >
          {sessionState === 'countdown' ? (
            <>
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 animate-spin" />
                <span>
                  Auto-dialing <strong>{activeLead.name}</strong> ({activeLead.phone}) in{' '}
                  <span className="font-mono text-sm font-black">{countdownRemaining}s</span>...
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCountdownRemaining(0)}
                  className="px-3 py-1 rounded-lg bg-white text-emerald-700 font-extrabold hover:bg-emerald-50"
                >
                  Dial Now (Space)
                </button>
                <button
                  type="button"
                  onClick={handlePauseSession}
                  className="px-3 py-1 rounded-lg bg-emerald-800/60 text-white hover:bg-emerald-800 inline-flex items-center gap-1"
                >
                  <Pause className="w-3 h-3" /> Pause
                </button>
                <button
                  type="button"
                  onClick={() => void handleSkipNext()}
                  className="px-3 py-1 rounded-lg bg-emerald-800/60 text-white hover:bg-emerald-800"
                >
                  Skip (S)
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <Coffee className="w-4 h-4 text-amber-700" />
                <span>
                  Progressive session paused on <strong>{activeLead.name}</strong> (Lead locked for you).
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleResumeSession()}
                className="px-3 py-1 rounded-lg bg-amber-600 text-white font-extrabold hover:bg-amber-700"
              >
                Resume Auto-Dial (Space)
              </button>
            </>
          )}
        </div>
      )}

      {/* Agent Session Pacing HUD + Today KPI Ribbon */}
      <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-6 gap-3 bg-slate-50/70 dark:bg-slate-900/40 text-xs">
        <div>
          <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
            <Gauge className="w-3 h-3 text-emerald-600" /> Session Pace
          </span>
          <span className="font-mono font-black text-emerald-600">
            {sessionDialsPerHour}/hr{' '}
            <span className="text-[10px] text-slate-400">
              ({formatCallDuration(sessionElapsedSec)})
            </span>
          </span>
        </div>
        <div>
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Session Dials / Connect
          </span>
          <span className="font-mono font-black text-brand-navy dark:text-white">
            {sessionDials}{' '}
            <span className="text-emerald-600">({sessionConnectPct}%)</span>
          </span>
        </div>
        <div>
          <span className="text-[10px] font-bold uppercase text-slate-400 block">
            Avg Talk (Session)
          </span>
          <span className="font-mono font-black text-indigo-600">
            {formatCallDuration(sessionAvgTalk)}
          </span>
        </div>
        <div>
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Due Retries</span>
          <span className="font-mono font-black text-amber-600">{stats.rnrRetryPendingCount}</span>
        </div>
        <div>
          <span className="text-[10px] font-bold uppercase text-slate-400 block">Today Total Dials</span>
          <span className="font-mono font-black text-brand-blue">
            {stats.completedTodayCount}{' '}
            <span className="text-[10px] text-slate-400">
              ({stats.todayConnectRatePct ?? 0}% conn)
            </span>
          </span>
        </div>
        <div>
          <span className="text-[10px] font-bold uppercase text-slate-400 block">DND Blocked</span>
          <span className="font-mono font-black text-rose-600">{stats.dndCount}</span>
        </div>
      </div>

      {/* Campaign / List Filter Bar */}
      <div className="px-6 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-950/30 flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase text-slate-400 mr-1">
          <Filter className="w-3.5 h-3.5 text-brand-blue" /> Queue Filter:
        </span>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-semibold text-xs"
        >
          <option value="all">All Sources</option>
          <option value="indiamart">IndiaMART Leads</option>
          <option value="csv_broadcast">CSV Broadcast Lists</option>
          <option value="meta_lead_ads">Meta Lead Ads</option>
          <option value="whatsapp">WhatsApp Inbound</option>
          <option value="justdial">Justdial</option>
          <option value="manual">Manual</option>
        </select>

        <select
          value={bucketFilter}
          onChange={(e) => setBucketFilter(e.target.value as 'all' | 'due_retry' | 'fresh')}
          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-semibold text-xs"
        >
          <option value="all">Retries + Fresh</option>
          <option value="due_retry">Due Retries Only</option>
          <option value="fresh">Fresh Leads Only</option>
        </select>

        <select
          value={minAiScore}
          onChange={(e) => setMinAiScore(Number(e.target.value))}
          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-semibold text-xs"
        >
          <option value={0}>Any AI Score</option>
          <option value={70}>AI Score 70+</option>
          <option value={80}>Hot AI 80+</option>
        </select>

        <input
          type="text"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          placeholder="City filter (e.g. Noida)..."
          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs w-40"
        />

        <div className="ml-auto inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setOnlyDue(true)}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              onlyDue ? 'bg-brand-navy text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Due &amp; Fresh
          </button>
          <button
            type="button"
            onClick={() => setOnlyDue(false)}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              !onlyDue ? 'bg-brand-navy text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Include Scheduled
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`mx-6 mt-4 px-4 py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-between ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[11px] font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Active Lead Deck */}
      <div className="p-6">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-brand-blue" />
            Loading prioritized progressive queue...
          </div>
        ) : !activeLead ? (
          <div className="py-10 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <div className="text-sm font-extrabold text-brand-navy dark:text-white">
              All matching calls in your queue are complete!
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Switch to &ldquo;Include Scheduled&rdquo;, adjust Source/City filters, or upload new leads.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Active Lead Profile & Multi-Transport Call Trigger */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        activeLead.queueBucket === 'due_retry'
                          ? 'bg-amber-100 text-amber-800'
                          : activeLead.queueBucket === 'scheduled_later'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-brand-blue/15 text-brand-blue'
                      }`}
                    >
                      {activeLead.queueBucket === 'due_retry'
                        ? `Due Retry #${activeLead.rnrRetryCount}`
                        : activeLead.queueBucket === 'scheduled_later'
                          ? `Scheduled Retry #${activeLead.rnrRetryCount}`
                          : 'Fresh Lead'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <Flame className="w-3 h-3 inline mr-0.5" />
                      AI {activeLead.aiScore}
                    </span>
                    {(lockedLeadId === activeLead.id || activeLead.lockedByMe) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        <Lock className="w-2.5 h-2.5" /> Claimed by You
                      </span>
                    )}
                    {activeLead.lastCallOutcome && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-600 uppercase">
                        Prev: {activeLead.lastCallOutcome}
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/leads/${activeLead.id}`}
                    className="block text-lg font-extrabold text-brand-navy dark:text-white hover:text-brand-blue truncate"
                  >
                    {activeLead.name}
                  </Link>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    {activeLead.company && <span>{activeLead.company}</span>}
                    {activeLead.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-brand-blue" /> {activeLead.city}
                      </span>
                    )}
                    <span className="uppercase font-bold text-[10px]">{activeLead.source}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSkipNext()}
                  disabled={queue.length <= 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-600 hover:text-brand-navy disabled:opacity-40"
                  title="Skip to next unclaimed lead (S)"
                >
                  <SkipForward className="w-3.5 h-3.5" /> Skip (S)
                </button>
              </div>

              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 px-4 py-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Direct Mobile / WhatsApp
                    </div>
                    <div className="text-base font-mono font-black text-brand-navy dark:text-white">
                      {activeLead.phone}
                    </div>
                    {activeBridgeCall && (
                      <div className="text-[10px] font-bold text-indigo-600 uppercase mt-0.5">
                        DialMint Cloud Voice · {activeBridgeCall.status}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {dialingActive ? (
                      <button
                        type="button"
                        onClick={() => void handleStopTimer()}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span className="font-mono">{formatCallDuration(elapsedSec)}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(claimingLeadId)}
                        onClick={() => void handleStartManualCall()}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-60"
                      >
                        {claimingLeadId === activeLead.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <PhoneCall className="w-3.5 h-3.5" />
                        )}
                        <span>Dial Now</span>
                      </button>
                    )}

                    <a
                      href={`https://wa.me/${activeLead.phone.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      title="Open WhatsApp Chat"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </a>
                  </div>
                </div>

                {/* WhatsApp Business Voice Permission Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  {activeLead.whatsappCallPermitted || waCall.permission?.isPermitted ? (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                      <ShieldCheck className="w-3.5 h-3.5" /> WhatsApp Cloud Voice Permitted (7d)
                    </span>
                  ) : (
                    <>
                      <span className="text-slate-500">
                        SIM `tel:` active · WA Voice:{' '}
                        <strong className="uppercase">
                          {waCall.permission?.status || activeLead.whatsappPermissionStatus || 'none'}
                        </strong>
                      </span>
                      <button
                        type="button"
                        disabled={waCall.requestingPermission}
                        onClick={() =>
                          void waCall.requestPermission(
                            'Quick product & pricing walkthrough call',
                          )
                        }
                        className="font-bold text-brand-blue hover:underline disabled:opacity-50"
                      >
                        {waCall.requestingPermission
                          ? 'Requesting...'
                          : 'Request WA Voice Access'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(activeLead.aiNextAction || activeLead.notes) && (
                <div className="text-xs text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase text-brand-blue flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Call Brief
                  </div>
                  <p className="leading-relaxed">
                    {activeLead.notes || activeLead.aiNextAction}
                  </p>
                </div>
              )}

              <PreCallContextCard
                entityType="lead"
                entityId={activeLead.id}
                phone={activeLead.phone}
                variant="light"
              />
            </div>

            {/* Right: Notes + Hotkey Disposition Strip + Queue Preview */}
            <div className="lg:col-span-7 space-y-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    1-Tap Disposition &amp; Progressive Advance
                    {hotkeysEnabled && (
                      <span className="ml-2 text-[10px] font-semibold lowercase text-brand-blue">
                        (press 1-6 to dispose)
                      </span>
                    )}
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoAdvance}
                        onChange={(e) => setAutoAdvance(e.target.checked)}
                        className="rounded border-slate-300 text-brand-blue"
                      />
                      <span>Auto-Next</span>
                    </label>
                    <span className="text-[11px] font-mono font-bold text-slate-500 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-brand-blue" />
                      {formatCallDuration(elapsedSec)}
                    </span>
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional call remarks (e.g. asked for brochure on WhatsApp, budget ₹45k)..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-brand-navy dark:text-white"
                />

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                  {DISPOSITION_BUTTONS.map((btn) => {
                    const Icon = btn.icon;
                    const busy = submitting === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        disabled={Boolean(submitting)}
                        onClick={() => handleDispositionClick(btn.id)}
                        className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 disabled:opacity-60 ${btn.tone}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold leading-tight">
                            <Icon className={`w-3.5 h-3.5 shrink-0 ${btn.iconClass}`} />
                            <span>{btn.label}</span>
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {hotkeysEnabled && (
                              <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-black rounded bg-white/80 dark:bg-black/30 border border-current/20">
                                {btn.hotkey}
                              </kbd>
                            )}
                          </div>
                        </div>
                        <div className="text-[10.5px] opacity-80 pl-5">
                          {btn.id === 'rnr'
                            ? activeLead.rnrRetryCount >= 1
                              ? 'Attempt #2+: Next Day + Auto WA'
                              : 'Attempt #1: Retry +2 hrs'
                            : btn.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {callbackPickerOpen && (
                  <div className="p-3.5 rounded-2xl border border-brand-blue/30 bg-brand-light/40 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-brand-blue" />
                      <span className="text-xs font-bold text-brand-navy">Callback Time:</span>
                      <input
                        type="datetime-local"
                        value={callbackAt}
                        onChange={(e) => setCallbackAt(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(submitting)}
                      onClick={() =>
                        void submitOutcome(
                          'callback',
                          callbackAt ? new Date(callbackAt).toISOString() : undefined,
                        )
                      }
                      className="btn-primary-brand px-4 py-2 rounded-xl text-xs font-bold text-white"
                    >
                      Save Callback &amp; Next Lead
                    </button>
                  </div>
                )}
              </div>

              {/* Up Next Strip */}
              {queue.length > 1 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1">
                      <PhoneForwarded className="w-3.5 h-3.5 text-brand-blue" /> Up Next in Queue ({queue.length - 1} waiting)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                      <Users className="w-3 h-3" /> Collision-locked per rep
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {queue
                      .slice(activeIndex + 1, activeIndex + 6)
                      .map((item, offset) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={async () => {
                            setDialingActive(false);
                            setElapsedSec(0);
                            if (lockedLeadId) {
                              await releasePowerQueueLockApi(lockedLeadId).catch(() => {});
                              setLockedLeadId(null);
                            }
                            setActiveIndex(activeIndex + 1 + offset);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-brand-blue text-xs font-semibold text-brand-navy dark:text-slate-200"
                        >
                          <span>{item.name}</span>
                          {item.whatsappCallPermitted && (
                            <span className="text-[9px] font-black text-emerald-600 uppercase">
                              WA Voice
                            </span>
                          )}
                          {item.rnrRetryCount > 0 && (
                            <span className="text-[10px] font-black text-amber-600">
                              RNR#{item.rnrRetryCount}
                            </span>
                          )}
                          <ChevronRight className="w-3 h-3 text-slate-400" />
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Embedded WhatsApp Cloud WebRTC Call Controls Drawer */}
      <WhatsappCallDrawer
        activeCall={waCall.activeCall}
        remoteAudioRef={waCall.remoteAudioRef}
        onToggleMute={waCall.toggleMute}
        onHangup={() => void waCall.hangupCall()}
      />
    </section>
  );
}
