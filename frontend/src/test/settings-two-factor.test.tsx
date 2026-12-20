import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import { DashboardSettings } from '@/pages/dashboard/DashboardSettings';

const auth = vi.hoisted(() => ({
  refresh: vi.fn(async () => undefined),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, name: 'Ace Player', username: 'ace', roles: ['player'] },
    refresh: auth.refresh,
  }),
}));

const api = vi.hoisted(() => {
  const status = { value: { enabled: false, pending: false } as { enabled: boolean; pending: boolean } };

  return {
    status,
    apiGet: vi.fn(async (url: string) => {
      if (url.includes('/two-factor')) return { ...status.value };
      if (url.includes('/subscription-plans')) return [];
      return null;
    }),
    apiPage: vi.fn(async (url: string) => {
      if (url.includes('/games')) return { data: [{ id: 1, name: 'Valorant', slug: 'valorant' }] };
      return { data: [] };
    }),
    apiPost: vi.fn(async (url: string, data?: unknown) => {
      if (url.includes('/two-factor/confirm') || url.includes('/two-factor/recovery-codes')) {
        return { enabled: true, recovery_codes: ['ABCDE-FGHJK', 'KLMNP-QRSVW'] };
      }
      if (url.includes('/two-factor/enable')) {
        return { secret: 'JBSWY3DPEHPK3PXP', otpauth_uri: 'otpauth://totp/ARENA%20X:ace?secret=JBSWY3DPEHPK3PXP' };
      }
      if (url.includes('/two-factor/disable')) return { enabled: false };
      return data ?? {};
    }),
    apiPut: vi.fn(async () => ({})),
    apiDelete: vi.fn(async () => ({})),
  };
});

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    apiGet: api.apiGet,
    apiPage: api.apiPage,
    apiPost: api.apiPost,
    apiPut: api.apiPut,
    apiDelete: api.apiDelete,
  };
});

function renderSettings() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });

  return render(
    <MemoryRouter initialEntries={['/dashboard/settings']}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <DashboardSettings />
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('two-factor settings', () => {
  it('runs the setup flow from enable to recovery codes', async () => {
    api.status.value = { enabled: false, pending: false };
    const user = userEvent.setup();
    renderSettings();

    const enableButton = await screen.findByRole('button', { name: /enable two-factor/i });
    await user.click(enableButton);

    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    expect(api.apiPost).toHaveBeenCalledWith('/two-factor/enable');

    const confirmButton = screen.getByRole('button', { name: /confirm and enable/i });
    expect(confirmButton).toBeDisabled();

    await user.type(screen.getByLabelText('Six-digit code'), '482913');
    expect(confirmButton).toBeEnabled();

    await user.click(confirmButton);

    expect(await screen.findByText('Save these recovery codes now')).toBeInTheDocument();
    expect(await screen.findByText('ABCDE-FGHJK')).toBeInTheDocument();
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledWith('/two-factor/confirm', { code: '482913' }));
    expect(auth.refresh).toHaveBeenCalled();
  });

  it('disables two-factor after password confirmation', async () => {
    api.status.value = { enabled: true, pending: false };
    const user = userEvent.setup();
    renderSettings();

    expect(await screen.findByText('Enabled')).toBeInTheDocument();
    expect(await screen.findByText('On')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/confirm your password/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /disable two-factor/i }));

    await waitFor(() =>
      expect(api.apiPost).toHaveBeenCalledWith('/two-factor/disable', { password: 'Password123!' }),
    );
    expect(auth.refresh).toHaveBeenCalled();
  });

  it('resumes a pending setup when the secret was never confirmed', async () => {
    api.status.value = { enabled: false, pending: true };
    const user = userEvent.setup();
    renderSettings();

    const continueButton = await screen.findByRole('button', { name: /continue setup/i });
    expect(screen.getByText('Setup in progress')).toBeInTheDocument();

    await user.click(continueButton);
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
  });
});
