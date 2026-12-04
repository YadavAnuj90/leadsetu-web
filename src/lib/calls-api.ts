import axios from 'axios';
import { apiClient } from '@/lib/api-client';
import type {
  AgentPresenceStatus,
  CallHistoryEntry,
  CallIcePath,
} from '@/store/call-ui.store';

export interface IceServerResponse {
  iceServers: RTCIceServer[];
  iceTransportPolicy: RTCIceTransportPolicy;
  turnConfigured: boolean;
  ttlSeconds: number;
}

export interface TenantPresenceMember {
  userId: string;
  name: string;
  role: string;
  userCode: string;
  territory: string;
  status: AgentPresenceStatus;
  inCall: boolean;
}

export interface CallHistoryStats {
  total: number;
  answered: number;
  missed: number;
  avgDurationSec: number;
  pendingCallbacks?: number;
}

export interface CallTelemetryPayload {
  icePath: CallIcePath;
  turnUsed: boolean;
  localCandidateType?: string;
  remoteCandidateType?: string;
  relayProtocol?: string;
  rttMs?: number;
  jitterMs?: number;
  packetsLost?: number;
  bytesSent?: number;
  bytesReceived?: number;
  iceConnectionState?: string;
  iceFailureReason?: string;
}

export async function fetchIceServersApi(): Promise<IceServerResponse> {
  const { data } = await apiClient.get<IceServerResponse>('/calls/ice-servers');
  return data;
}

export async function fetchCallsPresenceApi(): Promise<{
  data: TenantPresenceMember[];
  selfStatus: AgentPresenceStatus;
}> {
  const { data } = await apiClient.get<{
    data: TenantPresenceMember[];
    selfStatus: AgentPresenceStatus;
  }>('/calls/presence');
  return data;
}

export async function fetchCallHistoryApi(params?: {
  filter?: string;
  limit?: number;
  scope?: string;
}): Promise<{
  data: CallHistoryEntry[];
  stats: CallHistoryStats;
}> {
  const { data } = await apiClient.get<{
    data: CallHistoryEntry[];
    stats: CallHistoryStats;
  }>('/calls/history', { params });
  return data;
}

export async function postCallTelemetryApi(
  callId: string,
  payload: CallTelemetryPayload,
): Promise<void> {
  await apiClient.post(`/calls/${callId}/telemetry`, payload);
}

export interface CallAnalyticsRecentRow {
  id: string;
  tenantId: string;
  callerName: string;
  calleeName: string;
  status: string;
  durationSeconds: number;
  setupTimeMs: number;
  startedAt: string;
  endReason: string;
  connection: {
    icePath: CallIcePath;
    turnUsed: boolean;
    relayProtocol: string;
    rttMs: number;
    maxRttMs: number;
    packetsLost: number;
    bytesSent: number;
    bytesReceived: number;
    iceFailureReason: string;
  };
}

export interface TenantCallAggregateRow {
  tenantId: string;
  tenantName: string;
  accountId: string;
  totalCalls: number;
  connectedCalls: number;
  failedCalls: number;
  turnRelayCalls: number;
  turnUsagePct: number;
  avgRttMs: number;
  estimatedRelayBytes: number;
}

export interface AnonymizedCallTelemetryRow {
  id: string;
  callRef: string;
  tenantId: string;
  tenantName: string;
  accountId: string;
  callerRef: string;
  calleeRef: string;
  status: string;
  setupTimeMs: number;
  endReason: string;
  connection: {
    icePath: CallIcePath;
    turnUsed: boolean;
    relayProtocol: string;
    rttMs: number;
    maxRttMs: number;
    packetsLost: number;
    iceFailureReason: string;
  };
}

