import { CONSENT } from './constants';

/**
 * DEMO DATA ONLY.
 * Everything created here carries `isDemo: true` so the app can label it clearly
 * and "Clear demo data" in Settings can remove it. None of it is real WhatsApp data.
 */

const DAY = 24 * 60 * 60 * 1000;

export function makeDemoCampaigns() {
  const now = Date.now();
  const make = (key, name, category, daysAgo, recipients, sent, delivered, failed, status, message) => ({
    id: `demo-${key}`,
    name,
    category,
    message,
    media: null,
    recipientMode: 'all',
    selectedIds: [],
    groupKeys: [],
    recipientCount: recipients,
    status,
    sent,
    delivered,
    failed,
    isDemo: true,
    templateStatus: 'not_submitted',
    createdAt: new Date(now - daysAgo * DAY).toISOString(),
    updatedAt: new Date(now - daysAgo * DAY).toISOString(),
  });

  return [
    make('diwali', 'Diwali Greetings', 'festival', 28, 1820, 1820, 1764, 56, 'completed',
      'Happy Diwali, {{customer_name}}! 🪔\nWishing you and your family light, joy and prosperity.\n_Thank you for being with us._'),
    make('winter', 'Winter Collection Offer', 'promotional', 62, 1790, 1790, 1701, 89, 'completed',
      'Hello {{customer_name}}, our *Winter Collection* is here! Enjoy *10% off* this week. 🛍️'),
    make('new-year', 'New Year Wishes', 'festival', 90, 1750, 1750, 1698, 52, 'completed',
      'Happy New Year, {{customer_name}}! 🎉 Thank you for your support this year.'),
    make('holi', 'Holi Greetings', 'festival', 150, 1700, 1700, 1655, 45, 'completed',
      'Wishing you a colourful and joyful Holi, {{customer_name}}! 🌸'),
    make('product', 'New Product Launch', 'product_update', 12, 1840, 1840, 1503, 337, 'failed',
      'Hi {{customer_name}}, we have launched a new range of products. Visit us to see more!'),
    make('stock', 'Stock Clearance Sale', 'promotional', 3, 1860, 940, 0, 0, 'processing',
      'Hello {{customer_name}}, our *Stock Clearance Sale* starts today. Limited stock! 🔥'),
  ];
}

const NAMES = [
  'Ramesh Kumar', 'Sunita Sharma', 'Arjun Patel', 'Meena Iyer', 'Vikram Singh', 'Priya Nair',
  'Anil Gupta', 'Kavita Joshi', 'Suresh Reddy', 'Deepa Menon', 'Rahul Verma', 'Anjali Desai',
  'Mohan Das', 'Lakshmi Rao', 'Sanjay Mehta', 'Pooja Bansal', 'Harish Chandra', 'Nisha Kapoor',
];

export function makeDemoContacts(makeId) {
  const now = new Date().toISOString();
  const rows = NAMES.map((name, i) => {
    const phone = `+91900000${String(1000 + i * 7).padStart(4, '0')}`;
    let consent = CONSENT.OPTED_IN;
    if (i % 4 === 1) consent = CONSENT.NOT_CONFIRMED;
    if (i % 9 === 8) consent = CONSENT.OPTED_OUT;
    return { name, phone, rawPhone: phone, valid: true, reason: '', consent };
  });
  // One duplicate and two invalid examples so every status can be seen.
  rows.push({ name: 'Ramesh Kumar (again)', phone: rows[0].phone, rawPhone: rows[0].phone, valid: true, reason: '', consent: CONSENT.NOT_CONFIRMED });
  rows.push({ name: 'Short Number Example', phone: '', rawPhone: '98765', valid: false, reason: 'Too short: Indian mobile numbers have 10 digits (found 5)', consent: CONSENT.NOT_CONFIRMED });
  rows.push({ name: 'Missing Number Example', phone: '', rawPhone: '', valid: false, reason: 'Mobile number is missing', consent: CONSENT.NOT_CONFIRMED });

  return rows.map((r) => ({
    id: makeId(),
    ...r,
    source: 'Demo data',
    addedAt: now,
    isDemo: true,
  }));
}
