import axios from 'axios';

const publicHttp = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

export async function submitPublicContactInquiryApi(payload: {
  name: string;
  company: string;
  email: string;
  phone?: string;
  topic?: string;
  message: string;
}): Promise<{
  inquiryId: string;
  name: string;
  company: string;
  email: string;
  topic: string;
  submittedAt: string;
}> {
  const { data } = await publicHttp.post('/public/contact/inquiries', payload);
  return data;
}

export interface PublicContactSlotsResponse {
  dateYmd: string;
  timezone: string;
  durationMinutes: number;
  closedReason: string;
  slots: Array<{
    time24: string;
    label: string;
    available: boolean;
  }>;
}

export interface PublicContactBookSlotResponse {
  inquiryId: string;
  bookingRef: string;
  dateYmd: string;
  time24: string;
  slotLabel: string;
  durationMinutes: number;
  company: string;
  name: string;
  email: string;
  icsContent: string;
}

export async function fetchPublicContactSlotsApi(
  dateYmd?: string,
): Promise<PublicContactSlotsResponse> {
  const { data } = await publicHttp.get<PublicContactSlotsResponse>(
    '/public/contact/slots',
    {
      params: {
        ...(dateYmd ? { date: dateYmd } : {}),
        _t: Date.now(),
      },
    },
  );
  return data;
}

export async function bookPublicContactSlotApi(
  inquiryId: string,
  payload: { dateYmd: string; time24: string },
): Promise<PublicContactBookSlotResponse> {
  const { data } = await publicHttp.post<PublicContactBookSlotResponse>(
    `/public/contact/inquiries/${inquiryId}/book-slot`,
    payload,
  );
  return data;
}
