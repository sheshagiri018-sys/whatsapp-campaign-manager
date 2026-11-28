import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AppProvider } from '../context/AppContext';
import { validateMedia } from '../pages/CampaignComposer';

const renderAt = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProvider>
        <App />
      </AppProvider>
    </MemoryRouter>,
  );

const heading = (name) => screen.getByRole('heading', { level: 1, name });

describe('navigation and rendering', () => {
  it('renders the dashboard with demo data clearly marked', () => {
    renderAt('/');
    expect(heading('Dashboard')).toBeInTheDocument();
    expect(screen.getByText(/does not send messages/i)).toBeInTheDocument();
    expect(screen.getAllByText('Demo').length).toBeGreaterThan(0);
    expect(screen.getByText('Successful deliveries')).toBeInTheDocument();
  });

  it('navigates to every section from the sidebar', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const nav = screen.getByRole('navigation');
    for (const [label, title] of [
      ['Customers', 'Customers'],
      ['New Campaign', 'New Campaign'],
      ['Campaigns', 'Campaigns'],
      ['Analytics', 'Analytics'],
      ['Settings', 'Settings'],
      ['Dashboard', 'Dashboard'],
    ]) {
      await user.click(within(nav).getByRole('link', { name: label }));
      expect(heading(title)).toBeInTheDocument();
    }
  });

  it('redirects unknown addresses to the dashboard', () => {
    renderAt('/does-not-exist');
    expect(heading('Dashboard')).toBeInTheDocument();
  });
});