export interface CallAnalyticsResponse {
  scope?: 'workspace' | 'platform';
  privacyRedacted?: boolean;
  totalCalls: number;
  connectedCalls: number;
  directP2pCalls: number;
  failedCalls: number;
  missedOrRejectedCalls: number;
  successRatePct: number;
  avgSetupTimeMs: number;
  turnRelayCalls: number;
  turnUsagePct: number;
  avgRttMs: number;
  estimatedRelayBytes: number;
  protocolBreakdown: {
    direct: number;
    udp: number;
    tcp: number;
    tls: number;
    otherRelay: number;
  };
  tenantAggregates?: TenantCallAggregateRow[];
  anonymizedCalls?: AnonymizedCallTelemetryRow[];
  recentCalls: CallAnalyticsRecentRow[];
}

export interface CallTelemetrySampleRecord {
  id: string;
  sampledAt: string;
  reporterUserId: string;
  icePath: CallIcePath;
  turnUsed: boolean;
  localCandidateType: string;
  remoteCandidateType: string;
  relayProtocol: string;
  rttMs: number;
  jitterMs: number;
  packetsLost: number;
  bytesSent: number;
  bytesReceived: number;
  iceConnectionState: string;
}

export interface UserCallAnalyticsItem {
  userId: string;
  name: string;
  role: string;
  userCode: string;
  territory: string;
  totalCalls: number;
  answeredCalls: number;
  missedCalls: number;
  outgoingCalls: number;
  incomingCalls: number;
  totalDurationSeconds: number;
  answerRatePct: number;
  todayDials?: number;
  todayConnected?: number;
  todayTalkSeconds?: number;
  todayConnectRatePct?: number;
  dispositionBreakdown?: Record<string, number>;
}

export interface UserCallAnalyticsResponse {
  isAdminView: boolean;
  myStats: UserCallAnalyticsItem | null;
  users: UserCallAnalyticsItem[];
}

export async function fetchUserCallAnalyticsApi(): Promise<UserCallAnalyticsResponse> {
  const { data } = await apiClient.get<UserCallAnalyticsResponse>(
    '/calls/user-analytics',
  );
  return data;
}

export async function fetchCallAnalyticsApi(
  scope: 'workspace' | 'platform' = 'platform',
): Promise<CallAnalyticsResponse> {
  const { data } = await apiClient.get<CallAnalyticsResponse>(
    '/calls/analytics',
    { params: { scope } },
  );
  return data;
}

export async function fetchCallTelemetryApi(
  callId: string,
  supportReason?: string,
): Promise<{
  call: CallAnalyticsRecentRow;
  samples: CallTelemetrySampleRecord[];
}> {
  const { data } = await apiClient.get<{
    call: CallAnalyticsRecentRow;
    samples: CallTelemetrySampleRecord[];
  }>(`/calls/${callId}/telemetry`, {
    params: supportReason ? { supportReason } : undefined,
  });
  return data;
}

export interface CallSupportRevealResponse {
  callId: string;
  callRef: string;
  tenantName: string;
  accountId: string;
  callerName: string;
  calleeName: string;
  startedAt: string;
  durationSeconds: number;
  status: string;
  setupTimeMs: number;
  supportReason: string;
  connection: CallAnalyticsRecentRow['connection'];
  samples: CallTelemetrySampleRecord[];
}

export async function requestCallSupportRevealApi(
  callId: string,
  reason: string,
): Promise<CallSupportRevealResponse> {
  const { data } = await apiClient.post<CallSupportRevealResponse>(
    `/calls/${callId}/support-access`,
    { reason },
  );
  return data;
}

export interface CrmLinkableEntity {
  id: string;
  type: 'lead' | 'deal' | 'ticket' | 'contact';
  label: string;
  sublabel: string;
  phone: string;
  company: string;
  ownerId: string;
}

export interface SaveCallDispositionPayload {
  linkedEntityType?: '' | 'lead' | 'deal' | 'ticket' | 'contact';
  linkedEntityId?: string;
  outcomeTag?: string;
  notes?: string;
  createFollowUpTask?: boolean;
  taskTitle?: string;
  taskDueDate?: string;
  taskPriority?: 'high' | 'medium' | 'low';
  taskCategory?: 'call' | 'whatsapp' | 'meeting' | 'quote' | 'followup';
}

