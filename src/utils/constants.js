export const CONSENT = {
  OPTED_IN: 'opted_in',
  NOT_CONFIRMED: 'not_confirmed',
  OPTED_OUT: 'opted_out',
};

export const CONSENT_LABELS = {
  opted_in: 'Opted in',
  not_confirmed: 'Not confirmed',
  opted_out: 'Opted out',
};

export const CAMPAIGN_STATUS = {
  DRAFT: 'draft',
  READY: 'ready',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
};

export const STATUS_LABELS = {
  draft: 'Draft',
  ready: 'Ready for API integration',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
};

export const CATEGORIES = [
  { value: 'festival', label: 'Festival greeting' },
  { value: 'promotional', label: 'Promotional offer' },
  { value: 'announcement', label: 'Business announcement' },
  { value: 'product_update', label: 'Product update' },
  { value: 'general', label: 'General notification' },
];

export const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]));

export const MAX_MESSAGE_LENGTH = 1024;

export const MEDIA_RULES = {
  image: { label: 'Image (JPG or PNG)', maxBytes: 5 * 1024 * 1024, maxLabel: '5 MB' },
  pdf: { label: 'PDF document', maxBytes: 100 * 1024 * 1024, maxLabel: '100 MB' },
};

export const EMOJIS = [
  '😊', '🙏', '🎉', '🪔', '🎁', '🛍️', '✨', '❤️', '👍', '🌟', '🔥', '💐',
  '📢', '🎊', '☀️', '🌸', '🙌', '😍', '💯', '📦', '🎂', '🌙', '🎄', '🤝',
];

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
