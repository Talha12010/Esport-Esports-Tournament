import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import App from '@/App';
import type { Game, NewsPost, Ranking, Tournament } from '@/types';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    isAdmin: false,
    isOrganizer: false,
    hasRole: () => false,
    logout: vi.fn(),
  }),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();

  const sampleGame: Game = {
    id: 1,
    name: 'Valorant',
    slug: 'valorant',
    tournaments_count: 3,
  };

  const sampleTournament: Tournament = {
    id: 1,
    organizer_id: 1,
    game_id: 1,
    title: 'Valorant Ascension Cup',
    slug: 'valorant-ascension-cup',
    status: 'registration_open',
    format: 'single_elimination',
    participant_type: 'team',
    max_participants: 16,
    participants_count: 8,
    entry_fee: 0,
    prize_pool: 5000,
    currency: 'USD',
    starts_at: '2026-12-20T18:00:00Z',
    game: sampleGame,
    is_featured: true,
  };

  const sampleRanking: Ranking = {
    id: 1,
    subject_type: 'user',
    subject_id: 1,
    scope: 'global',
    points: 1200,
    rank: 1,
    previous_rank: 2,
    subject: { id: 1, name: 'Ace Striker', username: 'ace' } as Ranking['subject'],
  };

  const sampleNews: NewsPost = {
    id: 1,
    title: 'Season kick-off announced',
    slug: 'season-kick-off-announced',
    excerpt: 'The circuit returns.',
  };

  const page = <T,>(data: T[], total = data.length) => ({
    data,
    meta: { current_page: 1, last_page: 1, per_page: data.length, total },
  });

  return {
    ...actual,
    apiGet: vi.fn(async (url: string) => {
      if (url.includes('/matches/live')) return [];
      if (url.includes('unread-count')) return { count: 0 };
      if (url.includes('/rankings/me')) return { player: [], teams: [] };
      return null;
    }),
    apiPage: vi.fn(async (url: string) => {
      if (url.includes('/tournaments')) return page([sampleTournament], 12);
      if (url.includes('/games')) return page([sampleGame], 4);
      if (url.includes('/rankings/players')) return page([sampleRanking], 42);
      if (url.includes('/rankings/teams')) return page([], 0);
      if (url.includes('/news')) return page([sampleNews], 1);
      if (url.includes('/players')) return page([], 0);
      if (url.includes('/teams')) return page([], 0);
      if (url.includes('/sponsors')) return page([], 0);
      if (url.includes('/matches')) return page([], 0);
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

describe('public pages', () => {
  it('renders the homepage hero, featured tournaments, and community stats', async () => {
    renderApp('/');

    expect(await screen.findByText(/The arena never/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/Featured tournaments/i)).toBeInTheDocument();
    expect(await screen.findByText(/Valorant Ascension Cup/)).toBeInTheDocument();
    expect(await screen.findByText(/Top players/i)).toBeInTheDocument();
    expect(await screen.findByText(/Ace Striker/)).toBeInTheDocument();
    expect(await screen.findByText(/Ready to run your own cup\?/i)).toBeInTheDocument();
  });

  it('renders the tournaments explorer with filters and cards', async () => {
    renderApp('/tournaments');

    expect(await screen.findByRole('heading', { name: 'Tournaments' })).toBeInTheDocument();
    expect(await screen.findByPlaceholderText(/Search tournaments/i)).toBeInTheDocument();
    expect(await screen.findByText(/All games/i)).toBeInTheDocument();
    expect(await screen.findByText(/Valorant Ascension Cup/)).toBeInTheDocument();
    expect(await screen.findByText(/View cup/i)).toBeInTheDocument();
  });

  it('shows the empty state when no tournaments match filters', async () => {
    const { apiPage } = await import('@/lib/api');
    vi.mocked(apiPage).mockImplementation(async (url: string) => {
      if (url.includes('/games')) {
        return { data: [{ id: 1, name: 'Valorant', slug: 'valorant' }], meta: undefined };
      }
      return { data: [], meta: undefined };
    });

    renderApp('/tournaments');

    expect(await screen.findByText(/No tournaments found/i, undefined, { timeout: 5000 })).toBeInTheDocument();
  });

  it('renders the game directory with configured titles', async () => {
    renderApp('/games');

    expect(await screen.findByRole('heading', { name: 'Games' })).toBeInTheDocument();
    expect(await screen.findByText(/Valorant/)).toBeInTheDocument();
    expect((await screen.findAllByText(/tournaments/i)).length).toBeGreaterThan(0);
  });

  it('renders the teams directory', async () => {
    renderApp('/teams');

    expect(await screen.findByRole('heading', { name: 'Teams' })).toBeInTheDocument();
    expect(await screen.findByText(/No teams found/i, undefined, { timeout: 5000 })).toBeInTheDocument();
  });

  it('renders the players directory', async () => {
    renderApp('/players');

    expect(await screen.findByRole('heading', { name: 'Players' })).toBeInTheDocument();
    expect(await screen.findByText(/No players found/i, undefined, { timeout: 5000 })).toBeInTheDocument();
  });

  it('renders rankings with leaderboards and movement indicators', async () => {
    renderApp('/rankings');

    expect(await screen.findByRole('heading', { name: 'Rankings' })).toBeInTheDocument();
    expect(await screen.findByText(/Ace Striker/)).toBeInTheDocument();
    expect(await screen.findByText(/@ace/)).toBeInTheDocument();
  });

  it('renders the news index', async () => {
    renderApp('/news');

    expect(await screen.findByRole('heading', { name: 'Esports news' })).toBeInTheDocument();
    expect(await screen.findByText(/Season kick-off announced/)).toBeInTheDocument();
  });

  it('renders the live matches broadcast center with empty states', async () => {
    renderApp('/live');

    expect(await screen.findByRole('heading', { name: 'Live matches' })).toBeInTheDocument();
    expect(await screen.findByText(/On air/i)).toBeInTheDocument();
    expect(await screen.findByText(/Nothing live right now/i, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/Coming up/i)).toBeInTheDocument();
  });

  it('renders the about page with platform pillars and partner CTA', async () => {
    renderApp('/about');

    expect(await screen.findByText(/Built for the people who compete/i)).toBeInTheDocument();
    expect(await screen.findByText(/Competition infrastructure/i)).toBeInTheDocument();
    expect((await screen.findAllByText(/Verified results/i)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/Ready to run your next event\?/i)).toBeInTheDocument();
  });

  it('renders the 404 page for unknown routes', async () => {
    renderApp('/definitely-not-a-page');

    expect(await screen.findByText(/404|not found/i, undefined, { timeout: 5000 })).toBeInTheDocument();
  });
});