export interface LogSimCallPayload extends SaveCallDispositionPayload {
  contactName?: string;
  customerPhone?: string;
  status?: 'completed' | 'missed' | 'rejected';
  durationSeconds?: number;
}

export interface ShareCallLinkResponse {
  token: string;
  urlPath: string;
  agent: {
    userId: string;
    name: string;
    role: string;
    userCode: string;
  };
  companyName: string;
  entityType: '' | 'lead' | 'deal' | 'ticket';
  entityId: string;
  entityLabel: string;
  customerName: string;
  customerPhone: string;
  expiresInDays: number;
}

export interface PublicCallLinkInfo {
  valid: boolean;
  companyName: string;
  companyLogoUrl: string;
  agent: {
    name: string;
    role: string;
    territory: string;
    status: AgentPresenceStatus;
  };
  context: {
    entityType: '' | 'lead' | 'deal' | 'ticket';
    entityLabel: string;
    customerName: string;
    customerPhone: string;
  };
  iceServers: RTCIceServer[];
  iceTransportPolicy: RTCIceTransportPolicy;
}

export async function fetchCallCrmEntitiesApi(q?: string): Promise<{
  leads: CrmLinkableEntity[];
  deals: CrmLinkableEntity[];
  tickets: CrmLinkableEntity[];
  contacts: CrmLinkableEntity[];
}> {
  const { data } = await apiClient.get<{
    leads: CrmLinkableEntity[];
    deals: CrmLinkableEntity[];
    tickets: CrmLinkableEntity[];
    contacts: CrmLinkableEntity[];
  }>('/calls/crm-entities', { params: q ? { q } : undefined });
  return {
    leads: data.leads || [],
    deals: data.deals || [],
    tickets: data.tickets || [],
    contacts: data.contacts || [],
  };
}

export async function saveCallDispositionApi(
  callId: string,
  payload: SaveCallDispositionPayload,
): Promise<{
  call: CallHistoryEntry;
  followUpTaskId: string;
}> {
  const { data } = await apiClient.post<{
    call: CallHistoryEntry;
    followUpTaskId: string;
  }>(`/calls/${callId}/disposition`, payload);
  return data;
}

export async function createCallShareLinkApi(payload: {
  entityType?: '' | 'lead' | 'deal' | 'ticket';
  entityId?: string;
  expiresInDays?: number;
}): Promise<ShareCallLinkResponse> {
  const { data } = await apiClient.post<ShareCallLinkResponse>(
    '/calls/share-link',
    payload,
  );
  return data;
}

export async function fetchPublicCallLinkInfoApi(
  token: string,
): Promise<PublicCallLinkInfo> {
  const { data } = await axios.get<PublicCallLinkInfo>(
    `/api/calls/public/link/${encodeURIComponent(token)}`,
  );
  return data;
}

export async function submitPublicCallCallbackApi(
  token: string,
  payload: {
    customerName: string;
    customerPhone: string;
    preferredTime?: string;
    message?: string;
  },
): Promise<{ ok: boolean; message: string; followUpTaskId: string }> {
  const { data } = await axios.post<{
    ok: boolean;
    message: string;
    followUpTaskId: string;
  }>(`/api/calls/public/link/${encodeURIComponent(token)}/callback`, payload);
  return data;
}

export async function resolveCallCallbackApi(
  callId: string,
  resolved?: boolean,
): Promise<{ call: CallHistoryEntry }> {
  const { data } = await apiClient.post<{ call: CallHistoryEntry }>(
    `/calls/${callId}/resolve-callback`,
    resolved === undefined ? {} : { resolved },
  );
  return data;
}

export async function uploadCallRecordingApi(
  callId: string,
  payload: { audioDataUrl: string; durationSeconds?: number },
): Promise<{ call: CallHistoryEntry; recordingUrl: string }> {
  const { data } = await apiClient.post<{
    call: CallHistoryEntry;
    recordingUrl: string;
  }>(`/calls/${callId}/recording`, payload);
  return data;
}

