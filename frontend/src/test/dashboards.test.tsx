import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import App from '@/App';
import type { GameMatch, Registration, Team } from '@/types';

const auth = vi.hoisted(() => ({
  roles: ['player'] as string[],
  user: { id: 7, name: 'Ace Player', username: 'ace', email: 'ace@arenax.gg', email_verified: true },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: auth.user,
    loading: false,
    isAdmin: auth.roles.includes('admin') || auth.roles.includes('super_admin'),
    isOrganizer: auth.roles.includes('organizer'),
    hasRole: (...roles: string[]) => roles.some((role) => auth.roles.includes(role)),
    logout: vi.fn(),
  }),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();

  const sampleTeam: Team = {
    id: 3,
    name: 'Neon Vipers',
    slug: 'neon-vipers',
    status: 'active',
    roster_locked: false,
    game: { id: 1, name: 'Valorant', slug: 'valorant' },
  };

  const sampleMatch: GameMatch = {
    id: 10,
    tournament_id: 1,
    round: 1,
    position: 1,
    status: 'scheduled',
    label: 'Quarterfinal 1',
    scheduled_at: '2026-12-20T18:00:00Z',
    tournament: {
      id: 1,
      organizer_id: 1,
      game_id: 1,
      title: 'Valorant Ascension Cup',
      slug: 'valorant-ascension-cup',
      status: 'registration_open',
      format: 'single_elimination',
    } as GameMatch['tournament'],
    participants: [],
  };

  const sampleRegistration: Registration = {
    id: 5,
    tournament_id: 1,
    status: 'approved',
    payment_status: 'not_required',
    tournament: sampleMatch.tournament as Registration['tournament'],
  } as Registration;

  const organizerDashboard = {
    tournaments: { total: 4, live: 1, registration_open: 2, draft: 1, completed: 0 },
    registrations: { pending: 3, approved: 12, waitlisted: 1, total: 16 },
    matches: { total: 8, live: 1, awaiting_result: 2 },
    revenue: 450,
    open_disputes: 1,
    registrations_by_day: { '2026-12-16': 2 },
    upcoming_matches: [],
    pending_registrations: [],
    recent_disputes: [],
  };

  const page = <T,>(data: T[], total = data.length) => ({
    data,
    meta: { current_page: 1, last_page: 1, per_page: data.length, total },
  });

  return {
    ...actual,
    apiGet: vi.fn(async (url: string) => {
      if (url.includes('unread-count')) return { count: 3 };
      if (url.includes('/rankings/me')) {
        return {
          player: [
            { id: 1, subject_type: 'user', subject_id: 7, scope: 'global', points: 980, rank: 14 },
          ],
          teams: [],
        };
      }
      if (url.includes('/teams/mine')) return [sampleTeam];
      if (url.includes('/team-invitations')) return [];
      if (url.includes('/organizer/dashboard')) return organizerDashboard;
      if (url.includes('/sponsors/mine')) return null;
      if (url.includes('/sponsorship-packages')) return [];
      return null;
    }),
    apiPage: vi.fn(async (url: string) => {
      if (url.includes('/matches/mine')) return page([sampleMatch], 1);
      if (url.includes('/my/registrations')) return page([sampleRegistration], 1);
      if (url.includes('/tournaments')) return page([], 0);
      if (url.includes('/disputes')) return page([], 0);
      if (url.includes('/games')) return page([{ id: 1, name: 'Valorant', slug: 'valorant' }], 1);
      return page([]);
    }),
    apiPost: vi.fn(async () => ({})),
    apiPut: vi.fn(async () => ({})),
    apiPatch: vi.fn(async () => ({})),
    apiDelete: vi.fn(async () => ({})),
    apiUpload: vi.fn(async () => ({})),
    downloadFile: vi.fn(async () => undefined),
  };
});

