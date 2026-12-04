'use client';

import { useEffect, useMemo, useRef, useState, FormEvent } from 'react';
import Link from 'next/link';
import {
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Mic,
  Paperclip,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react';
import { renderWhatsAppTemplate } from '@/lib/whatsapp-templates';
import { useWhatsAppUiStore } from '@/store/whatsapp-ui.store';
import type {
  ChatAttachment,
  Conversation,
  InboxMentionCandidate,
  MetaApprovedTemplate,
  WhatsAppCloudConfig,
  WhatsAppTemplate,
} from '@/types/contracts';

interface MessageComposerProps {
  conversation: Conversation;
  agentName?: string;
  aiSuggestedReply?: string;
  mentionCandidates?: InboxMentionCandidate[];
  onTypingChange?: (isTyping: boolean) => void;
  isSending?: boolean;
  isGeneratingAi?: boolean;
  externalDraft?: {
    text: string;
    seq: number;
    templateId?: string;
    isAiDrafted?: boolean;
  } | null;
  waCloudConfig?: WhatsAppCloudConfig | null;
  metaTemplates?: MetaApprovedTemplate[];
  onOpenTemplateManager: () => void;
  onOpenVoiceToQuote?: () => void;
  onOpenCartBuilder?: () => void;
  onGenerateAiDraft?: (opts: {
    language: 'hinglish' | 'english' | 'hindi';
    tone: 'helpful' | 'closing' | 'followup';
  }) => Promise<void>;
  onSend: (
    content: string,
    opts?: {
      isAiDrafted?: boolean;
      isInternal?: boolean;
      templateId?: string;
      via?: 'inbox' | 'wa_me';
      logToTimeline?: boolean;
      sendMode?: 'text' | 'meta_template';
      metaTemplate?: {
        name: string;
        languageCode?: string;
        bodyParams?: string[];
      };
      attachment?: ChatAttachment;
    },
  ) => Promise<void>;
}

export default function MessageComposer({
  conversation,
  agentName,
  aiSuggestedReply,
  mentionCandidates = [],
  onTypingChange,
  isSending = false,
  isGeneratingAi = false,
  externalDraft,
  waCloudConfig,
  metaTemplates = [],
  onOpenTemplateManager,
  onOpenVoiceToQuote,
  onOpenCartBuilder,
  onGenerateAiDraft,
  onSend,
}: MessageComposerProps) {
  const { templates, templatesLoading, loadTemplates } = useWhatsAppUiStore();
  const [text, setText] = useState('');
  const [usedAi, setUsedAi] = useState(false);
  const [whisperMode, setWhisperMode] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [aiLang, setAiLang] = useState<'hinglish' | 'english' | 'hindi'>('hinglish');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [metaPickerOpen, setMetaPickerOpen] = useState(false);
  const [selectedMetaTpl, setSelectedMetaTpl] =
    useState<MetaApprovedTemplate | null>(null);
  const [metaParams, setMetaParams] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTemplates = useMemo(
    () => templates.filter((t) => t.isActive),
    [templates],
  );

  const variableContext = useMemo(
    () => ({
      buyerName: conversation.contactName,
      company: conversation.company,
      dealValue: conversation.estimatedValue,
      city: conversation.city,
      phone: conversation.phone,
      agentName: agentName || 'Sales Team',
    }),
    [conversation, agentName],
  );

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (externalDraft?.text) {
      setText(renderWhatsAppTemplate(externalDraft.text, variableContext));
      setUsedAi(Boolean(externalDraft.isAiDrafted ?? !externalDraft.templateId));
      setSelectedTemplateId(externalDraft.templateId || '');
      setSelectedMetaTpl(null);
    }
  }, [
    externalDraft?.seq,
    externalDraft?.text,
    externalDraft?.templateId,
    externalDraft?.isAiDrafted,
    variableContext,
  ]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAttachError(null);
    if (file.size > 4.5 * 1024 * 1024) {
      setAttachError('Attachment must be under 4.5 MB.');
      return;
    }
    const isImage = file.type.startsWith('image/');
    const isAudio = file.type.startsWith('audio/') || /\.(mp3|ogg|wav|m4a|webm)$/i.test(file.name);
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isImage && !isPdf && !isAudio) {
      setAttachError('Supported attachments: PDF documents, audio voice notes, and images.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachment({
          type: isImage ? 'image' : isAudio ? 'audio' : 'document',
          url: reader.result,
          filename: file.name,
          mimeType:
            file.type ||
            (isPdf ? 'application/pdf' : isAudio ? 'audio/ogg' : 'image/png'),
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSelectMetaTemplate = (tpl: MetaApprovedTemplate) => {
    setSelectedMetaTpl(tpl);
    setMetaPickerOpen(false);
    setSelectedTemplateId('');
    setUsedAi(false);
    const defaults = Array.from({ length: tpl.parameterCount }, (_, idx) => {
      if (idx === 0) return conversation.contactName || '';
      if (idx === 1) return conversation.company || '';
      return '';
    });
    setMetaParams(defaults);
    setText(tpl.bodyText);
  };

  const filteredMentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return mentionCandidates
      .filter(
        (m) =>
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.handle.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [mentionCandidates, mentionQuery]);

  const insertMention = (candidate: InboxMentionCandidate) => {
    const replaced = text.replace(/@([a-zA-Z0-9._-]*)$/, `@${candidate.handle} `);
    setText(replaced);
    setMentionQuery(null);
  };

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !attachment && !selectedMetaTpl) return;

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    onTypingChange?.(false);
    setMentionQuery(null);

    if (whisperMode) {
      if (!text.trim()) return;
      await onSend(text.trim(), {
        isInternal: true,
        via: 'inbox',
        logToTimeline: true,
      });
    } else if (selectedMetaTpl) {
      let renderedPreview = selectedMetaTpl.bodyText;
      metaParams.forEach((val, idx) => {
        renderedPreview = renderedPreview.replace(
          new RegExp(`\\{\\{\\s*${idx + 1}\\s*\\}\\}`, 'g'),
          val || `{{${idx + 1}}}`,
        );
      });
      await onSend(renderedPreview, {
        sendMode: 'meta_template',
        metaTemplate: {
          name: selectedMetaTpl.name,
          languageCode: selectedMetaTpl.language || 'en',
          bodyParams: metaParams,
        },
        attachment: attachment || undefined,
        via: 'inbox',
        logToTimeline: true,
      });
    } else {
      await onSend(text.trim(), {
        isAiDrafted: usedAi,
        templateId: selectedTemplateId || undefined,
        attachment: attachment || undefined,
        via: 'inbox',
        logToTimeline: true,
      });
    }

    setText('');
    setUsedAi(false);
    setSelectedTemplateId('');
    setAttachment(null);
    setSelectedMetaTpl(null);
    setMetaParams([]);
  };

  const applyAiDraft = (draft: string) => {
    setText(renderWhatsAppTemplate(draft, variableContext));
    setUsedAi(true);
    setSelectedTemplateId('');
    setSelectedMetaTpl(null);
  };

  const applyTemplate = (tpl: WhatsAppTemplate) => {
    setText(renderWhatsAppTemplate(tpl.body, variableContext));
    setUsedAi(false);
    setSelectedTemplateId(tpl.id);
    setSelectedMetaTpl(null);
  };

  const metaLive = Boolean(waCloudConfig?.enabled && waCloudConfig?.configured);

  return (
    <div className="p-3 sm:p-4 bg-white dark:bg-[#0D1628] border-t border-slate-200/80 dark:border-white/10 space-y-2.5 sm:space-y-3">
      {/* SetuAI Suggested Reply Banner */}
      {aiSuggestedReply && (
        <div className="p-3 rounded-2xl bg-brand-light/80 dark:bg-indigo-950/60 border border-brand-blue/25 dark:border-indigo-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2 text-xs text-brand-navy dark:text-slate-100">
            <Sparkles className="w-4 h-4 text-brand-blue dark:text-indigo-300 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-brand-blue dark:text-indigo-300">
                SetuAI Draft:{' '}
              </span>
              <span>{aiSuggestedReply}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 max-w-full">
            {onGenerateAiDraft && (
              <button
                type="button"
                disabled={isGeneratingAi}
                onClick={() =>
                  void onGenerateAiDraft({ language: aiLang, tone: 'helpful' })
                }
                className="px-2.5 py-1.5 rounded-xl border border-brand-blue/30 bg-white/80 dark:bg-white/10 text-brand-blue dark:text-indigo-200 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-white disabled:opacity-50"
                title="Regenerate AI Draft"
              >
                {isGeneratingAi ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3" />
                )}
                <span>Regenerate · 1 Coin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => applyAiDraft(aiSuggestedReply)}
              className="px-3 py-1.5 rounded-xl bg-brand-blue text-white text-[11px] font-bold whitespace-nowrap hover:bg-brand-navy transition-colors"
            >
              Use AI Reply
            </button>
          </div>
        </div>
      )}

      {/* Dynamic Workspace Templates + Meta Templates + Manage Link */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full xl:flex-1 min-w-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {templatesLoading && activeTemplates.length === 0 ? (
            <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" /> Loading templates...
            </span>
          ) : (
            activeTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className={`text-[11px] font-semibold px-3 py-1.5 rounded-full border whitespace-nowrap transition-colors ${
                  selectedTemplateId === tpl.id
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-100 text-slate-700 border-slate-200/80 hover:bg-brand-light hover:text-brand-blue dark:bg-[#14223D] dark:text-slate-200 dark:border-white/10 dark:hover:bg-brand-blue/25 dark:hover:text-sky-300'
                }`}
                title={tpl.body}
              >
                {tpl.name}
              </button>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 max-w-full">
          {metaTemplates.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMetaPickerOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap"
              >
                Meta Approved ({metaTemplates.length})
              </button>
              {metaPickerOpen && (
                <div className="absolute right-0 bottom-full mb-2 w-72 max-h-60 overflow-y-auto rounded-2xl bg-white dark:bg-[#111D33] border border-slate-200 dark:border-white/15 shadow-xl p-2 z-30 space-y-1">
                  {metaTemplates.map((mt) => (
                    <button
                      key={`${mt.name}-${mt.language}`}
                      type="button"
                      onClick={() => handleSelectMetaTemplate(mt)}
                      className="w-full text-left p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-white/10"
                    >
                      <div className="flex items-center justify-between gap-1 text-xs font-bold text-brand-navy dark:text-white">
                        <span className="truncate">{mt.name}</span>
                        <span className="text-[10px] text-emerald-600">
                          {mt.language}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {mt.bodyText}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {onGenerateAiDraft && (
            <div className="inline-flex items-center rounded-xl border border-brand-blue/25 bg-brand-blue/5 dark:bg-brand-sky/10 overflow-hidden">
              <select
                value={aiLang}
                onChange={(e) =>
                  setAiLang(e.target.value as 'hinglish' | 'english' | 'hindi')
                }
                aria-label="AI Draft Language"
                className="bg-transparent pl-2 pr-1 py-1.5 text-[11px] font-semibold text-brand-navy dark:text-slate-200 outline-none cursor-pointer"
              >
                <option value="hinglish" className="text-slate-900">Hinglish</option>
                <option value="english" className="text-slate-900">English</option>
                <option value="hindi" className="text-slate-900">Hindi</option>
              </select>
              <button
                type="button"
                disabled={isGeneratingAi || isSending}
                onClick={() =>
                  void onGenerateAiDraft({ language: aiLang, tone: 'helpful' })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-brand-blue dark:text-brand-sky hover:bg-brand-blue/10 disabled:opacity-60 whitespace-nowrap border-l border-brand-blue/20"
              >
                {isGeneratingAi ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Draft with AI
              </button>
            </div>
          )}
          {onOpenVoiceToQuote && (
            <button
              type="button"
              onClick={onOpenVoiceToQuote}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-500/35 bg-indigo-50 dark:bg-indigo-500/15 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 whitespace-nowrap"
              title="Record/Transcribe Hinglish Voice Note & Match SKUs to Quote"
            >
              <Mic className="w-3.5 h-3.5" /> Voice-to-Quote
            </button>
          )}
          {onOpenCartBuilder && (
            <button
              type="button"
              onClick={onOpenCartBuilder}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/15 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 whitespace-nowrap"
            >
              <ShoppingCart className="w-3.5 h-3.5" /> Catalog Cart &amp; UPI QR
            </button>
          )}
          <button
            type="button"
            onClick={onOpenTemplateManager}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 text-[11px] font-bold text-brand-blue hover:bg-brand-light dark:hover:bg-white/10 whitespace-nowrap"
          >
            <Settings2 className="w-3.5 h-3.5" /> Manage Templates
          </button>
        </div>
      </div>

      {/* Selected Approved Meta Template Parameter Inputs */}
      {selectedMetaTpl && (
        <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-200">
            <span>
              Sending Approved Meta Template: <code>{selectedMetaTpl.name}</code> ({selectedMetaTpl.language})
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedMetaTpl(null);
                setMetaParams([]);
              }}
              className="text-slate-400 hover:text-rose-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {selectedMetaTpl.parameterCount > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {metaParams.map((val, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={val}
                  onChange={(e) => {
                    const next = [...metaParams];
                    next[idx] = e.target.value;
                    setMetaParams(next);
                  }}
                  placeholder={`Variable {{${idx + 1}}}`}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#111D33] border border-emerald-200 dark:border-white/15 text-xs text-brand-navy dark:text-white"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selected Attachment Preview */}
      {(attachment || attachError) && (
        <div className="flex flex-wrap items-center gap-2">
          {attachment && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 text-xs font-semibold text-brand-navy dark:text-slate-100">
              {attachment.type === 'image' ? (
                <ImageIcon className="w-3.5 h-3.5 text-brand-blue" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-brand-blue" />
              )}
              <span className="truncate max-w-[220px]">{attachment.filename}</span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="text-slate-400 hover:text-rose-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {attachError && (
            <span className="text-xs font-semibold text-rose-600">{attachError}</span>
          )}
        </div>
      )}

      {/* Composer Mode Toggle + @mention Teammate Picker */}
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-white/10 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => {
              setWhisperMode(false);
              setMentionQuery(null);
            }}
            className={`px-2.5 py-1 rounded-lg transition-colors ${
              !whisperMode
                ? 'bg-white dark:bg-[#152440] text-brand-navy dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-300 hover:text-brand-navy'
            }`}
          >
            Reply to Buyer
          </button>
          <button
            type="button"
            onClick={() => {
              setWhisperMode(true);
              setSelectedMetaTpl(null);
              setAttachment(null);
              onTypingChange?.(false);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg transition-colors ${
              whisperMode
                ? 'bg-amber-500 text-white shadow-xs'
                : 'text-amber-700 dark:text-amber-300 hover:bg-amber-500/10'
            }`}
          >
            <Lock className="w-3 h-3" />
            <span>Internal Whisper (@mention)</span>
          </button>
        </div>
        {whisperMode && (
          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            Team-only note — invisible to buyer. Type <code className="font-bold">@</code> to notify a teammate.
          </span>
        )}

        {whisperMode && filteredMentionCandidates.length > 0 && (
          <div className="absolute left-0 bottom-full mb-2 w-72 rounded-2xl bg-white dark:bg-[#111D33] border border-amber-300 dark:border-amber-500/40 shadow-xl p-1.5 z-40">
            <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Mention Teammate
            </div>
            {filteredMentionCandidates.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => insertMention(c)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left text-xs hover:bg-amber-50 dark:hover:bg-amber-500/15 transition-colors"
              >
                <span className="font-bold text-brand-navy dark:text-white truncate">
                  {c.name}
                </span>
                <span className="text-[10px] font-mono text-amber-700 dark:text-amber-300 shrink-0">
                  @{c.handle}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Input Row */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 sm:gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,image/*,audio/*,.ogg,.mp3,.wav,.m4a,.webm"
          onChange={handleFileChange}
          className="hidden"
        />
        {!whisperMode && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach PDF or Image"
            className="p-2.5 sm:p-3 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#111D33] text-slate-600 dark:text-slate-300 hover:text-brand-blue hover:border-brand-blue transition-colors shrink-0"
          >
            <Paperclip className="w-4 h-4" />
          </button>
        )}

        <input
          type="text"
          value={text}
          readOnly={!whisperMode && Boolean(selectedMetaTpl)}
          onChange={(e) => {
            const val = e.target.value;
            setText(val);
            if (!val) setSelectedTemplateId('');

            if (whisperMode) {
              const mentionMatch = val.match(/@([a-zA-Z0-9._-]*)$/);
              setMentionQuery(mentionMatch ? mentionMatch[1] : null);
            } else {
              setMentionQuery(null);
              if (onTypingChange) {
                onTypingChange(Boolean(val.trim()));
                if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
                if (val.trim()) {
                  typingTimerRef.current = setTimeout(() => {
                    onTypingChange(false);
                  }, 2500);
                }
              }
            }
          }}
          placeholder={
            whisperMode
              ? 'Write internal team whisper... use @name to tag a colleague'
              : attachment
                ? 'Add optional caption for PDF / image...'
                : 'Type a WhatsApp reply or pick a template above...'
          }
          className={`min-w-0 flex-1 px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm focus:outline-none ${
            whisperMode
              ? 'bg-amber-50/80 border border-amber-300 text-amber-950 placeholder:text-amber-700/60 dark:bg-amber-950/30 dark:border-amber-500/40 dark:text-amber-100 focus:border-amber-500'
              : 'bg-slate-50 border border-slate-200 text-brand-navy dark:bg-[#111D33] dark:border-white/15 dark:text-white focus:bg-white dark:focus:bg-[#152440] focus:border-brand-blue'
          }`}
        />
        <button
          type="submit"
          disabled={
            isSending ||
            (whisperMode
              ? !text.trim()
              : !text.trim() && !attachment && !selectedMetaTpl)
          }
          className={`px-3.5 sm:px-6 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 sm:gap-2 disabled:opacity-50 shrink-0 whitespace-nowrap ${
            whisperMode
              ? 'bg-amber-600 hover:bg-amber-700 shadow-sm'
              : 'btn-primary-brand'
          }`}
        >
          {isSending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : whisperMode ? (
            <Lock className="w-4 h-4" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          <span className="hidden sm:inline">
            {whisperMode
              ? 'Post Whisper'
              : selectedMetaTpl
                ? 'Send Template'
                : 'Send'}
          </span>
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          {metaLive ? (
            <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              {waCloudConfig?.connectionMode === 'leadsetu_managed'
                ? `DialMint WhatsApp Gateway (${waCloudConfig?.verifiedPhoneNumber || waCloudConfig?.managedDisplayNumber || 'Live'})`
                : `WhatsApp Business Live (${waCloudConfig?.verifiedPhoneNumber || waCloudConfig?.phoneNumberId})`}
            </span>
          ) : (
            <span className="text-slate-400">
              CRM + <code>wa.me</code> fallback mode ·{' '}
              <Link
                href="/settings/integrations"
                className="text-brand-blue font-bold hover:underline"
              >
                Connect WhatsApp (1-Click) →
              </Link>
            </span>
          )}
        </div>

        {conversation.linkedEntityType && (
          <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
            <Link2 className="w-3.5 h-3.5" />
            <span>
              Auto-logging to {conversation.linkedEntityType} timeline
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