export async function logSimCallApi(payload: LogSimCallPayload): Promise<{
  call: CallHistoryEntry;
  followUpTaskId: string;
}> {
  const { data } = await apiClient.post<{
    call: CallHistoryEntry;
    followUpTaskId: string;
  }>('/calls/sim-log', payload);
  return data;
}

export type PowerDialDisposition =
  | 'rnr'
  | 'busy'
  | 'callback'
  | 'interested'
  | 'not_interested'
  | 'dnd';

export interface PowerQueueLeadItem {
  id: string;
  name: string;
  company: string;
  accountKind: 'business' | 'consumer';
  phone: string;
  email: string;
  city: string;
  source: string;
  status: string;
  estimatedValue: number;
  aiScore: number;
  aiLabel: 'Hot' | 'Warm' | 'Cold';
  aiNextAction: string;
  notes: string;
  rnrRetryCount: number;
  nextCallRetryAt: string;
  lastCalledAt: string;
  lastCallOutcome: string;
  isDueNow: boolean;
  queueBucket: 'due_retry' | 'fresh' | 'scheduled_later';
  whatsappCallPermitted?: boolean;
  whatsappPermissionStatus?: string;
  lockedByMe?: boolean;
}

export interface PowerQueueResponse {
  data: PowerQueueLeadItem[];
  stats: {
    queueTotal: number;
    dueNowCount: number;
    freshCount: number;
    rnrRetryPendingCount: number;
    dndCount: number;
    completedTodayCount: number;
    connectedTodayCount?: number;
    todayTalkSeconds?: number;
    todayConnectRatePct?: number;
    lockedByOthersCount?: number;
    blacklistCount?: number;
  };
  guardrailStatus?: {
    blacklistCount: number;
    scheduleEnabled: boolean;
    dialingAllowedNow: boolean;
    code: 'ALLOWED' | 'OUTSIDE_HOURS' | 'NON_WORKING_DAY' | 'HOLIDAY';
    reason: string;
    istTime: string;
  };
}

export interface PowerDialOutcomePayload {
  leadId: string;
  disposition: PowerDialDisposition;
  durationSeconds?: number;
  notes?: string;
  callbackAt?: string;
  sendWhatsAppOnRnr?: boolean;
  callChannel?: 'sim_mobile' | 'whatsapp_voice' | 'cloud_telephony';
}

export interface PowerDialOutcomeResponse {
  call: CallHistoryEntry;
  lead: {
    id: string;
    name: string;
    status: string;
    rnrRetryCount: number;
    nextCallRetryAt: string;
    lastCallOutcome: string;
    doNotCall: boolean;
  };
  retryAction: {
    type:
      | 'retry_1_2h'
      | 'retry_2_next_day_whatsapp'
      | 'callback_scheduled'
      | 'qualified_hot'
      | 'closed_lost'
      | 'dnd_suppressed';
    scheduledFor: string;
    whatsappSent: boolean;
    whatsappStatus: string;
    taskId: string;
  };
}

export async function fetchPowerQueueApi(params?: {
  onlyDue?: boolean;
  limit?: number;
  source?: string;
  city?: string;
  minAiScore?: number;
  bucket?: 'all' | 'due_retry' | 'fresh';
}): Promise<PowerQueueResponse> {
  const { data } = await apiClient.get<PowerQueueResponse>('/calls/power-queue', {
    params: {
      ...(params?.onlyDue !== undefined ? { onlyDue: String(params.onlyDue) } : {}),
      ...(params?.limit ? { limit: params.limit } : {}),
      ...(params?.source && params.source !== 'all' ? { source: params.source } : {}),
      ...(params?.city?.trim() ? { city: params.city.trim() } : {}),
      ...(params?.minAiScore && params.minAiScore > 0 ? { minAiScore: params.minAiScore } : {}),
      ...(params?.bucket && params.bucket !== 'all' ? { bucket: params.bucket } : {}),
    },
  });
  return data;
}

