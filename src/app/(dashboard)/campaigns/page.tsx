'use client';

import { useState, useEffect, useCallback, useMemo, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import {
  ArrowLeft,
  MessageSquare,
  Sparkles,
  Plus,
  Send,
  CheckCheck,
  Users,
  IndianRupee,
  Search,
  Trash2,
  Rocket,
  Clock,
  CheckCircle2,
  Loader2,
  X,
  Smartphone,
  ShieldAlert,
  BarChart3,
  Ban,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  FlaskConical,
  Image as ImageIcon,
  Paperclip,
  RefreshCw,
  RotateCcw,
  Target,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  fetchCampaigns,
  createCampaign,
  launchCampaign,
  previewCampaignAudience,
  retargetCampaignNonResponders,
  retryFailedCampaignApi,
  sendTestBroadcastApi,
  toggleCampaignRecipientOptOut,
  deleteCampaign,
  type PreviewAudienceResponse,
} from '@/lib/campaigns-api';
import { fetchMetaApprovedTemplatesApi } from '@/lib/inbox-api';
import { getErrorMessage } from '@/lib/api-client';
import { useAuthStore } from '@/store/auth.store';
import type {
  Campaign,
  CampaignAttachment,
  CampaignStats,
  CampaignSegment,
  CampaignStatus,
  CsvBroadcastRecipient,
  MetaApprovedTemplate,
} from '@/types/contracts';

const SEGMENT_LABELS: Record<CampaignSegment, string> = {
  all_leads: 'All Active CRM Leads',
  hot_leads: 'AI Score 75+ Hot Prospects',
  noida_delhi_ncr: 'North India Metro Buyers',
  indiamart_buyers: 'IndiaMART Inbound Inquiries',
  gst_customers: 'GSTIN Verified B2B Accounts',
  b2b_accounts: 'B2B Business Accounts Only',
  b2c_consumers: 'B2C Retail Consumers Only',
  delivered_customers: 'Past Won / Delivered Customers',
  csv_upload: 'CSV / Excel List Upload',
};

function cleanIndianMobileLocal(raw?: string): {
  formatted: string;
  last10: string;
} | null {
  if (!raw) return null;
  let digits = String(raw).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return {
    formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
    last10: digits,
  };
}

function detectCsvColumnMapping(headers: string[]) {
  const findCol = (patterns: RegExp[]) => {
    for (const pat of patterns) {
      const idx = headers.findIndex((h) => pat.test(h.trim()));
      if (idx >= 0) return idx;
    }
    return -1;
  };
  return {
    name: findCol([
      /^(buyer|contact|customer|full)?[\s_-]*name$/i,
      /contact\s*person|buyer/i,
      /^(?!.*(company|firm|business|org)).*name/i,
    ]),
    phone: findCol([
      /whatsapp|mobile|phone|cell|tel|contact[\s_-]*(no|num|number)/i,
      /^(no|number|mob)$/i,
    ]),
    company: findCol([
      /company|firm|business|org|enterprise|shop|factory|dealer|party/i,
    ]),
    city: findCol([/city|location|town|hub|district|place|state/i]),
  };
}

const PRESET_TEMPLATES = [
  {
    label: 'Q4 Price List & GST Catalogue (Hinglish)',
    templateName: 'ncr_industrial_pricelist_v2',
    language: 'hinglish' as const,
    ctaLabel: 'Download PDF Price List',
    recommendedSegment: 'b2b_accounts' as CampaignSegment,
    body: 'Namaste {{name}} ji 👋, {{company}} ke liye humara updated Q4 Factory Price List & 18% GST Catalogue ready hai from Noida Electronic City. Click below for distributor pricing!',
  },
  {
    label: 'Festive / Repeat Offer for Past Customers (Hinglish)',
    templateName: 'festive_repeat_vip_offer',
    language: 'hinglish' as const,
    ctaLabel: 'Claim VIP Repeat Offer',
    recommendedSegment: 'delivered_customers' as CampaignSegment,
    body: 'Namaste {{name}} ji 🎉, thank you for choosing us earlier! Humare VIP customers ke liye special festive repeat offer + flat 10% priority discount active hai this week. Reply OFFER to lock your slot!',
  },
  {
    label: 'B2C Instant Offer & Express Dispatch (English)',
    templateName: 'b2c_flash_offer_v1',
    language: 'english' as const,
    ctaLabel: 'Order Now on WhatsApp',
    recommendedSegment: 'b2c_consumers' as CampaignSegment,
    body: 'Hi {{name}} 👋, limited-time special price live today with same-day express delivery and UPI cashback. Reply YES to confirm your order in 10 seconds!',
  },
  {
    label: '30-Day B2B Corporate Credit Offer (English)',
    templateName: 'hot_leads_credit_unlock',
    language: 'english' as const,
    ctaLabel: 'Claim 30-Day Credit Line',
    recommendedSegment: 'gst_customers' as CampaignSegment,
    body: 'Hi {{name}}, exclusive offer for {{company}}: Unlock a 30-day B2B credit cycle + priority dispatch from our Noida Electronic City hub on orders confirmed this week.',
  },
];

export default function CampaignsPage() {
  const router = useRouter();
  const { tenant } = useAuthStore();

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [stats, setStats] = useState<CampaignStats>({
    totalCampaigns: 0,
    totalSent: 0,
    totalDelivered: 0,
    totalRead: 0,
    totalReplies: 0,
    totalQualifiedLeads: 0,
    totalClosedDeals: 0,
    avgDeliveryRate: 0,
    avgReadRate: 0,
    totalAttributedRevenue: 0,
    segmentCounts: {},
  });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [segmentFilter, setSegmentFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isMutating, setIsMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Create Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [templateName, setTemplateName] = useState('ncr_industrial_pricelist_v2');
  const [sendMode, setSendMode] = useState<'text' | 'meta_template'>('text');
  const [language, setLanguage] = useState<'hinglish' | 'english' | 'hindi'>('hinglish');
  const [channel, setChannel] = useState<'whatsapp_cloud' | 'whatsapp_ai_drip'>('whatsapp_cloud');
  const [targetSegment, setTargetSegment] = useState<CampaignSegment>('all_leads');
  const [filterAccountKind, setFilterAccountKind] = useState<'all' | 'business' | 'consumer'>('all');
  const [filterCity, setFilterCity] = useState('');
  const [filterLeadStatus, setFilterLeadStatus] = useState('all');
  const [filterExcludeDnd, setFilterExcludeDnd] = useState(true);
  const [audiencePreview, setAudiencePreview] = useState<PreviewAudienceResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // CSV / Excel Trade-Fair Bulk List Upload State
  const [audienceSourceMode, setAudienceSourceMode] = useState<'crm' | 'csv'>('crm');
  const [csvFilename, setCsvFilename] = useState('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRawRows, setCsvRawRows] = useState<string[][]>([]);
  const [csvColMap, setCsvColMap] = useState<{
    name: number;
    phone: number;
    company: number;
    city: number;
  }>({ name: -1, phone: -1, company: -1, city: -1 });
  const [csvParseError, setCsvParseError] = useState<string | null>(null);
  const [saveCsvToLeads, setSaveCsvToLeads] = useState(true);

  const [messageBody, setMessageBody] = useState(PRESET_TEMPLATES[0].body);
  const [ctaLabel, setCtaLabel] = useState(PRESET_TEMPLATES[0].ctaLabel);
  const [statusMode, setStatusMode] = useState<CampaignStatus>('completed');
  const [scheduledDateTime, setScheduledDateTime] = useState(() => {
    const dt = new Date(Date.now() + 2 * 3600_000);
    dt.setMinutes(0, 0, 0);
    return new Date(dt.getTime() - dt.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
  });
  const [metaTemplates, setMetaTemplates] = useState<MetaApprovedTemplate[]>([]);
  const [metaTemplatesLoading, setMetaTemplatesLoading] = useState(false);
  const [metaLanguageCode, setMetaLanguageCode] = useState('en');
  const [templateBodyParams, setTemplateBodyParams] = useState<string[]>([]);
  const [attachment, setAttachment] = useState<CampaignAttachment | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [enforceQuietHours, setEnforceQuietHours] = useState(true);
  const [frequencyCapHours, setFrequencyCapHours] = useState<number>(24);
  const [testPhone, setTestPhone] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Recipient Delivery Report & Retarget State
  const [reportCampaign, setReportCampaign] = useState<Campaign | null>(null);
  const [optOutPhoneBusy, setOptOutPhoneBusy] = useState<string | null>(null);
  const [retargetBusyId, setRetargetBusyId] = useState<string | null>(null);
  const [retryBusyId, setRetryBusyId] = useState<string | null>(null);

  const loadCampaigns = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchCampaigns({
        search: search.trim() || undefined,
        status: statusFilter,
        targetSegment: segmentFilter,
      });
      setCampaigns(res.data || []);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter, segmentFilter]);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  // Auto-poll live running batch campaigns
  useEffect(() => {
    const hasRunning = campaigns.some((c) => c.status === 'running');
    if (!hasRunning) return;
    const timer = setInterval(() => {
      void loadCampaigns();
    }, 3500);
    return () => clearInterval(timer);
  }, [campaigns, loadCampaigns]);

  // Load approved Meta templates whenever the broadcast modal opens
  useEffect(() => {
    if (!modalOpen) return;
    let active = true;
    setMetaTemplatesLoading(true);
    fetchMetaApprovedTemplatesApi()
      .then((res) => {
        if (active && Array.isArray(res?.data)) {
          setMetaTemplates(res.data.filter((t) => !t.status || t.status === 'APPROVED'));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setMetaTemplatesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [modalOpen]);

  const csvParsedSummary = useMemo(() => {
    if (csvRawRows.length === 0 || csvColMap.phone < 0) {
      return {
        validRows: [] as CsvBroadcastRecipient[],
        totalRows: csvRawRows.length,
        invalidCount: csvRawRows.length,
        duplicateCount: 0,
      };
    }
    const seen = new Set<string>();
    const validRows: CsvBroadcastRecipient[] = [];
    let invalidCount = 0;
    let duplicateCount = 0;

    for (const row of csvRawRows.slice(0, 2000)) {
      const rawPhone = String(row[csvColMap.phone] ?? '').trim();
      const cleaned = cleanIndianMobileLocal(rawPhone);
      if (!cleaned) {
        invalidCount += 1;
        continue;
      }
      if (seen.has(cleaned.last10)) {
        duplicateCount += 1;
        continue;
      }
      seen.add(cleaned.last10);
      validRows.push({
        name:
          csvColMap.name >= 0
            ? String(row[csvColMap.name] ?? '').trim() || 'Buyer'
            : 'Buyer',
        phone: cleaned.formatted,
        company:
          csvColMap.company >= 0
            ? String(row[csvColMap.company] ?? '').trim()
            : '',
        city:
          csvColMap.city >= 0
            ? String(row[csvColMap.city] ?? '').trim()
            : '',
      });
    }

    return {
      validRows,
      totalRows: csvRawRows.length,
      invalidCount,
      duplicateCount,
    };
  }, [csvRawRows, csvColMap]);

  const effectiveSegment: CampaignSegment =
    audienceSourceMode === 'csv' ? 'csv_upload' : targetSegment;

  useEffect(() => {
    if (!modalOpen) return;
    if (audienceSourceMode === 'csv' && csvParsedSummary.validRows.length === 0) {
      setAudiencePreview(null);
      return;
    }
    let active = true;
    setLoadingPreview(true);
    const timer = setTimeout(() => {
      previewCampaignAudience({
        targetSegment: effectiveSegment,
        csvRecipients:
          audienceSourceMode === 'csv' ? csvParsedSummary.validRows : undefined,
        segmentFilters: {
          accountKind: filterAccountKind,
          city: filterCity.trim() || undefined,
          leadStatus: filterLeadStatus,
          excludeDnd: filterExcludeDnd,
          frequencyCapHours,
        },
      })
        .then((res) => {
          if (active) setAudiencePreview(res);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingPreview(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    modalOpen,
    effectiveSegment,
    audienceSourceMode,
    csvParsedSummary.validRows,
    filterAccountKind,
    filterCity,
    filterLeadStatus,
    filterExcludeDnd,
    frequencyCapHours,
  ]);

  const handleCsvFilePick = async (file?: File | null) => {
    if (!file) return;
    setCsvParseError(null);
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
      setCsvParseError('Please upload a .csv, .xlsx, or .xls spreadsheet file.');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setCsvParseError('The uploaded workbook has no sheets.');
        return;
      }
      const sheet = workbook.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
        blankrows: false,
      });
      if (!Array.isArray(matrix) || matrix.length < 2) {
        setCsvParseError(
          'Need a header row and at least 1 buyer row in your CSV/Excel file.',
        );
        return;
      }
      const headers = matrix[0].map((cell, idx) => {
        const s = String(cell ?? '').trim();
        return s || `Column ${idx + 1}`;
      });
      const dataRows = matrix
        .slice(1)
        .map((r) => headers.map((_, idx) => String(r?.[idx] ?? '').trim()))
        .filter((r) => r.some((cell) => cell.length > 0));

      if (dataRows.length === 0) {
        setCsvParseError('No data rows found below the header row.');
        return;
      }

      setCsvFilename(file.name);
      setCsvHeaders(headers);
      setCsvRawRows(dataRows);
      setCsvColMap(detectCsvColumnMapping(headers));
      setAudienceSourceMode('csv');
    } catch {
      setCsvParseError('Could not read file. Verify it is a valid CSV or Excel sheet.');
    }
  };

  const handleDownloadSampleCsv = () => {
    const csvContent = [
      'Name,Phone,Company,City',
      'Rajesh Sharma,+91 98112 34567,Apex Steel Pvt Ltd,Noida',
      'Vikram Patel,09825011223,Patel Polymers,Ahmedabad',
      'Sneha Verma,919910223344,Verma Electricals,New Delhi',
      'Invalid Row,12345,Test Corp,Mumbai',
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'TradeFair-Buyers-Sample.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectMetaTemplate = (tplId: string) => {
    const tpl = metaTemplates.find((t) => t.id === tplId || t.name === tplId);
    if (!tpl) return;
    setSendMode('meta_template');
    setTemplateName(tpl.name);
    setMetaLanguageCode(tpl.language || 'en');
    setMessageBody(tpl.bodyText || messageBody);
    const defaultMappings = ['{{name}}', '{{company}}', '{{city}}'];
    const params = Array.from({ length: Math.max(0, tpl.parameterCount || 0) }, (_, i) => {
      return defaultMappings[i] || `Value ${i + 1}`;
    });
    setTemplateBodyParams(params);
    if (!name.trim()) {
      setName(tpl.name.replace(/[_-]+/g, ' '));
    }
  };

  const handleAttachmentPick = (file?: File | null) => {
    if (!file) return;
    setAttachError(null);
    if (file.size > 4 * 1024 * 1024) {
      setAttachError('Media header must be 4 MB or smaller.');
      return;
    }
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isImage && !isPdf) {
      setAttachError('Upload a PNG/JPG image or PDF brochure.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachment({
        type: isImage ? 'image' : 'document',
        url: String(reader.result || ''),
        filename: file.name,
        mimeType: file.type || (isImage ? 'image/jpeg' : 'application/pdf'),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSendTest = async () => {
    setTestFeedback(null);
    const digits = testPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      setTestFeedback({
        ok: false,
        message: 'Enter a valid 10-digit mobile number to send a test preview.',
      });
      return;
    }
    setSendingTest(true);
    try {
      const formatted = testPhone.trim().startsWith('+')
        ? testPhone.trim()
        : `+91 ${testPhone.trim()}`;
      const res = await sendTestBroadcastApi({
        phone: formatted,
        messageBody: messageBody.trim(),
        sendMode,
        templateName: templateName.trim() || undefined,
        languageCode: metaLanguageCode || undefined,
        templateBodyParams:
          sendMode === 'meta_template' && templateBodyParams.length > 0
            ? templateBodyParams
            : undefined,
        attachment: attachment || undefined,
      });
      setTestFeedback({
        ok: res.ok,
        message: res.ok
          ? `Test sent via ${res.deliveryProvider === 'meta_cloud' ? 'Meta Cloud API' : 'CRM Sandbox'}!`
          : res.deliveryError || 'Test message failed to deliver.',
      });
    } catch (err) {
      setTestFeedback({ ok: false, message: getErrorMessage(err) });
    } finally {
      setSendingTest(false);
    }
  };

  const handleRetryFailed = async (campId: string) => {
    setRetryBusyId(campId);
    setErrorMsg(null);
    setToastMsg(null);
    try {
      const updated = await retryFailedCampaignApi(campId);
      setToastMsg(
        `Retried failed recipients on "${updated.name}": ${updated.sentCount} total sent, ${updated.failedCount || 0} remaining failed.`,
      );
      await loadCampaigns();
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setRetryBusyId(null);
    }
  };

  const handleApplyPreset = (idx: number) => {
    const preset = PRESET_TEMPLATES[idx];
    if (!preset) return;
    setTemplateName(preset.templateName);
    setLanguage(preset.language);
    setCtaLabel(preset.ctaLabel);
    setMessageBody(preset.body);
    if (preset.recommendedSegment) {
      setTargetSegment(preset.recommendedSegment);
    }
    if (!name.trim()) {
      setName(preset.label.replace(/\s*\(.*?\)\s*/g, ''));
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !messageBody.trim()) return;
    if (audienceSourceMode === 'csv' && csvParsedSummary.validRows.length === 0) {
      setErrorMsg(
        'Upload a CSV/Excel list with at least 1 valid 10-digit Indian WhatsApp number.',
      );
      return;
    }
    setIsMutating(true);
    setErrorMsg(null);
    try {
      let scheduledAtIso = '';
      let scheduledForLabel = '';
      if (statusMode === 'scheduled' && scheduledDateTime) {
        const parsed = new Date(scheduledDateTime);
        if (!Number.isNaN(parsed.getTime())) {
          scheduledAtIso = parsed.toISOString();
          scheduledForLabel = parsed.toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
          });
        }
      }

      const created = await createCampaign({
        name: name.trim(),
        templateName: templateName.trim(),
        sendMode,
        language,
        metaLanguageCode: sendMode === 'meta_template' ? metaLanguageCode : undefined,
        templateBodyParams:
          sendMode === 'meta_template' && templateBodyParams.length > 0
            ? templateBodyParams
            : undefined,
        attachment: attachment || undefined,
        channel,
        targetSegment: effectiveSegment,
        csvRecipients:
          audienceSourceMode === 'csv' ? csvParsedSummary.validRows : undefined,
        saveCsvToLeads: audienceSourceMode === 'csv' ? saveCsvToLeads : undefined,
        segmentFilters: {
          accountKind: filterAccountKind,
          city: filterCity.trim() || undefined,
          leadStatus: filterLeadStatus,
          excludeDnd: filterExcludeDnd,
          frequencyCapHours,
        },
        enforceQuietHours,
        frequencyCapHours,
        messageBody: messageBody.trim(),
        ctaLabel: ctaLabel.trim() || 'Get Instant Quote',
        status: statusMode,
        scheduledFor: scheduledForLabel,
        scheduledAtIso,
      });
      setModalOpen(false);
      setName('');
      setAttachment(null);
      setCsvFilename('');
      setCsvHeaders([]);
      setCsvRawRows([]);
      setCsvParseError(null);
      setAudienceSourceMode('crm');
      setTestFeedback(null);
      const savedLeadNote =
        created.savedLeadsCount && created.savedLeadsCount > 0
          ? ` (${created.savedLeadsCount} new buyers saved to CRM Leads)`
          : '';
      setToastMsg(
        created.status === 'running'
          ? `Broadcast "${created.name}" queued! Sending in safe background batches to ${created.audienceCount} buyers.${savedLeadNote}`
          : created.status === 'scheduled'
            ? `Broadcast "${created.name}" scheduled for ${created.scheduledFor || scheduledForLabel}.${savedLeadNote}`
            : `Campaign "${created.name}" launched cleanly with DND & frequency safeguards!${savedLeadNote}`,
      );
      await loadCampaigns();
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleRetargetNonResponders = async (camp: Campaign) => {
    setRetargetBusyId(camp.id);
    setErrorMsg(null);
    setToastMsg(null);
    try {
      const created = await retargetCampaignNonResponders(camp.id, {
        sendNow: true,
      });
      setToastMsg(
        `Follow-up drip "${created.name}" dispatched to ${created.sentCount} non-responders (${created.skippedDndCount || 0} DND excluded).`,
      );
      await loadCampaigns();
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setRetargetBusyId(null);
    }
  };

  const handleToggleOptOut = async (
    campaignId: string,
    phone: string,
    optOut: boolean,
  ) => {
    setOptOutPhoneBusy(phone);
    setErrorMsg(null);
    try {
      const updated = await toggleCampaignRecipientOptOut(campaignId, {
        phone,
        optOut,
      });
      setReportCampaign(updated);
      await loadCampaigns();
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setOptOutPhoneBusy(null);
    }
  };

  const handleLaunchNow = async (id: string) => {
    setIsMutating(true);
    try {
      await launchCampaign(id);
      await loadCampaigns();
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setIsMutating(false);
    }
  };

  const handleDelete = async (id: string) => {
    setIsMutating(true);
    try {
      await deleteCampaign(id);
      await loadCampaigns();
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setIsMutating(false);
    }
  };

  const segCounts = (stats.segmentCounts || {}) as Record<string, number>;
  const previewAudienceCount =
    audienceSourceMode === 'csv'
      ? (audiencePreview?.willDispatchCount ?? csvParsedSummary.validRows.length)
      : (audiencePreview?.willDispatchCount ?? (segCounts[targetSegment] || 0));

  const previewLeadRow =
    audienceSourceMode === 'csv' ? csvParsedSummary.validRows[0] : undefined;

  // Render live personalized preview text (handles {{name}}, {{company}}, {{city}} and Meta {{1}}, {{2}})
  const renderSampleVariables = (raw: string) =>
    raw
      .replace(
        /\{\{\s*(name|buyer_name)\s*\}\}/gi,
        previewLeadRow?.name || 'Rajesh Sharma',
      )
      .replace(
        /\{\{\s*company\s*\}\}/gi,
        previewLeadRow?.company || 'Apex Steel Pvt Ltd',
      )
      .replace(/\{\{\s*city\s*\}\}/gi, previewLeadRow?.city || 'Noida');

  let renderedPreviewText = renderSampleVariables(messageBody);
  templateBodyParams.forEach((mapping, idx) => {
    const resolvedSample = renderSampleVariables(mapping || `Value ${idx + 1}`);
    renderedPreviewText = renderedPreviewText.replace(
      new RegExp(`\\{\\{\\s*${idx + 1}\\s*\\}\\}`, 'g'),
      resolvedSample,
    );
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <button
        type="button"
        onClick={() => router.back()}
        className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-brand-navy transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Go Back to Previous Tab
      </button>

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 mb-1">
            <Sparkles className="w-3.5 h-3.5" /> Official Meta WhatsApp Cloud API Broadcasts
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-brand-navy tracking-tight">
            WhatsApp Broadcast &amp; Drip Campaigns
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Blast green-tick Hinglish &amp; English templates to segmented leads across your buyer segments &amp; IndiaMART with zero ban risk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-primary-brand inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white shadow-sm"
          >
            <Plus className="w-4 h-4" /> Launch WhatsApp Broadcast
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center justify-between">
          <span>{toastMsg}</span>
          <button type="button" onClick={() => setToastMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-500 hover:text-rose-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Total Messages Sent</span>
            <Send className="w-4 h-4 text-brand-blue" />
          </div>
          <div className="text-2xl font-extrabold text-brand-navy mt-2">
            {stats.totalSent.toLocaleString('en-IN')}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Across <span className="font-bold text-slate-700">{stats.totalCampaigns}</span> campaigns
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Avg Delivery &amp; Read Rate</span>
            <CheckCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-2">
            {stats.avgDeliveryRate}%{' '}
            <span className="text-sm font-bold text-slate-400">
              / {stats.avgReadRate}% Read
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {stats.totalRead.toLocaleString('en-IN')} blue-tick opens
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Replies &rarr; Qualified</span>
            <MessageSquare className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-extrabold text-brand-navy mt-2">
            {stats.totalReplies.toLocaleString('en-IN')}{' '}
            <span className="text-sm font-bold text-brand-blue">
              &rarr; {(stats.totalQualifiedLeads ?? 0).toLocaleString('en-IN')}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Replies that qualified in CRM pipeline
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>Closed ROI Revenue</span>
            <IndianRupee className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-2">
            ₹{stats.totalAttributedRevenue.toLocaleString('en-IN')}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {stats.totalClosedDeals ?? 0} won deals / paid bills attributed
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by campaign name, Meta template slug, or Hinglish message..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-brand-blue"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-slate-50"
          >
            <option value="all">All Target Segments</option>
            <option value="b2b_accounts">B2B Business Accounts</option>
            <option value="b2c_consumers">B2C Retail Consumers</option>
            <option value="delivered_customers">Past Won / Delivered Customers</option>
            <option value="noida_delhi_ncr">North India Metro Buyers</option>
            <option value="hot_leads">AI Score 75+ Hot Leads</option>
            <option value="indiamart_buyers">IndiaMART Inquiries</option>
            <option value="gst_customers">GSTIN Verified Accounts</option>
            <option value="csv_upload">CSV / Excel List Upload</option>
            <option value="all_leads">All Active Leads</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-slate-50"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="scheduled">Scheduled</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      {/* Campaigns List */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="bg-white rounded-3xl p-16 border border-slate-200/80 flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin text-brand-blue" />
            <p className="text-xs font-semibold">
              Loading WhatsApp Broadcast Campaigns from DialMint Cloud...
            </p>
          </div>
        ) : campaigns.length === 0 ? (
          <div className="bg-white rounded-3xl p-16 border border-slate-200/80 text-center max-w-lg mx-auto space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-brand-navy">
                No WhatsApp Campaigns Yet
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Create and launch your first WhatsApp broadcast campaign from your live CRM segments.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="btn-primary-brand px-4 py-2 rounded-xl text-xs font-bold text-white"
              >
                + Launch Broadcast
              </button>
            </div>
          </div>
        ) : (
          campaigns.map((camp) => (
            <div
              key={camp.id}
              className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-sm hover:border-brand-blue/40 transition-all space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        camp.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : camp.status === 'running'
                            ? 'bg-blue-50 text-brand-blue border border-blue-200 animate-pulse'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {camp.status === 'completed' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : camp.status === 'running' ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {camp.status === 'completed'
                        ? 'Dispatched via WhatsApp Cloud'
                        : camp.status === 'running'
                          ? `Sending Batches (${camp.processedCount || camp.sentCount}/${camp.audienceCount})`
                          : camp.status === 'draft'
                            ? 'Draft'
                            : `Scheduled (${camp.scheduledFor || 'Pending'})`}
                    </span>

                    <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      Template: {camp.templateName}
                    </span>

                    {camp.attachment?.url && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                        <Paperclip className="w-3 h-3" />
                        {camp.attachment.filename || camp.attachment.type}
                      </span>
                    )}

                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-brand-blue">
                      {SEGMENT_LABELS[camp.targetSegment] || camp.targetSegment}
                    </span>

                    {Number(camp.savedLeadsCount || 0) > 0 && (
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                        Saved {camp.savedLeadsCount} CRM Leads
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-extrabold text-brand-navy">
                    {camp.name}
                  </h3>
                  <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 font-medium">
                    &ldquo;{camp.messageBody}&rdquo;
                  </p>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
                  <button
                    type="button"
                    onClick={() => setReportCampaign(camp)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-brand-light hover:border-brand-blue text-xs font-bold text-brand-navy transition-colors"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-brand-blue" />
                    <span>
                      Delivery Report ({camp.recipients?.length ?? camp.sentCount})
                    </span>
                  </button>

                  {camp.status === 'completed' &&
                    (camp.recipients || []).some((r) =>
                      ['sent', 'delivered', 'read'].includes(r.status),
                    ) && (
                      <button
                        type="button"
                        disabled={retargetBusyId === camp.id}
                        onClick={() => void handleRetargetNonResponders(camp)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-bold text-indigo-700 transition-colors disabled:opacity-60"
                        title="Send a 1-click follow-up WhatsApp drip to recipients who haven't replied yet"
                      >
                        {retargetBusyId === camp.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>
                          Re-message Non-Responders (
                          {
                            (camp.recipients || []).filter((r) =>
                              ['sent', 'delivered', 'read'].includes(r.status),
                            ).length
                          }
                          )
                        </span>
                      </button>
                    )}

                  {camp.status === 'completed' &&
                    Number(camp.failedCount || 0) > 0 && (
                      <button
                        type="button"
                        disabled={retryBusyId === camp.id}
                        onClick={() => void handleRetryFailed(camp.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 transition-colors disabled:opacity-60"
                        title="Retry only failed deliveries in this broadcast"
                      >
                        {retryBusyId === camp.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>Retry Failed ({camp.failedCount})</span>
                      </button>
                    )}

                  {camp.status !== 'completed' && camp.status !== 'running' && (
                    <button
                      type="button"
                      onClick={() => handleLaunchNow(camp.id)}
                      disabled={isMutating}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
                    >
                      <Rocket className="w-3.5 h-3.5" /> Blast Now
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDelete(camp.id)}
                    className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    title="Delete Campaign"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {camp.status === 'running' && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold text-brand-blue">
                    <span>Throttled Batch Queue Running...</span>
                    <span>
                      {camp.processedCount || camp.sentCount} / {camp.audienceCount} processed
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-brand-blue transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            ((camp.processedCount || camp.sentCount) /
                              Math.max(1, camp.audienceCount)) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {(Number(camp.failedCount || 0) > 0 ||
                Number(camp.skippedDndCount || 0) > 0 ||
                Number(camp.skippedFrequencyCapCount || 0) > 0) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  {Number(camp.skippedDndCount || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                      <Ban className="w-3 h-3" /> {camp.skippedDndCount} Skipped (DND / Cap)
                    </span>
                  )}
                  {Number(camp.skippedFrequencyCapCount || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                      <Clock className="w-3 h-3" /> {camp.skippedFrequencyCapCount} Protected by 24h Frequency Cap
                    </span>
                  )}
                  {Number(camp.failedCount || 0) > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                      <ShieldAlert className="w-3 h-3" /> {camp.failedCount} Failed Delivery
                    </span>
                  )}
                </div>
              )}

              {/* True Campaign ROI Funnel Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-3 border-t border-slate-100 text-xs">
                <div className="bg-slate-50/80 rounded-xl p-3">
                  <div className="text-slate-400 font-semibold">Target Audience</div>
                  <div className="text-base font-extrabold text-brand-navy mt-0.5">
                    {camp.audienceCount} Buyers
                  </div>
                </div>

                <div className="bg-slate-50/80 rounded-xl p-3">
                  <div className="text-slate-400 font-semibold">Delivered</div>
                  <div className="text-base font-extrabold text-emerald-600 mt-0.5">
                    {camp.deliveredCount}{' '}
                    <span className="text-xs font-bold text-slate-400">
                      ({camp.deliveryRate}%)
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50/80 rounded-xl p-3">
                  <div className="text-slate-400 font-semibold">Replies</div>
                  <div className="text-base font-extrabold text-indigo-600 mt-0.5">
                    {camp.repliedCount}{' '}
                    <span className="text-xs font-bold text-slate-400">
                      ({camp.replyRate}%)
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50/80 rounded-xl p-3">
                  <div className="text-slate-400 font-semibold flex items-center gap-1">
                    <Target className="w-3 h-3 text-brand-blue" /> Qualified Leads
                  </div>
                  <div className="text-base font-extrabold text-brand-blue mt-0.5">
                    {camp.qualifiedLeadsCount ?? 0}
                  </div>
                </div>

                <div className="bg-slate-50/80 rounded-xl p-3">
                  <div className="text-slate-400 font-semibold flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-emerald-600" /> Won Deals
                  </div>
                  <div className="text-base font-extrabold text-brand-navy mt-0.5">
                    {camp.closedDealsCount ?? 0}
                  </div>
                </div>

                <div className="bg-emerald-50/60 rounded-xl p-3 border border-emerald-100 col-span-2 sm:col-span-1">
                  <div className="text-emerald-700 font-semibold">
                    Closed Revenue
                  </div>
                  <div className="text-base font-extrabold text-emerald-700 mt-0.5">
                    ₹{camp.attributedRevenue.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ─── CREATE & PREVIEW WHATSAPP BROADCAST MODAL ────────── */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-5xl w-full border border-slate-200 shadow-2xl overflow-hidden my-8">
            <div className="px-6 py-4 bg-brand-navy text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="w-5 h-5 text-emerald-400" />
                <div>
                  <h2 className="text-base font-extrabold">
                    Launch Official WhatsApp Cloud Broadcast
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    Select a Meta-approved Hinglish/English template and preview live on WhatsApp
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreate}
              className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 max-h-[82vh] overflow-y-auto"
            >
              {/* Left Column: Campaign Builder */}
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    1-Click Approved Template Presets
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_TEMPLATES.map((preset, idx) => (
                      <button
                        key={preset.templateName}
                        type="button"
                        onClick={() => handleApplyPreset(idx)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-brand-light hover:border-brand-blue text-xs font-semibold text-slate-700 transition-colors"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Campaign Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Elecrama Expo Visitor Blast"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Audience Source
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setAudienceSourceMode('crm')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          audienceSourceMode === 'crm'
                            ? 'bg-white text-brand-navy shadow-sm'
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>CRM Segments</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAudienceSourceMode('csv')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          audienceSourceMode === 'csv'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>CSV / Excel</span>
                      </button>
                    </div>
                  </div>
                </div>

                {audienceSourceMode === 'crm' ? (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Target Audience Segment (Live DB)
                      </label>
                      <select
                        value={targetSegment === 'csv_upload' ? 'all_leads' : targetSegment}
                        onChange={(e) =>
                          setTargetSegment(e.target.value as CampaignSegment)
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-semibold"
                      >
                        <option value="all_leads">
                          All Active CRM Leads ({segCounts.all_leads || 0})
                        </option>
                        <option value="b2b_accounts">
                          B2B Business Accounts ({segCounts.b2b_accounts || 0})
                        </option>
                        <option value="b2c_consumers">
                          B2C Retail Consumers ({segCounts.b2c_consumers || 0})
                        </option>
                        <option value="delivered_customers">
                          Past Won / Delivered Customers ({segCounts.delivered_customers || 0})
                        </option>
                        <option value="hot_leads">
                          AI Score 75+ Hot Prospects ({segCounts.hot_leads || 0})
                        </option>
                        <option value="noida_delhi_ncr">
                          North India Metro Buyers ({segCounts.noida_delhi_ncr || 0})
                        </option>
                        <option value="indiamart_buyers">
                          IndiaMART Inquiries ({segCounts.indiamart_buyers || 0})
                        </option>
                        <option value="gst_customers">
                          GSTIN Verified B2B Accounts ({segCounts.gst_customers || 0})
                        </option>
                      </select>
                    </div>

                    {/* Smart Granular Audience Filter Bar + Live Matched Preview */}
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-brand-navy flex items-center gap-1.5">
                          <Filter className="w-3.5 h-3.5 text-brand-blue" /> Smart Audience Filters
                        </div>
                        <div className="text-[11px] font-bold">
                          {loadingPreview ? (
                            <span className="text-slate-400">Calculating audience...</span>
                          ) : (
                            <span className="text-emerald-700 flex flex-wrap items-center gap-1.5">
                              <span>
                                {audiencePreview?.willDispatchCount ?? previewAudienceCount} Ready
                              </span>
                              <span className="text-amber-700">
                                · {audiencePreview?.excludedDndCount ?? 0} DND
                              </span>
                              {(audiencePreview?.excludedFrequencyCapCount ?? 0) > 0 && (
                                <span className="text-slate-600">
                                  · {audiencePreview?.excludedFrequencyCapCount} 24h Cap
                                </span>
                              )}
                              <span className="text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                                Est. Meta Cost ~₹
                                {(
                                  audiencePreview?.estimatedMetaCostInr ??
                                  Number((previewAudienceCount * 0.88).toFixed(2))
                                ).toLocaleString('en-IN')}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Buyer Type (B2B / B2C)
                          </label>
                          <select
                            value={filterAccountKind}
                            onChange={(e) =>
                              setFilterAccountKind(e.target.value as 'all' | 'business' | 'consumer')
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                          >
                            <option value="all">All Types</option>
                            <option value="business">B2B Business Only</option>
                            <option value="consumer">B2C Consumer Only</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            City / Territory Filter
                          </label>
                          <input
                            type="text"
                            value={filterCity}
                            onChange={(e) => setFilterCity(e.target.value)}
                            placeholder="e.g. Noida, Mumbai..."
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Lead Stage Filter
                          </label>
                          <select
                            value={filterLeadStatus}
                            onChange={(e) => setFilterLeadStatus(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                          >
                            <option value="all">All Stages</option>
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="qualified">Qualified</option>
                            <option value="proposal">Proposal</option>
                            <option value="converted">Converted / Delivered</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={filterExcludeDnd}
                            onChange={(e) => setFilterExcludeDnd(e.target.checked)}
                            className="rounded border-slate-300 text-brand-blue"
                          />
                          <span>Auto-Exclude DND &amp; WhatsApp Opt-Out Numbers</span>
                        </label>

                        {audiencePreview && audiencePreview.sampleRecipients.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {audiencePreview.sampleRecipients.slice(0, 4).map((r) => (
                              <span
                                key={r.id}
                                className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-600"
                              >
                                {r.name} ({r.city})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-brand-navy flex items-center gap-1.5">
                          <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                          <span>Upload Trade-Fair / Exhibition CSV or Excel List</span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Auto-maps Name, Phone (+91 cleanup), Company &amp; City · Removes duplicates &amp; checks DND/24h cap
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDownloadSampleCsv}
                          className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-brand-blue text-[11px] font-bold text-slate-700 inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5 text-brand-blue" />
                          <span>Sample CSV</span>
                        </button>
                        <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{csvFilename ? 'Replace File' : 'Upload .CSV / .XLSX'}</span>
                          <input
                            type="file"
                            accept=".csv,.xlsx,.xls"
                            className="hidden"
                            onChange={(e) => void handleCsvFilePick(e.target.files?.[0])}
                          />
                        </label>
                      </div>
                    </div>

                    {csvParseError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                        {csvParseError}
                      </div>
                    )}

                    {csvHeaders.length > 0 && (
                      <>
                        {/* Column Mapping Bar */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                          {(
                            [
                              { key: 'phone', label: 'WhatsApp Phone *' },
                              { key: 'name', label: 'Buyer Name' },
                              { key: 'company', label: 'Company / Firm' },
                              { key: 'city', label: 'City / Hub' },
                            ] as const
                          ).map((field) => (
                            <div key={field.key}>
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                {field.label}
                              </label>
                              <select
                                value={csvColMap[field.key]}
                                onChange={(e) =>
                                  setCsvColMap((prev) => ({
                                    ...prev,
                                    [field.key]: Number(e.target.value),
                                  }))
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                              >
                                <option value={-1}>
                                  {field.key === 'phone' ? '-- Select Phone --' : '(Skip / Blank)'}
                                </option>
                                {csvHeaders.map((h, idx) => (
                                  <option key={`${h}-${idx}`} value={idx}>
                                    {h}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>

                        {/* Cleanup, DND & Cost Summary Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-[11px] font-bold">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-slate-600">
                              File: <span className="text-brand-navy">{csvFilename}</span> ({csvParsedSummary.totalRows} rows)
                            </span>
                            <span className="text-emerald-700">
                              · {audiencePreview?.willDispatchCount ?? csvParsedSummary.validRows.length} Ready
                            </span>
                            {csvParsedSummary.invalidCount > 0 && (
                              <span className="text-rose-600">
                                · {csvParsedSummary.invalidCount} Invalid Removed
                              </span>
                            )}
                            {csvParsedSummary.duplicateCount > 0 && (
                              <span className="text-amber-700">
                                · {csvParsedSummary.duplicateCount} Duplicates Merged
                              </span>
                            )}
                            {(audiencePreview?.excludedDndCount ?? 0) > 0 && (
                              <span className="text-amber-700">
                                · {audiencePreview?.excludedDndCount} DND
                              </span>
                            )}
                            {(audiencePreview?.excludedFrequencyCapCount ?? 0) > 0 && (
                              <span className="text-slate-600">
                                · {audiencePreview?.excludedFrequencyCapCount} 24h Cap
                              </span>
                            )}
                          </div>
                          <span className="text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                            {loadingPreview
                              ? 'Checking DND...'
                              : `Est. Meta Cost ~₹${(
                                  audiencePreview?.estimatedMetaCostInr ??
                                  Number((csvParsedSummary.validRows.length * 0.88).toFixed(2))
                                ).toLocaleString('en-IN')}`}
                          </span>
                        </div>

                        {/* Save to CRM Leads & DND Checks */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={saveCsvToLeads}
                              onChange={(e) => setSaveCsvToLeads(e.target.checked)}
                              className="rounded border-slate-300 text-emerald-600"
                            />
                            <span>
                              Save valid buyers as CRM Leads (<code className="text-emerald-700">source: &apos;csv_broadcast&apos;</code>)
                            </span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={filterExcludeDnd}
                              onChange={(e) => setFilterExcludeDnd(e.target.checked)}
                              className="rounded border-slate-300 text-brand-blue"
                            />
                            <span>Exclude DND / Opt-Outs</span>
                          </label>
                        </div>

                        {/* First 4 Cleaned Sample Rows */}
                        {csvParsedSummary.validRows.length > 0 && (
                          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                            <table className="w-full text-left text-[11px]">
                              <thead className="bg-slate-50 text-slate-500 uppercase font-bold">
                                <tr>
                                  <th className="px-2.5 py-1.5">Normalized Phone</th>
                                  <th className="px-2.5 py-1.5">Buyer Name</th>
                                  <th className="px-2.5 py-1.5">Company</th>
                                  <th className="px-2.5 py-1.5">City</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {csvParsedSummary.validRows.slice(0, 4).map((r) => (
                                  <tr key={r.phone}>
                                    <td className="px-2.5 py-1.5 font-mono font-bold text-emerald-700">
                                      {r.phone}
                                    </td>
                                    <td className="px-2.5 py-1.5 font-semibold text-slate-800">
                                      {r.name}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-slate-600">
                                      {r.company || '—'}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-slate-600">
                                      {r.city || '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Dispatch Type
                    </label>
                    <select
                      value={sendMode}
                      onChange={(e) =>
                        setSendMode(e.target.value as 'text' | 'meta_template')
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
                    >
                      <option value="text">Personalized Text (24h Window)</option>
                      <option value="meta_template">Official Meta Template</option>
                    </select>
                  </div>

                  {sendMode === 'meta_template' ? (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Meta Approved Template
                      </label>
                      {metaTemplates.length > 0 ? (
                        <select
                          value={templateName}
                          onChange={(e) => handleSelectMetaTemplate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
                        >
                          <option value={templateName}>
                            {metaTemplates.some((t) => t.name === templateName)
                              ? templateName
                              : 'Select approved template...'}
                          </option>
                          {metaTemplates.map((tpl) => (
                            <option key={tpl.id} value={tpl.name}>
                              {tpl.name} ({tpl.language})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={templateName}
                          onChange={(e) => setTemplateName(e.target.value)}
                          placeholder={
                            metaTemplatesLoading
                              ? 'Loading Meta templates...'
                              : 'Enter Meta template slug...'
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                        />
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Template Slug (CRM Log)
                      </label>
                      <input
                        type="text"
                        value={templateName}
                        onChange={(e) => setTemplateName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Language
                    </label>
                    <select
                      value={language}
                      onChange={(e) =>
                        setLanguage(
                          e.target.value as 'hinglish' | 'english' | 'hindi',
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
                    >
                      <option value="hinglish">Hinglish (High Reply Rate)</option>
                      <option value="english">Formal English</option>
                      <option value="hindi">Hindi</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Quick-Reply CTA Button
                    </label>
                    <input
                      type="text"
                      value={ctaLabel}
                      onChange={(e) => setCtaLabel(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>

                {/* Meta Template Parameter Mapping ({{1}}, {{2}}...) */}
                {sendMode === 'meta_template' && templateBodyParams.length > 0 && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-2">
                    <div className="text-[11px] font-extrabold text-emerald-800 uppercase tracking-wider">
                      Map Meta Template Variables ({metaLanguageCode})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {templateBodyParams.map((val, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span className="text-[11px] font-mono font-bold text-emerald-700 shrink-0">
                            {`{{${idx + 1}}}`}
                          </span>
                          <select
                            value={
                              ['{{name}}', '{{company}}', '{{city}}'].includes(val)
                                ? val
                                : '__custom__'
                            }
                            onChange={(e) => {
                              const next = [...templateBodyParams];
                              next[idx] =
                                e.target.value === '__custom__' ? '' : e.target.value;
                              setTemplateBodyParams(next);
                            }}
                            className="px-2 py-1.5 rounded-lg border border-emerald-200 bg-white text-[11px] font-semibold"
                          >
                            <option value="{{name}}">Buyer Name</option>
                            <option value="{{company}}">Company</option>
                            <option value="{{city}}">City</option>
                            <option value="__custom__">Custom Text</option>
                          </select>
                          {!['{{name}}', '{{company}}', '{{city}}'].includes(val) && (
                            <input
                              type="text"
                              value={val}
                              onChange={(e) => {
                                const next = [...templateBodyParams];
                                next[idx] = e.target.value;
                                setTemplateBodyParams(next);
                              }}
                              placeholder={`Static value for {{${idx + 1}}}`}
                              className="min-w-0 flex-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-[11px]"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Rich Media Header Uploader (PDF Catalogue or Product Image) */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-brand-blue">
                      {attachment?.type === 'image' ? (
                        <ImageIcon className="w-4 h-4" />
                      ) : attachment?.type === 'document' ? (
                        <FileText className="w-4 h-4 text-rose-600" />
                      ) : (
                        <Paperclip className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        {attachment
                          ? attachment.filename || 'Media Header Attached'
                          : 'Rich Media Header (Optional Image or PDF Catalogue)'}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {attachError ? (
                          <span className="text-rose-600 font-bold">{attachError}</span>
                        ) : (
                          'Max 4 MB · PNG/JPG banner or PDF brochure'
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-brand-blue text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-brand-blue" />
                      <span>{attachment ? 'Change File' : 'Attach Image / PDF'}</span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => handleAttachmentPick(e.target.files?.[0])}
                      />
                    </label>
                    {attachment && (
                      <button
                        type="button"
                        onClick={() => {
                          setAttachment(null);
                          setAttachError(null);
                        }}
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">
                      WhatsApp Message Body *
                    </label>
                    <span className="text-[11px] text-slate-400">
                      Variables: <code className="text-brand-blue">{'{{name}}'}</code>,{' '}
                      <code className="text-brand-blue">{'{{company}}'}</code>
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    required
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Dispatch Mode
                    </label>
                    <select
                      value={statusMode}
                      onChange={(e) =>
                        setStatusMode(e.target.value as CampaignStatus)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white"
                    >
                      <option value="completed">
                        Blast Immediately ({previewAudienceCount} Recipients)
                      </option>
                      <option value="scheduled">Schedule Auto-Blast</option>
                      <option value="draft">Save as Draft</option>
                    </select>
                  </div>

                  {statusMode === 'scheduled' ? (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Schedule Date &amp; Time (Auto-Fires)
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={scheduledDateTime}
                        onChange={(e) => setScheduledDateTime(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        24h Frequency Cap (Anti-Spam)
                      </label>
                      <select
                        value={frequencyCapHours}
                        onChange={(e) =>
                          setFrequencyCapHours(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                      >
                        <option value={24}>Skip buyers messaged in last 24h (Recommended)</option>
                        <option value={48}>Skip buyers messaged in last 48h</option>
                        <option value={0}>Off (Allow repeat same-day blast)</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Production Safeguards: IST Quiet-Hours Guard */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enforceQuietHours}
                      onChange={(e) => setEnforceQuietHours(e.target.checked)}
                      className="rounded border-slate-300 text-brand-blue"
                    />
                    <span>IST Quiet-Hours Guard (Allow blasts 09:00 AM – 09:00 PM IST only)</span>
                  </label>
                  {audiencePreview?.isWithinIstBroadcastWindow === false && (
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                      Quiet Hours Active Now — Schedule for 9:30 AM IST
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isMutating ||
                      (audienceSourceMode === 'csv' && csvParsedSummary.validRows.length === 0)
                    }
                    className="btn-primary-brand inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white disabled:opacity-50"
                  >
                    {isMutating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    {statusMode === 'completed'
                      ? `Blast to ${previewAudienceCount} Buyers Now`
                      : 'Save Campaign'}
                  </button>
                </div>
              </div>

              {/* Right Column: Live WhatsApp Handset Preview */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center bg-slate-900 rounded-3xl p-5 text-white">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 mb-3 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5" /> Live Buyer Handset Preview
                </div>

                <div className="w-full max-w-xs rounded-2xl overflow-hidden border border-slate-700 bg-[#ECE5DD] text-slate-800 shadow-xl">
                  {/* WhatsApp Top Bar */}
                  <div className="bg-[#075E54] text-white px-4 py-3 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center font-extrabold text-xs">
                      LS
                    </div>
                    <div>
                      <div className="text-xs font-bold flex items-center gap-1">
                        {tenant?.name || 'DialMint Technologies'}
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 fill-emerald-600" />
                      </div>
                      <div className="text-[10px] text-emerald-100">
                        Official Business Account · Noida
                      </div>
                    </div>
                  </div>

                  {/* Message Area */}
                  <div className="p-4 space-y-2">
                    <div className="bg-white rounded-2xl rounded-tl-none p-3.5 shadow-sm space-y-2">
                      {attachment?.type === 'image' && attachment.url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={attachment.url}
                          alt={attachment.filename || 'Broadcast header'}
                          className="w-full max-h-36 object-cover rounded-xl border border-slate-200"
                        />
                      )}
                      {attachment?.type === 'document' && (
                        <div className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-800">
                          <FileText className="w-4 h-4 shrink-0" />
                          <span className="truncate">
                            {attachment.filename || 'Catalogue.pdf'}
                          </span>
                        </div>
                      )}
                      <div className="text-[10px] font-bold uppercase text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded inline-block">
                        {sendMode === 'meta_template'
                          ? `Meta Template · ${templateName}`
                          : 'WhatsApp Broadcast'}
                      </div>
                      <p className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                        {renderedPreviewText}
                      </p>
                      <div className="text-[10px] text-slate-400 text-right flex items-center justify-end gap-1">
                        <span>10:42 AM</span>
                        <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
                      </div>
                    </div>

                    {/* Interactive Quick Reply Button */}
                    <div className="bg-white rounded-xl py-2 px-3 text-center text-xs font-bold text-sky-600 shadow-sm border border-slate-100">
                      {ctaLabel || 'Get Instant Quote'}
                    </div>
                  </div>
                </div>

                {/* 1-Click Send Test to My WhatsApp */}
                <div className="w-full max-w-xs mt-4 pt-4 border-t border-slate-700/80 space-y-2">
                  <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Send Test Preview to My WhatsApp</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="tel"
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value)}
                      placeholder="+91 98112 34567"
                      className="min-w-0 flex-1 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      disabled={sendingTest || !messageBody.trim()}
                      onClick={() => void handleSendTest()}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      {sendingTest ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Test</span>
                    </button>
                  </div>
                  {testFeedback && (
                    <div
                      className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg ${
                        testFeedback.ok
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-200 border border-rose-500/30'
                      }`}
                    >
                      {testFeedback.message}
                    </div>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── RECIPIENT DELIVERY REPORT & DND OPT-OUT MODAL ──── */}
      {reportCampaign && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full border border-slate-200 shadow-2xl overflow-hidden my-8">
            <div className="px-6 py-4 bg-brand-navy text-white flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold">
                  Delivery Report &amp; DND Guard — {reportCampaign.name}
                </h2>
                <p className="text-[11px] text-slate-300">
                  Live recipient status synced via Meta Cloud Webhooks (Sent &rarr; Delivered &rarr; Read &rarr; Replied)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportCampaign(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-center text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Sent</div>
                  <div className="text-base font-extrabold text-brand-navy">{reportCampaign.sentCount}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Delivered</div>
                  <div className="text-base font-extrabold text-emerald-700">{reportCampaign.deliveredCount}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
                  <div className="text-[10px] font-bold uppercase text-sky-700">Read</div>
                  <div className="text-base font-extrabold text-sky-700">{reportCampaign.readCount}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="text-[10px] font-bold uppercase text-indigo-700">Replied</div>
                  <div className="text-base font-extrabold text-indigo-700">{reportCampaign.repliedCount}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-bold uppercase text-rose-700">Failed</div>
                  <div className="text-base font-extrabold text-rose-700">{reportCampaign.failedCount || 0}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] font-bold uppercase text-amber-700">Skipped DND</div>
                  <div className="text-base font-extrabold text-amber-700">{reportCampaign.skippedDndCount || 0}</div>
                </div>
              </div>

              {(reportCampaign.recipients || []).length === 0 ? (
                <div className="p-8 rounded-2xl border border-slate-200 bg-slate-50 text-center text-xs text-slate-500">
                  No matching recipients with 10-digit WhatsApp numbers were dispatched in this segment yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {(reportCampaign.recipients || []).map((rec, recIdx) => {
                    const isOptedOut = rec.status === 'opted_out';
                    return (
                      <div
                        key={`${rec.recipientId || 'csv'}-${rec.phone}-${recIdx}`}
                        className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-brand-navy">
                              {rec.contactName}
                            </span>
                            {rec.company && (
                              <span className="text-slate-500">· {rec.company}</span>
                            )}
                            <span className="font-mono text-[11px] text-slate-600">
                              {rec.phone}
                            </span>
                          </div>
                          {rec.replyPreview && (
                            <p className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded inline-block">
                              Reply: &ldquo;{rec.replyPreview}&rdquo;
                            </p>
                          )}
                          {rec.error && (
                            <p className="text-[11px] text-rose-600">
                              {rec.error}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                            {rec.deliveryProvider === 'meta_cloud'
                              ? 'Meta Cloud'
                              : rec.deliveryProvider === 'skipped_dnd'
                                ? 'DND Skipped'
                                : 'CRM Inbox'}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              rec.status === 'replied'
                                ? 'bg-indigo-100 text-indigo-700'
                                : rec.status === 'read'
                                  ? 'bg-sky-100 text-sky-700'
                                  : rec.status === 'delivered'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : rec.status === 'failed'
                                      ? 'bg-rose-100 text-rose-700'
                                      : rec.status === 'opted_out'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {rec.status}
                          </span>
                          <button
                            type="button"
                            disabled={optOutPhoneBusy === rec.phone}
                            onClick={() =>
                              handleToggleOptOut(
                                reportCampaign.id,
                                rec.phone,
                                !isOptedOut,
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold disabled:opacity-50 ${
                              isOptedOut
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            }`}
                          >
                            {optOutPhoneBusy === rec.phone
                              ? 'Updating...'
                              : isOptedOut
                                ? 'Re-Subscribe'
                                : 'Mark DND'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
