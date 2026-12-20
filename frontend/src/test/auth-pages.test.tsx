import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import { TwoFactorRequiredError } from '@/contexts/AuthContext';
import { Login, Register } from '@/pages/public/AuthPages';

const auth = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  loginWithTwoFactor: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => {
  class MockTwoFactorRequiredError extends Error {
    twoFactorToken: string;

    constructor(twoFactorToken: string) {
      super('Two-factor verification required.');
      this.name = 'TwoFactorRequiredError';
      this.twoFactorToken = twoFactorToken;
    }
  }

  return {
    TwoFactorRequiredError: MockTwoFactorRequiredError,
    useAuth: () => ({
      login: auth.login,
      register: auth.register,
      loginWithTwoFactor: auth.loginWithTwoFactor,
    }),
  };
});

function renderAuthPage(page: React.ReactNode, path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <Routes>
          <Route path={path} element={page} />
          <Route path="/dashboard" element={<div>Dashboard reached</div>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('authentication forms', () => {
  it('validates required login fields before calling the API', async () => {
    const user = userEvent.setup();
    renderAuthPage(<Login />, '/login');

    await user.click(screen.getByRole('button', { name: /enter the arena/i }));

    expect(await screen.findByText('Enter your username or email.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('submits valid credentials and navigates to the dashboard', async () => {
    const user = userEvent.setup();
    auth.login.mockResolvedValueOnce({ id: 1, name: 'Ace' });

    renderAuthPage(<Login />, '/login');

    await user.type(screen.getByLabelText('Username or email'), 'ace@arenax.gg');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: /enter the arena/i }));

    await waitFor(() => expect(auth.login).toHaveBeenCalledWith('ace@arenax.gg', 'Password123!'));
    expect(await screen.findByText('Dashboard reached')).toBeInTheDocument();
  });

  it('switches to a two-factor challenge and completes sign-in', async () => {
    const user = userEvent.setup();
    auth.login.mockRejectedValueOnce(new TwoFactorRequiredError('challenge-token'));
    auth.loginWithTwoFactor.mockResolvedValueOnce({ id: 1, name: 'Ace' });

    renderAuthPage(<Login />, '/login');

    await user.type(screen.getByLabelText('Username or email'), 'ace@arenax.gg');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: /enter the arena/i }));

    expect(await screen.findByText('Two-factor verification')).toBeInTheDocument();
    expect(auth.loginWithTwoFactor).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Authentication code'), '482913');
    await user.click(screen.getByRole('button', { name: /verify and continue/i }));

    await waitFor(() => expect(auth.loginWithTwoFactor).toHaveBeenCalledWith('challenge-token', '482913'));
    expect(await screen.findByText('Dashboard reached')).toBeInTheDocument();
  });

  it('returns to password entry from the two-factor challenge', async () => {
    const user = userEvent.setup();
    auth.login.mockRejectedValueOnce(new TwoFactorRequiredError('challenge-token'));

    renderAuthPage(<Login />, '/login');

    await user.type(screen.getByLabelText('Username or email'), 'ace@arenax.gg');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: /enter the arena/i }));

    expect(await screen.findByText('Two-factor verification')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /back to password entry/i }));

    expect(screen.getByLabelText('Username or email')).toBeInTheDocument();
    expect(screen.queryByText('Two-factor verification')).not.toBeInTheDocument();
  });

  it('rejects mismatched passwords during registration', async () => {
    const user = userEvent.setup();
    renderAuthPage(<Register />, '/register');

    await user.type(screen.getByLabelText('Full name'), 'Ace Player');
    await user.type(screen.getByLabelText('Username'), 'ace_player');
    await user.type(screen.getByLabelText('Email'), 'ace@arenax.gg');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.type(screen.getByLabelText('Confirm password'), 'Different123!');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('requires accepting the fair play policy', async () => {
    const user = userEvent.setup();
    renderAuthPage(<Register />, '/register');

    await user.type(screen.getByLabelText('Full name'), 'Ace Player');
    await user.type(screen.getByLabelText('Username'), 'ace_player');
    await user.type(screen.getByLabelText('Email'), 'ace@arenax.gg');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.type(screen.getByLabelText('Confirm password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText('Accept the fair play policy to continue.')).toBeInTheDocument();
    expect(auth.register).not.toHaveBeenCalled();
  });
});