export async function claimPowerQueueLeadApi(
  leadId: string,
  ttlSeconds = 300,
): Promise<{
  claimed: boolean;
  leadId: string;
  lockedByName: string;
  expiresAt: string;
}> {
  const { data } = await apiClient.post('/calls/power-queue/claim', {
    leadId,
    ttlSeconds,
  });
  return data;
}

export async function releasePowerQueueLockApi(
  leadId?: string,
): Promise<{ released: boolean; modifiedCount: number }> {
  const { data } = await apiClient.post(
    '/calls/power-queue/release',
    leadId ? { leadId } : {},
  );
  return data;
}

export type CloudTelephonyProvider = 'exotel' | 'tata_tele' | 'twilio';

export interface CloudTelephonyConfigResponse {
  enabled: boolean;
  configured: boolean;
  provider: CloudTelephonyProvider;
  supportedProviders: Array<{
    provider: CloudTelephonyProvider;
    displayName: string;
  }>;
  accountSid: string;
  subdomain: string;
  callerId: string;
  defaultAgentPhone: string;
  apiKeyMask: string;
  apiTokenMask: string;
  webhookUrlPath: string;
  lastCallAt: string;
}

export async function fetchCloudTelephonyConfigApi(): Promise<CloudTelephonyConfigResponse> {
  const { data } = await apiClient.get<CloudTelephonyConfigResponse>(
    '/calls/telephony/config',
  );
  return data;
}

export async function updateCloudTelephonyConfigApi(payload: {
  provider: CloudTelephonyProvider;
  enabled: boolean;
  accountSid?: string;
  subdomain?: string;
  callerId?: string;
  defaultAgentPhone?: string;
  apiKey?: string;
  apiToken?: string;
}): Promise<CloudTelephonyConfigResponse> {
  const { data } = await apiClient.post<CloudTelephonyConfigResponse>(
    '/calls/telephony/config',
    payload,
  );
  return data;
}

export async function initiateBridgeDialApi(payload: {
  leadId: string;
  agentPhone?: string;
  provider?: CloudTelephonyProvider;
}): Promise<{
  callId: string;
  provider: CloudTelephonyProvider;
  providerCallSid: string;
  status: 'queued' | 'ringing' | 'failed';
}> {
  const { data } = await apiClient.post('/calls/dial-bridge', payload);
  return data;
}

export async function submitPowerDialOutcomeApi(
  payload: PowerDialOutcomePayload,
): Promise<PowerDialOutcomeResponse> {
  const { data } = await apiClient.post<PowerDialOutcomeResponse>(
    '/calls/power-dial-outcome',
    payload,
  );
  return data;
}

export interface PreCallContextBrief {
  found: boolean;
  entityType: '' | 'lead' | 'deal' | 'ticket' | 'contact';
  entityId: string;
  recordName: string;
  company: string;
  stageOrStatus: string;
  estimatedValue: number;
  aiScore: number;
  aiLabel: string;
  aiNextAction: string;
  lastWhatsApp: {
    text: string;
    direction: string;
    at: string;
    status: string;
  } | null;
  billing: {
    openQuotesCount: number;
    pendingInvoicesCount: number;
    pendingBalanceInr: number;
    latestDocNumber: string;
  };
}

export interface ActiveCallMonitorItem {
  id: string;
  status: 'ringing' | 'connecting' | 'connected';
  callChannel: 'webrtc' | 'sim_mobile';
  callerType: 'agent' | 'customer';
  callerName: string;
  callerUserCode: string;
  calleeName: string;
  calleeUserCode: string;
  customerPhone: string;
  linkedEntityType: string;
  linkedEntityId: string;
  linkedEntityLabel: string;
  startedAt: string;
  connectedAt: string | null;
  liveDurationSeconds: number;
  icePath: CallIcePath;
  turnUsed: boolean;
  rttMs: number;
}