function renderApp(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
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

describe('player dashboard', () => {
  it('renders the overview with welcome, stats, and next match', async () => {
    auth.roles = ['player'];
    renderApp('/dashboard');

    expect(await screen.findByText(/Welcome back, Ace/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/Your matches, teams, and competition status at a glance\./)).toBeInTheDocument();
    expect(await screen.findByText(/Live matches/)).toBeInTheDocument();
    expect(await screen.findByText(/Active registrations/)).toBeInTheDocument();
    expect((await screen.findAllByText(/Valorant Ascension Cup/)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/Quarterfinal 1/)).toBeInTheDocument();
    expect(await screen.findByText(/Neon Vipers/)).toBeInTheDocument();
    expect(await screen.findByText(/Unread notifications/)).toBeInTheDocument();
  });

  it('renders the matches console', async () => {
    auth.roles = ['player'];
    renderApp('/dashboard/matches');

    expect(await screen.findByRole('heading', { name: 'My matches' })).toBeInTheDocument();
    expect(await screen.findByText(/Valorant Ascension Cup/)).toBeInTheDocument();
  });

  it('renders the teams workspace', async () => {
    auth.roles = ['player'];
    renderApp('/dashboard/teams');

    expect(await screen.findByRole('heading', { name: 'My teams' })).toBeInTheDocument();
    expect(await screen.findByText(/Neon Vipers/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /create team|new team/i })).toBeInTheDocument();
  });
});

describe('organizer hub', () => {
  it('renders tournament operations with stats and export controls', async () => {
    auth.roles = ['organizer'];
    renderApp('/dashboard/organizer');

    expect(await screen.findByText(/Tournament operations/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/Publish events, approve entrants, run brackets, and settle prizes\./)).toBeInTheDocument();
    expect(await screen.findByText(/Export analytics/)).toBeInTheDocument();
    expect(await screen.findByText(/New tournament/)).toBeInTheDocument();
    expect(await screen.findByText(/Pending registrations/)).toBeInTheDocument();
    expect(await screen.findByText(/Entry revenue/)).toBeInTheDocument();
    expect(await screen.findByText(/No tournaments yet/i)).toBeInTheDocument();
  });

  it('redirects non-organizers away from the organizer hub', async () => {
    auth.roles = ['player'];
    renderApp('/dashboard/organizer');

    expect(await screen.findByText(/Welcome back, Ace/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText(/Tournament operations/i)).not.toBeInTheDocument();
    auth.roles = ['organizer'];
  });
});

describe('referee console', () => {
  it('renders assignment stats, match cards, and dispute tab', async () => {
    auth.roles = ['referee'];
    renderApp('/dashboard/referee');

    expect(await screen.findByText(/Referee console/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/Start matches, verify results, and resolve disputes assigned to you\./)).toBeInTheDocument();
    expect(await screen.findByText(/Assigned matches/)).toBeInTheDocument();
    expect(await screen.findByText(/Open disputes/)).toBeInTheDocument();
    expect(await screen.findByText(/Valorant Ascension Cup/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /open console/i })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /^disputes$/i })).toBeInTheDocument();
  });

  it('redirects users without referee permissions', async () => {
    auth.roles = ['player'];
    renderApp('/dashboard/referee');

    expect(await screen.findByText(/Welcome back, Ace/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText(/Referee console/i)).not.toBeInTheDocument();
    auth.roles = ['referee'];
  });
});

describe('sponsor hub', () => {
  it('renders the sponsor profile onboarding form when no profile exists', async () => {
    auth.roles = ['sponsor'];
    renderApp('/dashboard/sponsor');

    expect(await screen.findByText(/Sponsor hub/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/Discover sponsorship packages, apply to events, and track campaign approvals\./)).toBeInTheDocument();
    expect(await screen.findByText(/Create sponsor profile/)).toBeInTheDocument();
    expect(await screen.findByLabelText(/Company name/i)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /submit|apply/i })).toBeInTheDocument();
  });

  it('redirects users without sponsor permissions', async () => {
    auth.roles = ['player'];
    renderApp('/dashboard/sponsor');

    expect(await screen.findByText(/Welcome back, Ace/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText(/Sponsor hub/i)).not.toBeInTheDocument();
    auth.roles = ['sponsor'];
  });
});
