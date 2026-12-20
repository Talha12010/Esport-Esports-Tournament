import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import App from '@/App';

const auth = vi.hoisted(() => ({
  isAdmin: true,
  hasRole: vi.fn((...roles: string[]) => roles.includes('admin')),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, name: 'Ada Admin', username: 'ada', email_verified: true },
    loading: false,
    isAdmin: auth.isAdmin,
    isOrganizer: false,
    hasRole: auth.hasRole,
    logout: vi.fn(),
  }),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();

  const stats = {
    users: { total: 0, active: 0, suspended: 0, new_last_30_days: 0 },
    teams: { total: 0, active: 0 },
    tournaments: { total: 0, live: 0, registration_open: 0, completed: 0 },
    matches: { total: 0, live: 0, awaiting_result: 0 },
    platform: {
      revenue_total: 0,
      pending_refunds: 0,
      pending_refund_amount: 0,
      pending_payouts: 0,
      pending_payout_amount: 0,
      open_disputes: 0,
      pending_sponsors: 0,
      open_reports: 0,
    },
    charts: { registrations_by_day: {}, matches_by_day: {} },
    recent_users: [],
    recent_tournaments: [],
  };

  return {
    ...actual,
    apiGet: vi.fn(async (url: string) => {
      if (url.includes('unread-count')) {
        return { count: 0 };
      }
      if (url.includes('/admin/dashboard')) {
        return stats;
      }
      if (url.includes('/rankings/me')) {
        return { player: [], teams: [] };
      }
      return [];
    }),
    apiPage: vi.fn(async () => ({ data: [] })),
    apiPost: vi.fn(async () => ({})),
    apiPut: vi.fn(async () => ({})),
    apiPatch: vi.fn(async () => ({})),
    apiDelete: vi.fn(async () => ({})),
    apiUpload: vi.fn(async () => ({})),
  };
});

function renderApp(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const adminPages: Array<[string, RegExp]> = [
  ['/dashboard/admin', /platform health|overview|dashboard/i],
  ['/dashboard/admin/tournaments', /Review organizer events/i],
  ['/dashboard/admin/teams', /Moderate organizations/i],
  ['/dashboard/admin/games', /Manage supported titles/i],
  ['/dashboard/admin/sponsors', /Review sponsor profiles/i],
  ['/dashboard/admin/news', /Publish platform announcements/i],
  ['/dashboard/admin/payments', /Audit entry fees/i],
  ['/dashboard/admin/reports', /Triage player, team, and tournament reports/i],
];

describe('admin routes', () => {
  it.each(adminPages)('renders %s for administrators', async (path, content) => {
    renderApp(path);

    expect(await screen.findByText(content, undefined, { timeout: 5000 })).toBeInTheDocument();
  });

  it('redirects unauthorized users away from admin routes', async () => {
    auth.isAdmin = false;
    auth.hasRole.mockImplementation((...roles: string[]) => roles.includes('player'));

    renderApp('/dashboard/admin/games');

    expect(await screen.findByText(/Welcome back/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText(/Manage supported titles/i)).not.toBeInTheDocument();

    auth.isAdmin = true;
    auth.hasRole.mockImplementation((...roles: string[]) => roles.includes('admin'));
  });
});
