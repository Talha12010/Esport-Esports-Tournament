import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RequireAuth, RequireRole } from '@/components/layout/guards';

const auth = vi.hoisted(() => ({
  state: {
    user: null as { id: number; name: string; email_verified?: boolean } | null,
    loading: false,
    hasRole: vi.fn((...roles: string[]) => roles.includes('player')),
  },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: auth.state.user,
    loading: auth.state.loading,
    hasRole: auth.state.hasRole,
  }),
}));

function renderGuarded(element: React.ReactNode, initialEntry = '/protected') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/protected" element={element} />
        <Route path="/login" element={<div>Login screen</div>} />
        <Route path="/verify-email" element={<div>Verify email screen</div>} />
        <Route path="/dashboard" element={<div>Dashboard screen</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('route guards', () => {
  it('redirects guests to login and preserves the route in state', () => {
    auth.state.user = null;
    auth.state.loading = false;

    renderGuarded(
      <RequireAuth>
        <div>Secret area</div>
      </RequireAuth>,
    );

    expect(screen.getByText('Login screen')).toBeInTheDocument();
    expect(screen.queryByText('Secret area')).not.toBeInTheDocument();
  });

  it('renders authenticated content', () => {
    auth.state.user = { id: 1, name: 'Ace', email_verified: true };

    renderGuarded(
      <RequireAuth>
        <div>Secret area</div>
      </RequireAuth>,
    );

    expect(screen.getByText('Secret area')).toBeInTheDocument();
  });

  it('shows a loading state while auth is resolving', () => {
    auth.state.loading = true;

    renderGuarded(
      <RequireAuth>
        <div>Secret area</div>
      </RequireAuth>,
    );

    expect(screen.queryByText('Secret area')).not.toBeInTheDocument();
    expect(screen.queryByText('Login screen')).not.toBeInTheDocument();
  });

  it('allows roles granted to the account', () => {
    auth.state.user = { id: 1, name: 'Ace', email_verified: true };

    renderGuarded(
      <RequireRole roles={['player']}>
        <div>Player tools</div>
      </RequireRole>,
    );

    expect(screen.getByText('Player tools')).toBeInTheDocument();
  });

  it('redirects unauthorized roles to the dashboard', () => {
    auth.state.user = { id: 1, name: 'Ace', email_verified: true };

    renderGuarded(
      <RequireRole roles={['admin']}>
        <div>Admin tools</div>
      </RequireRole>,
    );

    expect(screen.getByText('Dashboard screen')).toBeInTheDocument();
    expect(screen.queryByText('Admin tools')).not.toBeInTheDocument();
  });

  it('redirects unverified accounts to the verification screen', () => {
    auth.state.loading = false;
    auth.state.user = { id: 1, name: 'Ace', email_verified: false };

    renderGuarded(
      <RequireAuth>
        <div>Secret area</div>
      </RequireAuth>,
    );

    expect(screen.getByText('Verify email screen')).toBeInTheDocument();
    expect(screen.queryByText('Secret area')).not.toBeInTheDocument();
  });
});
