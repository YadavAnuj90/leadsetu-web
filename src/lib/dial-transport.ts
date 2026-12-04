import type {
  CloudTelephonyProvider,
  PowerQueueLeadItem,
} from '@/lib/calls-api';

export type DialTransportMode =
  | 'auto'
  | 'cloud_telephony'
  | 'whatsapp_voice'
  | 'sim_mobile';

export type DialTransportChannel =
  | 'cloud_telephony'
  | 'whatsapp_voice'
  | 'sim_mobile';

export interface DialTriggerContext {
  lead: PowerQueueLeadItem;
  transportMode: DialTransportMode;
  cloudBridgeConfigured: boolean;
  cloudBridgeProvider?: CloudTelephonyProvider;
  whatsappPermitted: boolean;
  initiateCloudBridge: (payload: {
    leadId: string;
    provider?: CloudTelephonyProvider;
  }) => Promise<{
    callId: string;
    provider: CloudTelephonyProvider;
    providerCallSid: string;
    status: string;
  }>;
  startWhatsappVoiceCall: (meta: {
    leadId: string;
    contactName: string;
    company: string;
    displayPhone: string;
  }) => Promise<void>;
  dialSimMobile?: (phone: string) => void;
}

export interface DialTriggerOutcome {
  ok: boolean;
  channel: DialTransportChannel;
  autoDetectsHangup: boolean;
  callId?: string;
  provider?: CloudTelephonyProvider;
  providerCallSid?: string;
  status?: string;
  error?: string;
}

function defaultDialSimMobile(phone: string): void {
  if (typeof window === 'undefined' || !phone) return;
  const cleanTel = phone.replace(/[^\d+]/g, '');
  if (cleanTel) {
    window.location.href = `tel:${cleanTel}`;
  }
}

/**
 * Unified Dial Trigger strategy used by the DialMint Built-In Progressive Dialer.
 * Priority in 'auto' mode:
 *   1. DialMint Built-In Cloud Voice (if enabled by DialMint platform)
 *   2. WhatsApp Cloud WebRTC Voice Call if active 7-day Meta call permission exists
 *   3. Mobile SIM Dialer (tel:) click-to-call fallback
 */
export async function executeDialTrigger(
  ctx: DialTriggerContext,
): Promise<DialTriggerOutcome> {
  const {
    lead,
    transportMode,
    cloudBridgeConfigured,
    cloudBridgeProvider,
    whatsappPermitted,
    initiateCloudBridge,
    startWhatsappVoiceCall,
    dialSimMobile = defaultDialSimMobile,
  } = ctx;

  const tryCloudBridge =
    transportMode === 'cloud_telephony' ||
    (transportMode === 'auto' && cloudBridgeConfigured);

  if (tryCloudBridge) {
    if (!cloudBridgeConfigured && transportMode === 'cloud_telephony') {
      return {
        ok: false,
        channel: 'cloud_telephony',
        autoDetectsHangup: true,
        error:
          'DialMint Cloud Voice is not provisioned on your current plan yet. Switch transport to Auto (WhatsApp Voice → SIM).',
      };
    }
    try {
      const bridgeRes = await initiateCloudBridge({
        leadId: lead.id,
        provider: cloudBridgeProvider,
      });
      return {
        ok: true,
        channel: 'cloud_telephony',
        autoDetectsHangup: true,
        callId: bridgeRes.callId,
        provider: bridgeRes.provider,
        providerCallSid: bridgeRes.providerCallSid,
        status: bridgeRes.status,
      };
    } catch (err) {
      if (transportMode === 'cloud_telephony') {
        return {
          ok: false,
          channel: 'cloud_telephony',
          autoDetectsHangup: true,
          error:
            err instanceof Error
              ? err.message
              : 'Failed to place Cloud Telephony bridge dial.',
        };
      }
      // In 'auto' mode, gracefully fall through to WhatsApp Voice or SIM
    }
  }

  const tryWhatsapp =
    transportMode === 'whatsapp_voice' ||
    (transportMode === 'auto' && whatsappPermitted);

  if (tryWhatsapp) {
    if (!whatsappPermitted) {
      return {
        ok: false,
        channel: 'whatsapp_voice',
        autoDetectsHangup: true,
        error: `WhatsApp Call permission not active for ${lead.name}. Click "Request WA Voice Access" or switch transport.`,
      };
    }
    try {
      await startWhatsappVoiceCall({
        leadId: lead.id,
        contactName: lead.name,
        company: lead.company || '',
        displayPhone: lead.phone,
      });
      return {
        ok: true,
        channel: 'whatsapp_voice',
        autoDetectsHangup: true,
        status: 'connecting',
      };
    } catch (err) {
      if (transportMode === 'whatsapp_voice') {
        return {
          ok: false,
          channel: 'whatsapp_voice',
          autoDetectsHangup: true,
          error:
            err instanceof Error
              ? err.message
              : 'WhatsApp Cloud Voice call failed.',
        };
      }
    }
  }

  dialSimMobile(lead.phone);
  return {
    ok: true,
    channel: 'sim_mobile',
    autoDetectsHangup: false,
    status: 'launched_os',
  };
}
