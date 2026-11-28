/**
 * WhatsApp integration layer (PLACEHOLDER — nothing here sends real messages yet).
 *
 * WHY A BACKEND IS REQUIRED
 * -------------------------
 * The official WhatsApp Business Platform (Cloud API) needs a secret access token.
 * A token placed in browser code can be read by anyone who opens the website, so it
 * must NEVER be stored in this frontend, in LocalStorage, or in a GitHub repository.
 * The correct design is:
 *
 *   Browser (this dashboard)  ──►  Your secure backend  ──►  WhatsApp Cloud API
 *                                   (holds the token)
 *
 * This file only describes how the dashboard will talk to that future backend.
 * Set VITE_BACKEND_URL (see README) once the backend exists. Until then every function
 * reports "not connected" and the rest of the dashboard keeps working on its own.
 *
 * BUSINESS-INITIATED MESSAGES
 * ---------------------------
 * Messages that a business starts (greetings, offers, announcements) must use a message
 * TEMPLATE that WhatsApp has approved, and only go to customers who agreed to receive them.
 * Free-form text can only be sent inside the 24-hour window after a customer messages you.
 */

import { slugify, toTemplateBody } from '../utils/formatters';

const BACKEND_URL = String(import.meta.env?.VITE_BACKEND_URL || '').replace(/\/+$/, '');

export const isBackendConfigured = () => BACKEND_URL.length > 0;

export class WhatsAppApiError extends Error {
  constructor(message, { code = 'UNKNOWN', status = 0, details = null } = {}) {
    super(message);
    this.name = 'WhatsAppApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  if (!isBackendConfigured()) {
    throw new WhatsAppApiError('The WhatsApp connection has not been set up yet.', { code: 'NOT_CONFIGURED' });
  }
  let response;
  try {
    response = await fetch(`${BACKEND_URL}${path}`, {
      credentials: 'include',
      ...options,
      headers: { Accept: 'application/json', ...(options.headers || {}) },
    });
  } catch {
    throw new WhatsAppApiError('Could not reach the messaging server. Please check your internet connection.', {
      code: 'NETWORK',
    });
  }
  let body = null;
  try {
    body = await response.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!response.ok) {
    throw new WhatsAppApiError(body?.message || `The messaging server returned an error (${response.status}).`, {
      code: body?.code || 'HTTP_ERROR',
      status: response.status,
      details: body,
    });
  }
  return body;
}

/** Turns any error into a short message a business owner can understand. */
export function handleApiError(error) {
  if (error instanceof WhatsAppApiError) {
    const friendly = {
      NOT_CONFIGURED: 'WhatsApp is not connected yet. You can still prepare campaigns.',
      NETWORK: 'We could not reach the messaging server. Please try again in a moment.',
      TEMPLATE_NOT_APPROVED: 'WhatsApp has not approved this message template yet.',
      RATE_LIMITED: 'Too many messages were requested at once. Please wait a few minutes and try again.',
    };
    return {
      code: error.code,
      message: friendly[error.code] || error.message,
      retryable: ['NETWORK', 'RATE_LIMITED'].includes(error.code) || error.status >= 500,
    };
  }
  return { code: 'UNKNOWN', message: 'Something went wrong. Please try again.', retryable: true };
}

/**
 * 1) Check the API connection.
 * Expected backend: GET /api/whatsapp/status -> { connected: boolean, displayPhoneNumber?: string }
 */
export async function checkConnection() {
  if (!isBackendConfigured()) {
    return {
      connected: false,
      state: 'not_configured',
      message: 'Not connected. The secure messaging backend has not been set up yet.',
    };
  }
  try {
    const data = await request('/api/whatsapp/status');
    return {
      connected: Boolean(data?.connected),
      state: data?.connected ? 'connected' : 'disconnected',
      message: data?.connected ? 'Connected to WhatsApp Business.' : 'The server is reachable but WhatsApp is not connected.',
      phoneNumber: data?.displayPhoneNumber || '',
    };
  } catch (error) {
    return { connected: false, state: 'error', message: handleApiError(error).message };
  }
}

/**
 * 2) Upload an image or PDF.
 * Expected backend: POST /api/whatsapp/media (multipart "file") -> { mediaId: string }
 */
export async function uploadMedia(file) {
  const form = new FormData();
  form.append('file', file);
  const data = await request('/api/whatsapp/media', { method: 'POST', body: form });
  return { mediaId: data.mediaId };
}

/**
 * Describes the template WhatsApp must approve for a campaign.
 * Meta decides the final category during approval; this is only a sensible starting point.
 */
export function buildTemplateRequest(campaign) {
  return {
    name: slugify(campaign.name) || 'campaign_template',
    language: 'en',
    category: campaign.category === 'general' ? 'UTILITY' : 'MARKETING',
    components: [
      ...(campaign.media ? [{ type: 'HEADER', format: campaign.media.kind === 'pdf' ? 'DOCUMENT' : 'IMAGE' }] : []),
      { type: 'BODY', text: toTemplateBody(campaign.message) },
    ],
  };
}

/**
 * 3) Send an APPROVED template to opted-in customers.
 * Expected backend: POST /api/campaigns/:id/send
 * The dashboard UI does not call this yet: sending is intentionally disabled in this stage.
 */
export async function sendTemplateMessages({ campaignId, templateName, language = 'en', mediaId, recipientIds }) {
  if (!Array.isArray(recipientIds) || recipientIds.length === 0) {
    throw new WhatsAppApiError('There are no recipients to send to.', { code: 'NO_RECIPIENTS' });
  }
  return request(`/api/campaigns/${encodeURIComponent(campaignId)}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ templateName, language, mediaId, recipientIds }),
  });
}

/**
 * 4) Read delivery results. Only numbers returned by WhatsApp (via the backend) may be shown as delivered.
 * Expected backend: GET /api/campaigns/:id/status -> { sent, delivered, read, failed, status }
 */
export async function getMessageStatus(campaignId) {
  return request(`/api/campaigns/${encodeURIComponent(campaignId)}/status`);
}
