'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { apiClient, getErrorMessage } from '@/lib/api-client';
import { useAuthStore } from '@/store/auth.store';
import {
  fetchMetaApprovedTemplatesApi,
  fetchMentionCandidatesApi,
  fetchWhatsAppCloudConfigApi,
  fetchAiAgentConfigApi,
  generateInboxAiAssistApi,
  linkConversationEntityApi,
  markConversationReadApi,
  sendInboxMessageApi,
  simulateInboundMessageApi,
  toggleConversationAutopilotApi,
  transcribeInboxAudioMessageApi,
} from '@/lib/inbox-api';
import type {
  AiSalesAgentPolicy,
  ChatAttachment,
  Conversation,
  InboxMentionCandidate,
  InboxPresenceViewer,
  LinkedCrmEntityType,
  MetaApprovedTemplate,
  WhatsAppCloudConfig,
} from '@/types/contracts';

export function useInbox(initialThreadId?: string | null) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialThreadId || null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [channelFilter, setChannelFilter] = useState<
    'all' | 'whatsapp' | 'instagram' | 'indiamart'
  >('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const hasLoadedOnceRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const [isSending, setIsSending] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waCloudConfig, setWaCloudConfig] = useState<WhatsAppCloudConfig | null>(
    null,
  );
  const [metaTemplates, setMetaTemplates] = useState<MetaApprovedTemplate[]>([]);
  const [aiAgentPolicy, setAiAgentPolicy] = useState<AiSalesAgentPolicy | null>(null);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [mentionCandidates, setMentionCandidates] = useState<
    InboxMentionCandidate[]
  >([]);
  const [threadPresenceById, setThreadPresenceById] = useState<
    Record<string, InboxPresenceViewer[]>
  >({});
  const [transcribingMessageId, setTranscribingMessageId] = useState<
    string | null
  >(null);
  const socketRef = useRef<Socket | null>(null);
  const accessToken = useAuthStore((s) => s.accessToken);
  const currentUserId = useAuthStore((s) => s.user?.id || '');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchConversations = useCallback(
    async (silent = false) => {
      const seq = ++fetchSeqRef.current;
      const showInitialLoader = !silent && !hasLoadedOnceRef.current;
      if (showInitialLoader) {
        setIsLoading(true);
        setError(null);
      }
      try {
        const { data } = await apiClient.get<{ data: Conversation[] }>('/inbox', {
          params: {
            status: statusFilter,
            channel: channelFilter,
            search: debouncedSearch,
          },
        });
        if (seq !== fetchSeqRef.current) return;
        const list = data.data || [];
        hasLoadedOnceRef.current = true;
        setConversations(list);
        if (initialThreadId && list.some((c) => c.id === initialThreadId)) {
          setActiveId(initialThreadId);
        } else if (list.length > 0) {
          setActiveId((prev) => prev || list[0].id);
        }
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        if (showInitialLoader) setError(getErrorMessage(err));
      } finally {
        if (seq === fetchSeqRef.current && showInitialLoader) {
          setIsLoading(false);
        }
      }
    },
    [statusFilter, channelFilter, debouncedSearch, initialThreadId],
  );

  useEffect(() => {
    void fetchConversations(false);
  }, [fetchConversations]);

  useEffect(() => {
    let active = true;
    fetchWhatsAppCloudConfigApi()
      .then((cfg) => {
        if (!active) return;
        setWaCloudConfig(cfg);
        if (cfg.configured && cfg.wabaId) {
          fetchMetaApprovedTemplatesApi()
            .then((tplRes) => {
              if (active) setMetaTemplates(tplRes.data || []);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    fetchAiAgentConfigApi()
      .then((policy) => {
        if (active) setAiAgentPolicy(policy);
      })
      .catch(() => {});
    fetchMentionCandidatesApi()
      .then((rows) => {
        if (active) setMentionCandidates(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Real-time Socket.IO WebSocket push for instant WhatsApp replies & blue ticks
  useEffect(() => {
    if (!accessToken || typeof window === 'undefined') return;
    const apiBase =
      process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000/v1';
    const socketOrigin = apiBase.replace(/\/v1\/?$/, '');
    const socket = io(`${socketOrigin}/inbox`, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setIsLiveConnected(true);
    });

    socket.on('disconnect', () => {
      setIsLiveConnected(false);
    });

    socket.on(
      'inbox:thread_presence',
      (payload: {
        conversationId?: string;
        viewers?: InboxPresenceViewer[];
      }) => {
        if (!payload?.conversationId) return;
        setThreadPresenceById((prev) => ({
          ...prev,
          [payload.conversationId!]: Array.isArray(payload.viewers)
            ? payload.viewers
            : [],
        }));
      },
    );

    socket.on(
      'inbox:conversation_updated',
      (payload: {
        eventType?: string;
        conversation?: Conversation;
      }) => {
        const updated = payload?.conversation;
        if (!updated?.id) return;
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === updated.id);
          if (!exists) {
            return [updated, ...prev];
          }
          const next = prev.map((c) => (c.id === updated.id ? updated : c));
          if (
            payload.eventType === 'message.inbound' ||
            payload.eventType === 'message.outbound'
          ) {
            const others = next.filter((c) => c.id !== updated.id);
            return [updated, ...others];
          }
          return next;
        });
      },
    );

    return () => {
      socketRef.current = null;
      socket.disconnect();
      setIsLiveConnected(false);
    };
  }, [accessToken]);

  // Fallback silent poll every 15s
  useEffect(() => {
    const timer = setInterval(() => {
      void fetchConversations(true);
    }, 15000);
    return () => clearInterval(timer);
  }, [fetchConversations]);

  useEffect(() => {
    if (
      initialThreadId &&
      conversations.some((c) => c.id === initialThreadId)
    ) {
      setActiveId(initialThreadId);
    }
  }, [initialThreadId, conversations]);

  const activeConversation =
    conversations.find((c) => c.id === activeId) || conversations[0] || null;

  const activeConversationId = activeConversation?.id || '';

  // Join / leave active thread room on Socket.IO for live teammate collision detection
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !isLiveConnected || !activeConversationId) return;
    socket.emit('inbox:join_thread', { conversationId: activeConversationId });
    return () => {
      socket.emit('inbox:leave_thread', { conversationId: activeConversationId });
    };
  }, [isLiveConnected, activeConversationId]);

  const emitTyping = useCallback(
    (isTyping: boolean) => {
      const socket = socketRef.current;
      if (!socket || !isLiveConnected || !activeConversationId) return;
      socket.emit('inbox:typing', {
        conversationId: activeConversationId,
        isTyping,
      });
    },
    [isLiveConnected, activeConversationId],
  );

  const activeOtherViewers = (
    (activeConversationId && threadPresenceById[activeConversationId]) ||
    []
  ).filter((v) => !currentUserId || v.userId !== currentUserId);

  const selectConversation = useCallback(
    (id: string) => {
      setActiveId(id);
      const target = conversations.find((c) => c.id === id);
      if (target && (target.unreadCount || 0) > 0) {
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)),
        );
        void markConversationReadApi(id).catch(() => {});
      }
    },
    [conversations],
  );

  const sendMessage = useCallback(
    async (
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
    ) => {
      if (!activeConversation) return;
      setIsSending(true);
      try {
        const updated = await sendInboxMessageApi(activeConversation.id, {
          content,
          isAiDrafted: opts?.isAiDrafted,
          isInternal: opts?.isInternal,
          templateId: opts?.templateId,
          via: opts?.via,
          logToTimeline: opts?.logToTimeline,
          sendMode: opts?.sendMode,
          metaTemplate: opts?.metaTemplate,
          attachment: opts?.attachment,
        });
        setConversations((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c)),
        );
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setIsSending(false);
      }
    },
    [activeConversation],
  );

  const transcribeMessageAudio = useCallback(
    async (conversationId: string, messageId: string) => {
      setTranscribingMessageId(messageId);
      setError(null);
      try {
        const updated = await transcribeInboxAudioMessageApi(
          conversationId,
          messageId,
        );
        setConversations((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c)),
        );
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setTranscribingMessageId(null);
      }
    },
    [],
  );

  const toggleStatus = useCallback(
    async (id: string, nextStatus: 'open' | 'resolved') => {
      const { data } = await apiClient.patch<Conversation>(`/inbox/${id}`, {
        status: nextStatus,
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === data.id ? data : c)),
      );
    },
    [],
  );

  const linkEntity = useCallback(
    async (
      id: string,
      linkedEntityType: LinkedCrmEntityType,
      linkedEntityId?: string,
    ) => {
      const updated = await linkConversationEntityApi(id, {
        linkedEntityType,
        linkedEntityId,
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
    },
    [],
  );

  const generateAiAssist = useCallback(
    async (
      id: string,
      opts?: {
        mode?: 'both' | 'reply' | 'summary';
        language?: 'hinglish' | 'english' | 'hindi';
        tone?: 'helpful' | 'closing' | 'followup';
        customInstruction?: string;
      },
    ) => {
      setIsGeneratingAi(true);
      setError(null);
      try {
        const res = await generateInboxAiAssistApi(id, opts);
        if (res?.conversation) {
          setConversations((prev) =>
            prev.map((c) => (c.id === res.conversation.id ? res.conversation : c)),
          );
        }
        return res;
      } catch (err) {
        setError(getErrorMessage(err));
        return null;
      } finally {
        setIsGeneratingAi(false);
      }
    },
    [],
  );

  const toggleAutopilot = useCallback(
    async (id: string, paused: boolean) => {
      const updated = await toggleConversationAutopilotApi(id, paused);
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
      return updated;
    },
    [],
  );

  const simulateInbound = useCallback(
    async (id: string, message: string) => {
      const updated = await simulateInboundMessageApi(id, message);
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
      return updated;
    },
    [],
  );

  const upsertAndSelectConversation = useCallback((conv: Conversation) => {
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === conv.id);
      if (exists) {
        return prev.map((c) => (c.id === conv.id ? conv : c));
      }
      return [conv, ...prev];
    });
    setActiveId(conv.id);
  }, []);

  return {
    conversations,
    activeConversation,
    activeId,
    setActiveId: selectConversation,
    statusFilter,
    setStatusFilter,
    channelFilter,
    setChannelFilter,
    search,
    setSearch,
    isLoading,
    isSending,
    isGeneratingAi,
    isLiveConnected,
    error,
    waCloudConfig,
    metaTemplates,
    aiAgentPolicy,
    setAiAgentPolicy,
    mentionCandidates,
    activeOtherViewers,
    transcribingMessageId,
    emitTyping,
    sendMessage,
    transcribeMessageAudio,
    generateAiAssist,
    toggleStatus,
    toggleAutopilot,
    simulateInbound,
    linkEntity,
    upsertAndSelectConversation,
    refetch: () => fetchConversations(false),
  };
}