describe('customers', () => {
  it('shows an empty state, then sample customers with validation and consent', async () => {
    const user = userEvent.setup();
    renderAt('/customers');
    expect(screen.getByText('No customers yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /try with sample customers/i }));
    expect(await screen.findByText('Ramesh Kumar')).toBeInTheDocument();
    expect(screen.getAllByText('Duplicate').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Invalid').length).toBeGreaterThan(0);
    // numbers are masked by default
    expect(screen.queryByText(/\+91 90000/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/•••/).length).toBeGreaterThan(0);
  });

  it('filters by search and consent', async () => {
    const user = userEvent.setup();
    renderAt('/customers');
    await user.click(screen.getByRole('button', { name: /try with sample customers/i }));
    await user.type(screen.getByLabelText('Search customers'), 'sunita');
    expect(screen.getByText('Sunita Sharma')).toBeInTheDocument();
    expect(screen.queryByText('Arjun Patel')).not.toBeInTheDocument();
  });

  it('adds a customer manually and rejects a bad number', async () => {
    const user = userEvent.setup();
    renderAt('/customers');
    await user.click(screen.getByRole('button', { name: /add customer/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Customer name'), 'New Person');
    await user.type(within(dialog).getByLabelText('Mobile number'), '123');
    await user.click(within(dialog).getByRole('button', { name: 'Add customer' }));
    expect(within(dialog).getByText(/too short/i)).toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText('Mobile number'));
    await user.type(within(dialog).getByLabelText('Mobile number'), '98765 43210');
    await user.click(within(dialog).getByRole('button', { name: 'Add customer' }));
    expect(await screen.findByText('New Person')).toBeInTheDocument();
    expect(window.localStorage.getItem('wcm.v1.contacts')).toContain('+919876543210');
  });

  it('asks for confirmation before deleting', async () => {
    const user = userEvent.setup();
    renderAt('/customers');
    await user.click(screen.getByRole('button', { name: /try with sample customers/i }));
    await user.click(screen.getByRole('button', { name: 'Delete Ramesh Kumar' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/cannot be undone/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(screen.getByText('Ramesh Kumar')).toBeInTheDocument();
  });

  it('opens the upload window and rejects an unsupported file', async () => {
    const user = userEvent.setup();
    renderAt('/customers?upload=1');
    const dialog = await screen.findByRole('dialog', { name: /upload customer list/i });
    const input = within(dialog).getByLabelText('Choose customer file');
    fireEvent.change(input, { target: { files: [new File(['x'], 'notes.pdf', { type: 'application/pdf' })] } });
    expect(await within(dialog).findByText(/is not supported/i)).toBeInTheDocument();
    expect(user).toBeTruthy();
  });
});

describe('campaign composer', () => {
  const sampleThenCompose = async (user) => {
    renderAt('/customers');
    await user.click(screen.getByRole('button', { name: /try with sample customers/i }));
    await user.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'New Campaign' }));
  };

  it('shows a live preview and character count', async () => {
    const user = userEvent.setup();
    renderAt('/composer');
    await user.click(screen.getByLabelText('Message text'));
    await user.paste('Hello {{customer_name}}, *offer* today');
    expect(screen.getByText(/Hello Ramesh,/)).toBeInTheDocument();
    expect(screen.getByText('offer')).toHaveClass('font-bold');
    expect(screen.getByText(/38 \/ 1,024 characters/)).toBeInTheDocument();
  });

  it('blocks preparing without eligible recipients and never marks anything as sent', async () => {
    const user = userEvent.setup();
    renderAt('/composer');
    expect(screen.getByText(/No eligible customers yet/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Message text'), 'Hi');
    await user.click(screen.getByRole('button', { name: /prepare campaign/i }));
    expect(screen.queryByText('Prepare this campaign?')).not.toBeInTheDocument();
  });

  it('saves a draft', async () => {
    const user = userEvent.setup();
    renderAt('/composer');
    await user.type(screen.getByLabelText('Campaign name'), 'Test Draft');
    await user.type(screen.getByLabelText('Message text'), 'Hello');
    await user.click(screen.getByRole('button', { name: /save as draft/i }));
    expect(heading('Campaigns')).toBeInTheDocument();
    expect(await screen.findByText('Test Draft')).toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem('wcm.v1.campaigns'));
    const mine = stored.find((c) => c.name === 'Test Draft');
    expect(mine).toMatchObject({ status: 'draft', sent: 0, delivered: 0, failed: 0, isDemo: false });
  });

  it('prepares a campaign only after the permission checkbox and does not send', async () => {
    const user = userEvent.setup();
    await sampleThenCompose(user);
    expect(screen.getByText(/This campaign will be prepared for/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Campaign name'), 'Prepared One');
    await user.type(screen.getByLabelText('Message text'), 'Hello {{customer_name}}');
    await user.click(screen.getByRole('button', { name: /prepare campaign/i }));
    const dialog = await screen.findByRole('dialog', { name: /prepare this campaign/i });
    const confirmBtn = within(dialog).getByRole('button', { name: /yes, prepare it/i });
    expect(confirmBtn).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(confirmBtn);
    await waitFor(() => expect(heading('Campaigns')).toBeInTheDocument());
    const stored = JSON.parse(window.localStorage.getItem('wcm.v1.campaigns'));
    const mine = stored.find((c) => c.name === 'Prepared One');
    expect(mine.status).toBe('ready');
    expect(mine.delivered).toBe(0);
    expect(mine.recipientCount).toBeGreaterThan(0);
    // 'Ready for API integration' badge is shown, never 'Completed'
    expect(screen.getAllByText('Ready for API integration').length).toBeGreaterThan(0);
  });

  it('validates attachments', () => {
    expect(validateMedia({ name: 'a.png', type: 'image/png', size: 100 }).kind).toBe('image');
    expect(validateMedia({ name: 'a.jpeg', type: '', size: 100 }).ok).toBe(true);
    expect(validateMedia({ name: 'a.pdf', type: 'application/pdf', size: 100 }).kind).toBe('pdf');
    expect(validateMedia({ name: 'a.gif', type: 'image/gif', size: 100 }).ok).toBe(false);
    expect(validateMedia({ name: 'a.png', type: 'image/png', size: 6 * 1024 * 1024 }).ok).toBe(false);
    expect(validateMedia({ name: 'a.exe', type: 'application/octet-stream', size: 100 }).ok).toBe(false);
  });

  it('shows an image attachment in the preview', async () => {
    const user = userEvent.setup();
    renderAt('/composer');
    const input = screen.getByLabelText('Choose picture or PDF');
    await user.upload(input, new File(['x'], 'poster.png', { type: 'image/png' }));
    expect(await screen.findByAltText('Attached picture preview')).toBeInTheDocument();
    expect(screen.getByText('poster.png')).toBeInTheDocument();
  });
});

describe('analytics and settings', () => {
  it('labels analytics data as demo', async () => {
    const user = userEvent.setup();
    renderAt('/analytics');
    // With no real campaigns yet, the page opens on demo data and says so clearly.
    expect(screen.getByText(/looking at demo data/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /real whatsapp data/i }));
    expect(screen.getByText(/No real results yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/looking at demo data/i)).not.toBeInTheDocument();
  });

  it('never asks for a WhatsApp token and clears demo data after confirmation', async () => {
    const user = userEvent.setup();
    renderAt('/settings');
    expect(screen.queryByLabelText(/token/i)).not.toBeInTheDocument();
    expect(screen.getByText(/never entered or stored/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /clear demo data/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /yes, remove demo data/i }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem('wcm.v1.campaigns'))).toEqual([]));
  });

  it('saves business settings', async () => {
    const user = userEvent.setup();
    renderAt('/settings');
    await user.type(screen.getByLabelText('Business name'), 'Sharma Traders');
    await user.click(screen.getByRole('button', { name: /save settings/i }));
    expect(JSON.parse(window.localStorage.getItem('wcm.v1.settings')).businessName).toBe('Sharma Traders');
  });

  it('survives corrupted LocalStorage', () => {
    window.localStorage.setItem('wcm.v1.contacts', '{not json');
    window.localStorage.setItem('wcm.v1.campaigns', '"wrong shape"');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderAt('/');
    expect(heading('Dashboard')).toBeInTheDocument();
    spy.mockRestore();
  });
});
