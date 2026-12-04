'use client';

import { useState, useEffect, useCallback, FormEvent, useMemo } from 'react';
import Link from 'next/link';
import {
  Plus,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Phone,
  MessageSquare,
  Calendar,
  Trash2,
  Loader2,
  X,
  Route,
  Search,
  Zap,
  AlertTriangle,
  ArrowUpRight,
  FastForward,
  RefreshCw,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/store/auth.store';
import { isFeatureEnabled } from '@/lib/feature-access';
import FieldBeatPlannerModal from '@/components/ai/FieldBeatPlannerModal';
import type { Task } from '@/types/contracts';

interface TasksStatsState {
  total: number;
  pending: number;
  highPriority: number;
  overdue: number;
  dueToday: number;
  completed: number;
}

export default function TasksPage() {
  const user = useAuthStore((s) => s.user);
  const tenant = useAuthStore((s) => s.tenant);
  const beatPlannerEnabled =
    isFeatureEnabled(tenant, 'aiScoring', user) &&
    isFeatureEnabled(tenant, 'aiDealerDesk', user);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<TasksStatsState>({
    total: 0,
    pending: 0,
    highPriority: 0,
    overdue: 0,
    dueToday: 0,
    completed: 0,
  });
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'in_progress' | 'done' | 'today' | 'overdue'
  >('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [powerQueueOpen, setPowerQueueOpen] = useState(true);
  const [nextOutcomeNote, setNextOutcomeNote] = useState('');
  const [nextFollowUpDays, setNextFollowUpDays] = useState(2);
  const [chainingTaskId, setChainingTaskId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMutating, setIsMutating] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [beatModalOpen, setBeatModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('high');
  const [category, setCategory] = useState<Task['category']>('whatsapp');
  const [dueDate, setDueDate] = useState('');
  const [recurrence, setRecurrence] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');
  const [relatedName, setRelatedName] = useState('');
  const [relatedCompany, setRelatedCompany] = useState('');
  const [relatedPhone, setRelatedPhone] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchTasks = useCallback(async () => {
    setIsLoading(true);
    try {
      const params: Record<string, string> = {};
      if (statusFilter === 'today' || statusFilter === 'overdue') {
        params.queue = statusFilter;
      } else {
        params.status = statusFilter;
      }
      if (debouncedSearch.trim()) {
        params.search = debouncedSearch.trim();
      }
      const { data } = await apiClient.get<{
        data: Task[];
        stats: TasksStatsState;
      }>('/tasks', { params });
      setTasks(data.data || []);
      if (data.stats) setStats(data.stats);
    } catch {
      setTasks([]);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, debouncedSearch]);

  useEffect(() => {
    void fetchTasks();
  }, [fetchTasks]);

  const activeQueue = useMemo(
    () => tasks.filter((t) => t.status !== 'done'),
    [tasks],
  );
  const currentFocusTask = activeQueue[0] || null;

  const handleToggleDone = async (task: Task) => {
    const nextStatus = task.status === 'done' ? 'pending' : 'done';
    await apiClient.patch(`/tasks/${task.id}`, { status: nextStatus });
    await fetchTasks();
  };

  const handleCompleteAndNext = async (
    task: Task,
    days = nextFollowUpDays,
    outcome = nextOutcomeNote,
  ) => {
    setChainingTaskId(task.id);
    try {
      await apiClient.post(`/tasks/${task.id}/complete-and-next`, {
        nextDueDays: days,
        outcomeNote: outcome.trim() || undefined,
      });
      setNextOutcomeNote('');
      await fetchTasks();
    } finally {
      setChainingTaskId(null);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setIsMutating(true);
    try {
      await apiClient.post('/tasks', {
        title,
        description,
        priority,
        category,
        dueDate,
        recurrence,
        relatedName,
        relatedCompany,
        relatedPhone,
      });
      setModalOpen(false);
      setTitle('');
      setDescription('');
      setRelatedName('');
      setRelatedCompany('');
      setRelatedPhone('');
      setRecurrence('none');
      await fetchTasks();
    } finally {
      setIsMutating(false);
    }
  };

  const buildWaUrl = (phone?: string) => {
    const digits = (phone || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    return `https://wa.me/${digits.startsWith('91') ? digits : `91${digits}`}`;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-blue dark:text-sky-400 mb-1">
            <Clock className="w-3.5 h-3.5" /> Daily Sales Execution
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-brand-navy dark:text-white tracking-tight">
            Tasks &amp; 1-Click Follow-Up Queue
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Jump straight to linked Leads &amp; Deals, run WhatsApp/Call outreach, and chain next follow-ups in 1 click.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPowerQueueOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
              powerQueueOpen
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628] text-slate-600 dark:text-slate-300'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{powerQueueOpen ? 'Power Queue ON' : 'Open Power Queue'}</span>
          </button>
          {beatPlannerEnabled && (
            <button
              type="button"
              onClick={() => setBeatModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-brand-blue/30 bg-brand-light dark:bg-brand-blue/15 text-brand-blue dark:text-sky-300 hover:bg-brand-blue hover:text-white transition-all"
            >
              <Route className="w-4 h-4" />
              <span>AI Field Beat Planner</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-primary-brand inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white"
          >
            <Plus className="w-4 h-4" />
            <span>Create Task</span>
          </button>
        </div>
      </div>

      {/* Clickable 5-Card KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { id: 'all' as const, label: 'Total Tasks', value: stats.total, color: '#3978EA' },
          { id: 'overdue' as const, label: 'Overdue Late', value: stats.overdue, color: '#EF4444' },
          { id: 'today' as const, label: 'Due Today', value: stats.dueToday, color: '#F59E0B' },
          { id: 'pending' as const, label: 'All Pending', value: stats.pending, color: '#6366F1' },
          { id: 'done' as const, label: 'Completed ✓', value: stats.completed, color: '#10B981' },
        ].map((k) => {
          const active = statusFilter === k.id;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => setStatusFilter(k.id)}
              className={`text-left bg-white dark:bg-[#0D1628] rounded-2xl p-4 border transition-all shadow-xs ${
                active
                  ? 'border-brand-blue ring-2 ring-brand-blue/25'
                  : 'border-slate-200/80 dark:border-white/10 hover:border-brand-blue/40'
              }`}
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {k.label}
              </div>
              <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: k.color }}>
                {k.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* Focused 1-Click Follow-Up Power Queue */}
      {powerQueueOpen && currentFocusTask && (
        <div className="rounded-2xl border border-brand-blue/30 bg-gradient-to-r from-brand-blue/[0.06] via-indigo-500/[0.04] to-emerald-500/[0.06] dark:from-[#0F1B33] dark:via-[#111F3D] dark:to-[#0C2229] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-blue text-white text-[10px] font-extrabold uppercase tracking-wider">
                <Zap className="w-3 h-3" /> Next in Queue (1 of {activeQueue.length})
              </span>
              {currentFocusTask.isOverdue && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 text-[10px] font-extrabold">
                  <AlertTriangle className="w-3 h-3" /> {currentFocusTask.daysOverdue}d Overdue
                </span>
              )}
              {currentFocusTask.isDueToday && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-extrabold">
                  Due Today
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentFocusTask.leadId && (
                <Link
                  href={`/leads/${currentFocusTask.leadId}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 text-[11px] font-bold text-brand-blue dark:text-sky-300 hover:border-brand-blue"
                >
                  <span>Open Lead 360°</span>
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
              )}
              {currentFocusTask.dealId && (
                <Link
                  href={`/deals/${currentFocusTask.dealId}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:border-indigo-400"
                >
                  <span>Open Deal</span>
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
              )}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-brand-navy dark:text-white truncate">
                {currentFocusTask.title}
              </h2>
              <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-3">
                {currentFocusTask.relatedName && (
                  <span className="font-semibold">
                    Buyer: {currentFocusTask.relatedName}
                    {currentFocusTask.relatedCompany ? ` (${currentFocusTask.relatedCompany})` : ''}
                  </span>
                )}
                {currentFocusTask.relatedPhone && <span>{currentFocusTask.relatedPhone}</span>}
                {currentFocusTask.dueDate && <span>Due: {currentFocusTask.dueDate}</span>}
              </div>
              {currentFocusTask.description && (
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {currentFocusTask.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {buildWaUrl(currentFocusTask.relatedPhone) && (
                <a
                  href={buildWaUrl(currentFocusTask.relatedPhone)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                </a>
              )}
              {currentFocusTask.relatedPhone && (
                <a
                  href={`tel:${currentFocusTask.relatedPhone}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-blue hover:bg-blue-700 text-white text-xs font-bold"
                >
                  <Phone className="w-3.5 h-3.5" /> Call
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleToggleDone(currentFocusTask)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-slate-100 hover:border-emerald-500"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Mark Done
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="text"
              value={nextOutcomeNote}
              onChange={(e) => setNextOutcomeNote(e.target.value)}
              placeholder="Quick outcome note (logs to Lead timeline)..."
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628] text-xs text-brand-navy dark:text-white"
            />
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={nextFollowUpDays}
                onChange={(e) => setNextFollowUpDays(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1628] text-xs font-semibold text-brand-navy dark:text-white"
              >
                <option value={1}>Next in +1d</option>
                <option value={2}>Next in +2d</option>
                <option value={4}>Next in +4d</option>
                <option value={7}>Next in +7d</option>
              </select>
              <button
                type="button"
                disabled={chainingTaskId === currentFocusTask.id}
                onClick={() => void handleCompleteAndNext(currentFocusTask)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-navy dark:bg-emerald-600 text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
              >
                {chainingTaskId === currentFocusTask.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FastForward className="w-3.5 h-3.5" />
                )}
                <span>Complete &amp; Next Follow-Up</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as const, label: 'All Tasks' },
            { id: 'today' as const, label: `Due Today (${stats.dueToday})` },
            { id: 'overdue' as const, label: `Overdue (${stats.overdue})` },
            { id: 'pending' as const, label: 'Pending' },
            { id: 'in_progress' as const, label: 'In Progress' },
            { id: 'done' as const, label: 'Completed ✓' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === tab.id
                  ? 'bg-brand-navy dark:bg-brand-blue text-white'
                  : 'bg-white dark:bg-[#0D1628] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search task, buyer, phone..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1628] text-xs text-brand-navy dark:text-white focus:outline-none focus:border-brand-blue"
          />
        </div>
      </div>

      {/* Tasks List */}
      {isLoading ? (
        <div className="bg-white dark:bg-[#0D1628] rounded-3xl p-14 border border-slate-200/80 dark:border-white/10 flex justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-brand-blue" />
        </div>
      ) : tasks.length === 0 ? (
        <div className="bg-white dark:bg-[#0D1628] rounded-3xl p-12 border border-slate-200/80 dark:border-white/10 text-center space-y-4">
          <p className="text-base font-extrabold text-brand-navy dark:text-white">
            No tasks found for this filter
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-primary-brand px-5 py-2.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> Create Follow-Up Task
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const isDone = task.status === 'done';
            const waUrl = buildWaUrl(task.relatedPhone);
            return (
              <div
                key={task.id}
                className={`bg-white dark:bg-[#0D1628] rounded-2xl p-4 sm:p-5 border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isDone
                    ? 'border-slate-100 dark:border-white/5 opacity-65'
                    : task.isOverdue
                      ? 'border-rose-300/80 dark:border-rose-500/35 shadow-sm'
                      : 'border-slate-200/90 dark:border-white/10 shadow-sm hover:border-brand-blue/50'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleDone(task)}
                    className="mt-0.5 text-brand-blue hover:scale-110 transition-transform shrink-0"
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-400 dark:text-slate-500 hover:text-brand-blue" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-bold text-sm ${
                          isDone
                            ? 'line-through text-slate-400'
                            : 'text-brand-navy dark:text-white'
                        }`}
                      >
                        {task.title}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          task.priority === 'high'
                            ? 'bg-rose-50 text-rose-600 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                            : task.priority === 'medium'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                        }`}
                      >
                        {task.priority === 'high' && (
                          <Flame className="w-3 h-3 inline mr-0.5" />
                        )}
                        {task.priority}
                      </span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-brand-light dark:bg-brand-blue/20 text-brand-blue dark:text-sky-300">
                        {task.category}
                      </span>
                      {task.recurrence && task.recurrence !== 'none' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300">
                          <RefreshCw className="w-2.5 h-2.5" /> {task.recurrence}
                        </span>
                      )}
                      {task.isOverdue && (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-rose-500 text-white">
                          {task.daysOverdue}d Overdue
                        </span>
                      )}
                      {task.isDueToday && (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-amber-500 text-white">
                          Due Today
                        </span>
                      )}
                    </div>

                    {task.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {task.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 mt-2">
                      {task.relatedName && (
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          Buyer: {task.relatedName}{' '}
                          {task.relatedCompany ? `(${task.relatedCompany})` : ''}
                        </span>
                      )}
                      {task.dueDate && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Due: {task.dueDate}
                        </span>
                      )}
                      {task.leadId && (
                        <Link
                          href={`/leads/${task.leadId}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-brand-blue dark:text-sky-300 font-bold hover:underline"
                        >
                          <span>Lead 360°</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </Link>
                      )}
                      {task.dealId && (
                        <Link
                          href={`/deals/${task.dealId}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold hover:underline"
                        >
                          <span>Deal Card</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                  {!isDone && (
                    <button
                      type="button"
                      disabled={chainingTaskId === task.id}
                      onClick={() => void handleCompleteAndNext(task, 2, '')}
                      title="Mark done & schedule next follow-up (+2 days)"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-brand-blue/10 text-brand-blue dark:bg-sky-500/15 dark:text-sky-300 hover:bg-brand-blue hover:text-white text-[11px] font-bold transition-colors"
                    >
                      <FastForward className="w-3.5 h-3.5" />
                      <span className="hidden md:inline">Done +2d</span>
                    </button>
                  )}
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-100"
                      title="WhatsApp Buyer"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </a>
                  )}
                  {task.relatedPhone && (
                    <a
                      href={`tel:${task.relatedPhone}`}
                      className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-brand-blue dark:text-sky-300 hover:bg-blue-100"
                      title="Call Buyer"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.delete(`/tasks/${task.id}`);
                      await fetchTasks();
                    }}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#0D1628] rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 dark:border-white/15 overflow-hidden">
            <div
              className="px-6 py-4 text-white flex items-center justify-between"
              style={{
                background: 'linear-gradient(135deg, #17243A 0%, #233B5E 100%)',
              }}
            >
              <h3 className="font-extrabold text-base">Schedule Sales Follow-up</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Share GST quotation PDF with Rajesh ji"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1324] text-sm text-brand-navy dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as typeof priority)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs bg-white dark:bg-[#0B1324] text-brand-navy dark:text-white"
                  >
                    <option value="high">High Urgent</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Action
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Task['category'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs bg-white dark:bg-[#0B1324] text-brand-navy dark:text-white"
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="call">Phone Call</option>
                    <option value="quote">GST Quote</option>
                    <option value="meeting">Site Visit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs bg-white dark:bg-[#0B1324] text-brand-navy dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Repeat
                  </label>
                  <select
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as typeof recurrence)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs bg-white dark:bg-[#0B1324] text-brand-navy dark:text-white"
                  >
                    <option value="none">One-time</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Buyer Name
                  </label>
                  <input
                    type="text"
                    value={relatedName}
                    onChange={(e) => setRelatedName(e.target.value)}
                    placeholder="Rajesh Sharma"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1324] text-sm text-brand-navy dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    Company
                  </label>
                  <input
                    type="text"
                    value={relatedCompany}
                    onChange={(e) => setRelatedCompany(e.target.value)}
                    placeholder="RS Electricals"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1324] text-sm text-brand-navy dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                    WhatsApp (+91)
                  </label>
                  <input
                    type="tel"
                    value={relatedPhone}
                    onChange={(e) => setRelatedPhone(e.target.value)}
                    placeholder="+91 98112 45678"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1324] text-sm text-brand-navy dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Context or agenda for this follow-up..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0B1324] text-sm text-brand-navy dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isMutating}
                  className="btn-primary-brand px-5 py-2 rounded-xl text-xs font-semibold text-white"
                >
                  Save Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <FieldBeatPlannerModal
        open={beatModalOpen}
        onClose={() => setBeatModalOpen(false)}
        onTasksCreated={fetchTasks}
      />
    </div>
  );
}
