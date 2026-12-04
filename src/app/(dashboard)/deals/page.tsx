'use client';

import { useEffect, useMemo, useState, FormEvent } from 'react';
import Link from 'next/link';
import {
  Plus,
  Search,
  IndianRupee,
  TrendingUp,
  Trophy,
  Kanban,
  Loader2,
  X,
  Sparkles,
  SlidersHorizontal,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  ArrowUpRight,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { useDeals } from '@/hooks/useDeals';
import { FALLBACK_PIPELINE_STAGES, usePipelines } from '@/hooks/usePipelines';
import { useCustomFields } from '@/hooks/useCustomFields';
import CustomFieldsInputs from '@/components/custom-fields/CustomFieldsInputs';
import KanbanBoard from '@/components/deals/KanbanBoard';
import WhatsAppActionButton from '@/components/inbox/WhatsAppActionButton';
import CallMobileButton from '@/components/calling/CallMobileButton';
import { useAuthStore } from '@/store/auth.store';
import { getBusinessModeMeta, getSegmentCopy } from '@/lib/business-modes';
import { isWorkspaceAdminRole } from '@/lib/feature-access';
import type { DealStage } from '@/types/contracts';

export default function DealsPage() {
  const user = useAuthStore((s) => s.user);
  const tenant = useAuthStore((s) => s.tenant);
  const segCopy = getSegmentCopy(tenant?.businessMode);
  const modeMeta = getBusinessModeMeta(tenant?.businessMode);
  const isAdmin = isWorkspaceAdminRole(user);

  const {
    pipelines,
    defaultPipeline,
    isLoading: pipelinesLoading,
    isSaving: pipelinesSaving,
    applyModePreset,
  } = usePipelines();
  const [presetToast, setPresetToast] = useState<string | null>(null);

  const {
    deals,
    stats,
    search,
    setSearch,
    pipelineId,
    setPipelineId,
    isLoading,
    isMutating,
    error,
    createDeal,
    moveStage,
    deleteDeal,
  } = useDeals();

  const [showLostColumn, setShowLostColumn] = useState(false);
  const [highIntentOnly, setHighIntentOnly] = useState(false);
  const [rottenOnly, setRottenOnly] = useState(false);
  const [showForecastStrip, setShowForecastStrip] = useState(true);
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');

  useEffect(() => {
    if (defaultPipeline?.id && pipelineId === 'all' && pipelines.length > 0) {
      setPipelineId(defaultPipeline.id);
    }
  }, [defaultPipeline?.id, pipelineId, pipelines.length, setPipelineId]);

  const activePipeline = useMemo(
    () =>
      pipelines.find((p) => p.id === pipelineId) ||
      defaultPipeline ||
      null,
    [pipelines, pipelineId, defaultPipeline],
  );

  const activeStages = useMemo(
    () =>
      activePipeline?.stages?.length
        ? activePipeline.stages
        : FALLBACK_PIPELINE_STAGES,
    [activePipeline],
  );

  const displayedDeals = useMemo(() => {
    let list = deals;
    if (highIntentOnly) {
      list = list.filter((d) => Number(d.aiScore ?? 0) >= 80);
    }
    if (rottenOnly) {
      list = list.filter((d) => Boolean(d.isRotten));
    }
    return list;
  }, [deals, highIntentOnly, rottenOnly]);

  const stageDistribution = useMemo(() => {
    const visible = activeStages.filter((st) =>
      showLostColumn ? true : st.category !== 'lost',
    );
    const total = displayedDeals.reduce((s, d) => s + (Number(d.value) || 0), 0);
    return visible.map((st, idx) => {
      const val = displayedDeals
        .filter((d) => {
          if (d.stage === st.id) return true;
          const known = activeStages.some((s) => s.id === d.stage);
          return !known && idx === 0;
        })
        .reduce((s, d) => s + (Number(d.value) || 0), 0);
      return {
        id: st.id,
        name: st.name,
        color: st.color || '#3978EA',
        value: val,
        pct: total > 0 ? Math.round((val / total) * 100) : 0,
      };
    });
  }, [activeStages, displayedDeals, showLostColumn]);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [city, setCity] = useState('New Delhi');
  const [value, setValue] = useState('');
  const [modalPipelineId, setModalPipelineId] = useState('');
  const [stage, setStage] = useState<DealStage>('qualified');
  const [notes, setNotes] = useState('');
  const { fields: dealFieldDefs } = useCustomFields('deal');
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({});

  const modalPipeline = useMemo(
    () =>
      pipelines.find((p) => p.id === modalPipelineId) ||
      activePipeline ||
      defaultPipeline ||
      null,
    [pipelines, modalPipelineId, activePipeline, defaultPipeline],
  );

  const modalStages = useMemo(
    () =>
      modalPipeline?.stages?.length
        ? modalPipeline.stages
        : FALLBACK_PIPELINE_STAGES,
    [modalPipeline],
  );

  const openCreateModal = (presetStage?: DealStage) => {
    const initialPid = activePipeline?.id || defaultPipeline?.id || '';
    const initialStages = activePipeline?.stages?.length
      ? activePipeline.stages
      : FALLBACK_PIPELINE_STAGES;
    const initialStage =
      presetStage ||
      initialStages.find((s) => s.category === 'open')?.id ||
      initialStages[0].id;
    setModalPipelineId(initialPid);
    setStage(initialStage);
    setModalOpen(true);
  };

  const handleModalPipelineChange = (nextPid: string) => {
    setModalPipelineId(nextPid);
    const chosen = pipelines.find((p) => p.id === nextPid);
    const nextStages = chosen?.stages?.length
      ? chosen.stages
      : FALLBACK_PIPELINE_STAGES;
    setStage(
      nextStages.find((s) => s.category === 'open')?.id || nextStages[0].id,
    );
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    await createDeal({
      title,
      pipelineId: modalPipeline?.id || undefined,
      company: segCopy.dealsHideCompany ? '' : company,
      contactName,
      contactPhone,
      city,
      value: Number(value) || 0,
      stage,
      notes,
      tags: segCopy.dealsHideCompany ? [modeMeta.shortBadge] : ['GST 18%', 'B2B'],
      customFields,
    });
    setModalOpen(false);
    setTitle('');
    setCompany('');
    setContactName('');
    setContactPhone('');
    setValue('');
    setNotes('');
    setCustomFields({});
  };

  const handleApplyModeStages = async () => {
    const res = await applyModePreset(tenant?.businessMode);
    setPresetToast(
      `Loaded ${modeMeta.shortBadge} stages onto "${res.pipeline.name}" (${res.migratedDealsCount} active cards safely aligned).`,
    );
    setTimeout(() => setPresetToast(null), 4000);
  };

  return (
    <div className="max-w-[1640px] mx-auto space-y-4">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand-blue dark:text-sky-400 mb-0.5">
            <Sparkles className="w-3.5 h-3.5" /> {modeMeta.shortBadge} · Revenue Pipeline
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-brand-navy dark:text-white tracking-tight">
            {segCopy.dealsHeading}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Drag {segCopy.dealsEntityNoun.toLowerCase()} cards across stages, track AI win probability, or inspect in table view.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              disabled={pipelinesSaving}
              onClick={handleApplyModeStages}
              title={`Reset default pipeline columns to ${modeMeta.shortBadge} template (${segCopy.pipelineStageSummary})`}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold border border-brand-blue/30 bg-brand-light/70 dark:bg-brand-blue/15 text-brand-blue dark:text-sky-300 hover:bg-brand-blue hover:text-white transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {pipelinesSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Load {modeMeta.shortBadge} Stages</span>
            </button>
          )}

          <Link
            href="/settings/pipelines"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628] text-brand-navy dark:text-slate-200 hover:border-brand-blue hover:text-brand-blue transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Manage Pipelines</span>
          </Link>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="btn-primary-brand inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold text-white shadow-sm whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New {segCopy.dealsEntityNoun}</span>
          </button>
        </div>
      </div>

      {presetToast && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{presetToast}</span>
          <button type="button" onClick={() => setPresetToast(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact Executive KPI Ribbon */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Open Pipeline Value',
            value: `₹${stats.openPipelineValue.toLocaleString('en-IN')}`,
            sub: `${stats.openCount} active deals`,
            icon: Kanban,
            iconClass: 'bg-blue-500/15 text-brand-blue dark:text-sky-300',
            accentClass: 'border-t-brand-blue',
          },
          {
            label: 'Weighted AI Forecast',
            value: `₹${stats.weightedForecast.toLocaleString('en-IN')}`,
            sub: 'Probability-adjusted INR',
            icon: TrendingUp,
            iconClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-300',
            accentClass: 'border-t-violet-500',
          },
          {
            label: 'Closed Won Revenue',
            value: `₹${stats.wonRevenue.toLocaleString('en-IN')}`,
            sub: `${stats.wonCount} deals won`,
            icon: Trophy,
            iconClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
            accentClass: 'border-t-emerald-500',
          },
          {
            label: 'Avg. Deal Size',
            value: `₹${
              stats.totalDeals > 0
                ? Math.round(
                    (stats.openPipelineValue + stats.wonRevenue) /
                      stats.totalDeals,
                  ).toLocaleString('en-IN')
                : '0'
            }`,
            sub: activePipeline ? activePipeline.name : 'Across all stages',
            icon: IndianRupee,
            iconClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
            accentClass: 'border-t-amber-500',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`bg-white dark:bg-[#0D1628] rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 dark:border-white/[0.08] border-t-2 ${kpi.accentClass} shadow-xs`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                  {kpi.label}
                </span>
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${kpi.iconClass}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-brand-navy dark:text-white tabular-nums tracking-tight">
                {kpi.value}
              </div>
              <div className="text-[11px] font-medium text-slate-400 mt-0.5 truncate">
                {kpi.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Weighted Revenue Forecast & Rotten Risk Strip */}
      {showForecastStrip && (
        <div className="bg-white dark:bg-[#0D1628] rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 dark:border-white/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-extrabold text-brand-navy dark:text-white inline-flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-brand-blue" />
                3-Month Revenue Forecast
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold">
                Commit (≥70%): ₹{(stats.commitForecast || 0).toLocaleString('en-IN')}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300 font-bold">
                Weighted: ₹{stats.weightedForecast.toLocaleString('en-IN')}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 font-bold">
                Best Case: ₹{(stats.bestCaseForecast || stats.openPipelineValue).toLocaleString('en-IN')}
              </span>
              {(stats.rottenCount || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setRottenOnly((v) => !v)}
                  className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-extrabold inline-flex items-center gap-1"
                >
                  <AlertTriangle className="w-3 h-3" />
                  At-Risk Stalled: {stats.rottenCount} (₹{(stats.rottenValue || 0).toLocaleString('en-IN')})
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowForecastStrip(false)}
              className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"
            >
              Hide
            </button>
          </div>

          {Array.isArray(stats.monthlyForecast) && stats.monthlyForecast.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {stats.monthlyForecast.map((m) => (
                <div
                  key={m.monthKey}
                  className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {m.label} ({m.dealCount} deals)
                    </div>
                    <div className="text-xs font-extrabold text-brand-navy dark:text-white tabular-nums mt-0.5">
                      Weighted ₹{m.weightedValue.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="text-right text-[10px]">
                    <div className="text-slate-400 tabular-nums">
                      Raw ₹{m.rawValue.toLocaleString('en-IN')}
                    </div>
                    {m.rottenCount > 0 && (
                      <div className="font-bold text-amber-600 dark:text-amber-400">
                        {m.rottenCount} stalled
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Stage Revenue Distribution Bar */}
      {stageDistribution.some((s) => s.value > 0) && (
        <div className="bg-white dark:bg-[#0D1628] rounded-2xl px-4 py-2.5 border border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center gap-2.5">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 shrink-0">
            Stage Mix
          </span>
          <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-white/[0.05] overflow-hidden flex gap-0.5">
            {stageDistribution
              .filter((s) => s.pct > 0)
              .map((s) => (
                <div
                  key={s.id}
                  style={{
                    width: `${Math.max(4, s.pct)}%`,
                    backgroundColor: s.color,
                  }}
                  title={`${s.name}: ₹${s.value.toLocaleString('en-IN')} (${s.pct}%)`}
                  className="h-full first:rounded-l-full last:rounded-r-full transition-all"
                />
              ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-300 shrink-0">
            {stageDistribution
              .filter((s) => s.pct > 0)
              .slice(0, 4)
              .map((s) => (
                <span key={s.id} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="truncate max-w-[110px]">{s.name}</span>
                  <strong className="font-bold text-brand-navy dark:text-white">
                    {s.pct}%
                  </strong>
                </span>
              ))}
          </div>
        </div>
      )}

      {/* Unified Toolbar: Pipeline Switcher + Search + Quick Filters + View Mode */}
      <div className="bg-white dark:bg-[#0D1628] rounded-2xl p-2.5 sm:p-3 border border-slate-200/80 dark:border-white/[0.08] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {!pipelinesLoading &&
            pipelines.map((p) => {
              const isSelected = activePipeline?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPipelineId(p.id)}
                  className={`inline-flex items-center gap-2 h-8 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-brand-blue text-white shadow-sm'
                      : 'bg-slate-100/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                  }`}
                >
                  <Kanban className="w-3.5 h-3.5" />
                  <span>{p.name}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-white dark:bg-[#0D1628] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {p.dealCount}
                  </span>
                </button>
              );
            })}
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
          <div className="relative flex-1 min-w-[180px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deal, company, or city..."
              className="w-full h-8 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-white/[0.04] text-xs text-brand-navy dark:text-white focus:outline-none focus:border-brand-blue"
            />
          </div>

          <button
            type="button"
            onClick={() => setHighIntentOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
              highIntentOnly
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
            title="Show only High-Intent deals (AI Score 80+)"
          >
            <Sparkles className="w-3.5 h-3.5" /> AI 80+
          </button>

          <button
            type="button"
            onClick={() => setRottenOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
              rottenOnly
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
            title="Show only stalled deals (5+ days no activity or past expected close)"
          >
            <AlertTriangle className="w-3.5 h-3.5" /> Stalled ({stats.rottenCount || 0})
          </button>

          {!showForecastStrip && (
            <button
              type="button"
              onClick={() => setShowForecastStrip(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5" /> Forecast
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowLostColumn((v) => !v)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 whitespace-nowrap"
          >
            {showLostColumn ? (
              <>
                <EyeOff className="w-3.5 h-3.5" /> Hide Lost
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" /> Show Lost
              </>
            )}
          </button>

          <div className="inline-flex h-8 rounded-xl border border-slate-200 dark:border-white/15 p-0.5 bg-slate-50 dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'board'
                  ? 'bg-white dark:bg-[#1B2B4B] text-brand-navy dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-brand-navy dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#1B2B4B] text-brand-navy dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-brand-navy dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="bg-white dark:bg-[#0D1628] rounded-3xl p-16 border border-slate-200/80 dark:border-white/10 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-brand-blue" />
          <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Loading Kanban pipeline from DialMint Cloud...
          </span>
        </div>
      ) : viewMode === 'board' ? (
        <KanbanBoard
          deals={displayedDeals}
          stages={activeStages}
          showLostColumn={showLostColumn}
          onMoveStage={moveStage}
          onDelete={deleteDeal}
          onQuickAdd={(stageId) => openCreateModal(stageId)}
        />
      ) : (
        <div className="bg-white dark:bg-[#0D1628] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/10 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-white/[0.03]">
                  <th className="py-3.5 px-5">Deal &amp; Company</th>
                  <th className="py-3.5 px-4">Value (INR)</th>
                  <th className="py-3.5 px-4">Stage</th>
                  <th className="py-3.5 px-4">AI Score</th>
                  <th className="py-3.5 px-4">Close Date</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-xs sm:text-sm">
                {displayedDeals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      No deals match this filter. Click &ldquo;New Deal&rdquo; to add one.
                    </td>
                  </tr>
                ) : (
                  displayedDeals.map((deal) => (
                    <tr
                      key={deal.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <Link
                          href={`/deals/${deal.id}`}
                          className="font-bold text-brand-navy dark:text-white hover:text-brand-blue dark:hover:text-sky-300 inline-flex items-center gap-1"
                        >
                          <span>{deal.title}</span>
                          <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
                        </Link>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {deal.company || deal.contactName || 'B2B Client'} ·{' '}
                          {deal.city}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-extrabold text-brand-navy dark:text-white tabular-nums">
                        ₹{(deal.value || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={deal.stage}
                          onChange={(e) =>
                            moveStage(deal.id, e.target.value as DealStage)
                          }
                          className="text-xs font-bold px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111D33] text-brand-navy dark:text-white"
                        >
                          {activeStages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.probability}%)
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-light dark:bg-sky-500/15 text-brand-blue dark:text-sky-300 text-xs font-bold">
                          <Sparkles className="w-3 h-3" /> {deal.aiScore ?? 75}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {deal.expectedCloseDate || '—'}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {deal.contactPhone && (
                            <>
                              <WhatsAppActionButton
                                phone={deal.contactPhone}
                                contactName={deal.contactName || deal.title}
                                company={deal.company}
                                city={deal.city}
                                estimatedValue={deal.value}
                                entityType="deal"
                                entityId={deal.id}
                                entityLabel={
                                  deal.company
                                    ? `${deal.title} (${deal.company})`
                                    : deal.title
                                }
                                variant="icon"
                                className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                              />
                              <CallMobileButton
                                phone={deal.contactPhone}
                                contactName={deal.contactName || deal.title}
                                company={deal.company}
                                entityType="deal"
                                entityId={deal.id}
                                entityLabel={
                                  deal.company
                                    ? `${deal.title} (${deal.company})`
                                    : deal.title
                                }
                                variant="icon"
                                className="p-1.5 rounded-lg bg-brand-blue/10 text-brand-blue dark:text-sky-300"
                              />
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteDeal(deal.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                            title="Delete Deal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Deal Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-sm p-3 sm:p-4">
          <div className="bg-white dark:bg-[#0D1628] rounded-3xl w-full max-w-lg max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-white/15 overflow-hidden">
            <div
              className="px-6 py-4 text-white flex items-center justify-between shrink-0"
              style={{
                background: 'linear-gradient(135deg, #17243A 0%, #233B5E 100%)',
              }}
            >
              <h3 className="font-extrabold text-base">Create Pipeline Deal</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              {pipelines.length > 0 && (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Sales Pipeline *
                  </label>
                  <select
                    value={modalPipeline?.id || ''}
                    onChange={(e) => handleModalPipelineChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-brand-navy bg-white font-semibold"
                  >
                    {pipelines.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.isDefault ? '(Default)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  {segCopy.dealsEntityNoun} Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={segCopy.dealsTitlePlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-brand-navy"
                />
              </div>

              <div className={`grid grid-cols-1 ${segCopy.dealsHideCompany ? '' : 'sm:grid-cols-2'} gap-3`}>
                {!segCopy.dealsHideCompany && (
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                      Company Name
                    </label>
                    <input
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="RS Electricals Pvt. Ltd."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-brand-navy"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    {segCopy.dealsEntityNoun} Value (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder="450000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-brand-navy"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Buyer Contact Name
                  </label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Rajesh Sharma"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-brand-navy"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    WhatsApp Phone (+91)
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98112 45678"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-brand-navy"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    Pipeline Stage
                  </label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as DealStage)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-brand-navy bg-white"
                  >
                    {modalStages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.probability}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                    City / Territory
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Karol Bagh, New Delhi"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-brand-navy"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Proposal &amp; GST Billing Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Proforma invoice details, advance terms..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-brand-navy"
                />
              </div>

              <CustomFieldsInputs
                fields={dealFieldDefs}
                values={customFields}
                onChange={setCustomFields}
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isMutating}
                  className="btn-primary-brand px-5 py-2 rounded-xl text-xs font-semibold text-white"
                >
                  Create Deal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