export async function fetchPreCallContextApi(params: {
  entityType?: string;
  entityId?: string;
  phone?: string;
}): Promise<PreCallContextBrief> {
  const { data } = await apiClient.get<PreCallContextBrief>('/calls/context', {
    params,
  });
  return data;
}

export async function fetchActiveCallsMonitorApi(): Promise<{
  isAdminView: boolean;
  activeCalls: ActiveCallMonitorItem[];
}> {
  const { data } = await apiClient.get<{
    isAdminView: boolean;
    activeCalls: ActiveCallMonitorItem[];
  }>('/calls/active');
  return data;
}

export async function aiTranscribeCallApi(
  callId: string,
  options?: { customTranscript?: string; forceRefresh?: boolean },
): Promise<{ cached: boolean; call: CallHistoryEntry }> {
  const { data } = await apiClient.post<{
    cached: boolean;
    call: CallHistoryEntry;
  }>(`/calls/${callId}/ai-transcribe`, options || {});
  return data;
}

export async function createTaskFromCallAiApi(
  callId: string,
  title?: string,
): Promise<{ call: CallHistoryEntry; taskId: string }> {
  const { data } = await apiClient.post<{
    call: CallHistoryEntry;
    taskId: string;
  }>(`/calls/${callId}/ai-create-task`, title ? { title } : {});
  return data;
}

export interface CallingBlacklistEntry {
  id: string;
  phone: string;
  normalizedPhone: string;
  last10: string;
  name: string;
  reason: string;
  source: 'manual' | 'csv_import' | 'dialer_dnd' | 'campaign_opt_out';
  addedByName: string;
  createdAt: string;
}

export interface CallingHolidayEntry {
  date: string;
  name: string;
}

export interface CallingScheduleConfig {
  enabled: boolean;
  timezone: string;
  startHour: string;
  endHour: string;
  workingDays: number[];
  blockHolidays: boolean;
  applyToDialer: boolean;
  applyToCampaigns: boolean;
  holidays: CallingHolidayEntry[];
  updatedAt?: string;
  updatedByEmail?: string;
}

export interface CallingScheduleStatus {
  allowed: boolean;
  code: 'ALLOWED' | 'OUTSIDE_HOURS' | 'NON_WORKING_DAY' | 'HOLIDAY';
  reason: string;
  holidayName?: string;
  istDate: string;
  istTime: string;
  istDayOfWeek: number;
}

export async function fetchBlacklistEntriesApi(
  search?: string,
): Promise<{ total: number; data: CallingBlacklistEntry[] }> {
  const { data } = await apiClient.get<{
    total: number;
    data: CallingBlacklistEntry[];
  }>('/calls/guardrails/blacklist', {
    params: search?.trim() ? { search: search.trim() } : undefined,
  });
  return data;
}

export async function addBlacklistEntriesApi(payload: {
  phone?: string;
  name?: string;
  reason?: string;
  entries?: Array<{ phone: string; name?: string; reason?: string }>;
}): Promise<{
  addedCount: number;
  updatedCount: number;
  skippedInvalid: number;
  total: number;
}> {
  const { data } = await apiClient.post('/calls/guardrails/blacklist', payload);
  return data;
}

export async function removeBlacklistEntryApi(
  id: string,
  unblockLead = true,
): Promise<{ ok: boolean; id: string }> {
  const { data } = await apiClient.delete(`/calls/guardrails/blacklist/${id}`, {
    params: { unblockLead: unblockLead ? 'true' : 'false' },
  });
  return data;
}

export async function fetchCallingScheduleApi(): Promise<{
  schedule: CallingScheduleConfig;
  status: CallingScheduleStatus;
}> {
  const { data } = await apiClient.get('/calls/guardrails/schedule');
  return data;
}

export async function updateCallingScheduleApi(
  payload: Partial<CallingScheduleConfig>,
): Promise<{
  schedule: CallingScheduleConfig;
  status: CallingScheduleStatus;
}> {
  const { data } = await apiClient.post('/calls/guardrails/schedule', payload);
  return data;
}
