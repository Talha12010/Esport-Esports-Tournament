import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CreditCard, KeyRound, Save, ShieldCheck, UserCog } from 'lucide-react';
import { apiGet, apiPage, apiPost, apiPut, apiDelete, errorMessage } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/blocks';
import type { Game, Subscription, SubscriptionPlan } from '@/types';

interface ProfileForm {
  name: string;
  avatar_url: string;
  full_name: string;
  country: string;
  region: string;
  timezone: string;
  bio: string;
  preferred_game_id: string;
  gaming_platform: string;
  in_game_username: string;
  in_game_id: string;
  profile_visibility: string;
}

const emptyForm: ProfileForm = {
  name: '',
  avatar_url: '',
  full_name: '',
  country: '',
  region: '',
  timezone: '',
  bio: '',
  preferred_game_id: '',
  gaming_platform: '',
  in_game_username: '',
  in_game_id: '',
  profile_visibility: 'public',
};

export function DashboardSettings() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState<ProfileForm>(emptyForm);
  const [passwords, setPasswords] = useState({ current_password: '', password: '', password_confirmation: '' });
  const [subscribePlan, setSubscribePlan] = useState('');
  const [twoFactorSetup, setTwoFactorSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorPassword, setTwoFactorPassword] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name ?? '',
      avatar_url: user.avatar_url ?? '',
      full_name: user.profile?.full_name ?? '',
      country: user.profile?.country ?? '',
      region: user.profile?.region ?? '',
      timezone: user.profile?.timezone ?? '',
      bio: user.profile?.bio ?? '',
      preferred_game_id: String(user.profile?.preferred_game_id ?? ''),
      gaming_platform: user.profile?.gaming_platform ?? '',
      in_game_username: user.profile?.in_game_username ?? '',
      in_game_id: user.profile?.in_game_id ?? '',
      profile_visibility: user.profile?.profile_visibility ?? 'public',
    });
  }, [user]);

  const games = useQuery({
    queryKey: ['games', 'all'],
    queryFn: () => apiPage<Game>('/games'),
  });

  const subscription = useQuery({
    queryKey: ['subscription', 'me'],
    queryFn: () => apiGet<Subscription | null>('/me/subscription'),
  });

  const plans = useQuery({
    queryKey: ['subscription-plans'],
    queryFn: () => apiGet<SubscriptionPlan[]>('/subscription-plans'),
  });

  const twoFactor = useQuery({
    queryKey: ['two-factor', 'status'],
    queryFn: () => apiGet<{ enabled: boolean; pending: boolean }>('/two-factor'),
  });

  const enableTwoFactor = useMutation({
    mutationFn: () => apiPost<{ secret: string; otpauth_uri: string }>('/two-factor/enable'),
    onSuccess: (data) => {
      setTwoFactorSetup(data);
      setTwoFactorCode('');
      toast.success('Setup started', 'Add this key to your authenticator app, then confirm with a code.');
    },
    onError: (error) => toast.error('Could not start setup', errorMessage(error)),
  });

  const confirmTwoFactor = useMutation({
    mutationFn: () => apiPost<{ enabled: boolean; recovery_codes: string[] }>('/two-factor/confirm', { code: twoFactorCode.trim() }),
    onSuccess: async (data) => {
      setRecoveryCodes(data.recovery_codes);
      setTwoFactorSetup(null);
      setTwoFactorCode('');
      await twoFactor.refetch();
      await refresh();
      toast.success('Two-factor enabled', 'Store your recovery codes somewhere safe.');
    },
    onError: (error) => toast.error('Could not confirm code', errorMessage(error)),
  });

  const disableTwoFactor = useMutation({
    mutationFn: () => apiPost<{ enabled: boolean }>('/two-factor/disable', { password: twoFactorPassword }),
    onSuccess: async () => {
      setTwoFactorPassword('');
      setRecoveryCodes(null);
      setTwoFactorSetup(null);
      await twoFactor.refetch();
      await refresh();
      toast.info('Two-factor disabled');
    },
    onError: (error) => toast.error('Could not disable two-factor', errorMessage(error)),
  });

  const regenerateRecoveryCodes = useMutation({
    mutationFn: () => apiPost<{ recovery_codes: string[] }>('/two-factor/recovery-codes', { code: twoFactorCode.trim() }),
    onSuccess: (data) => {
      setRecoveryCodes(data.recovery_codes);
      setTwoFactorCode('');
      toast.success('Recovery codes updated', 'Previous recovery codes no longer work.');
    },
    onError: (error) => toast.error('Could not regenerate codes', errorMessage(error)),
  });

  const saveProfile = useMutation({
    mutationFn: () =>
      apiPut('/players/profile', {
        name: form.name,
        avatar_url: form.avatar_url || null,
        full_name: form.full_name || null,
        country: form.country || null,
        region: form.region || null,
        timezone: form.timezone || null,
        bio: form.bio || null,
        preferred_game_id: form.preferred_game_id ? Number(form.preferred_game_id) : null,
        gaming_platform: form.gaming_platform || null,
        in_game_username: form.in_game_username || null,
        in_game_id: form.in_game_id || null,
        profile_visibility: form.profile_visibility,
      }),
    onSuccess: async () => {
      await refresh();
      toast.success('Profile updated');
    },
    onError: (error) => toast.error('Could not save profile', errorMessage(error)),
  });

  const changePassword = useMutation({
    mutationFn: () => apiPut('/me/password', passwords),
    onSuccess: () => {
      toast.success('Password updated');
      setPasswords({ current_password: '', password: '', password_confirmation: '' });
    },
    onError: (error) => toast.error('Could not update password', errorMessage(error)),
  });

  const subscribe = useMutation({
    mutationFn: () => apiPost('/subscriptions', { subscription_plan_id: Number(subscribePlan) }),
    onSuccess: () => {
      toast.success('Subscription activated');
      setSubscribePlan('');
      void subscription.refetch();
    },
    onError: (error) => toast.error('Could not subscribe', errorMessage(error)),
  });

  const cancel = useMutation({
    mutationFn: (id: number) => apiDelete(`/subscriptions/${id}`),
    onSuccess: () => {
      toast.info('Subscription cancelled');
      void subscription.refetch();
    },
    onError: (error) => toast.error('Could not cancel subscription', errorMessage(error)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Manage your public profile, security, and subscription."
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Player profile</CardTitle>
            <UserCog className="h-4 w-4 text-volt-300" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="settings-name">Display name</Label>
                <Input id="settings-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="settings-avatar">Avatar URL</Label>
                <Input id="settings-avatar" value={form.avatar_url} onChange={(event) => setForm({ ...form, avatar_url: event.target.value })} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="settings-full-name">Full name</Label>
                <Input id="settings-full-name" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="settings-game">Preferred game</Label>
                <Select id="settings-game" value={form.preferred_game_id} onChange={(event) => setForm({ ...form, preferred_game_id: event.target.value })}>
                  <option value="">No preference</option>
                  {games.data?.data.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="settings-country">Country</Label>
                <Input id="settings-country" value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="settings-region">Region</Label>
                <Input id="settings-region" value={form.region} onChange={(event) => setForm({ ...form, region: event.target.value })} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="settings-timezone">Timezone</Label>
                <Input id="settings-timezone" placeholder="UTC" value={form.timezone} onChange={(event) => setForm({ ...form, timezone: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="settings-platform">Gaming platform</Label>
                <Input id="settings-platform" value={form.gaming_platform} onChange={(event) => setForm({ ...form, gaming_platform: event.target.value })} />
              </div>
            </div>

            <div>
              <Label htmlFor="settings-bio">Bio</Label>
              <Textarea id="settings-bio" rows={3} value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="settings-in-game">In-game username</Label>
                <Input id="settings-in-game" value={form.in_game_username} onChange={(event) => setForm({ ...form, in_game_username: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="settings-in-game-id">In-game ID</Label>
                <Input id="settings-in-game-id" value={form.in_game_id} onChange={(event) => setForm({ ...form, in_game_id: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="settings-visibility">Profile visibility</Label>
                <Select id="settings-visibility" value={form.profile_visibility} onChange={(event) => setForm({ ...form, profile_visibility: event.target.value })}>
                  <option value="public">Public</option>
                  <option value="followers">Followers</option>
                  <option value="private">Private</option>
                </Select>
              </div>
            </div>

            <Button size="sm" loading={saveProfile.isPending} onClick={() => saveProfile.mutate()}>
              <Save className="h-4 w-4" />
              Save profile
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Password</CardTitle>
              <KeyRound className="h-4 w-4 text-slate-400" />
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label htmlFor="current-password">Current password</Label>
                <Input id="current-password" type="password" autoComplete="current-password" value={passwords.current_password} onChange={(event) => setPasswords({ ...passwords, current_password: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="new-password-settings">New password</Label>
                <Input id="new-password-settings" type="password" autoComplete="new-password" value={passwords.password} onChange={(event) => setPasswords({ ...passwords, password: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="confirm-password-settings">Confirm new password</Label>
                <Input id="confirm-password-settings" type="password" autoComplete="new-password" value={passwords.password_confirmation} onChange={(event) => setPasswords({ ...passwords, password_confirmation: event.target.value })} />
              </div>
              <Button
                size="sm"
                variant="secondary"
                disabled={!passwords.current_password || passwords.password.length < 8 || passwords.password !== passwords.password_confirmation}
                loading={changePassword.isPending}
                onClick={() => changePassword.mutate()}
              >
                Update password
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Two-factor authentication</CardTitle>
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {twoFactor.data?.enabled
                      ? 'Enabled'
                      : twoFactorSetup || twoFactor.data?.pending
                        ? 'Setup in progress'
                        : 'Not enabled'}
                  </p>
                  <p className="text-[11px] text-slate-500">Require a six-digit code from your authenticator app at sign-in.</p>
                </div>
                <Badge tone={twoFactor.data?.enabled ? 'green' : 'slate'}>{twoFactor.data?.enabled ? 'On' : 'Off'}</Badge>
              </div>

              {recoveryCodes && (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                  <p className="text-xs font-semibold text-emerald-300">Save these recovery codes now</p>
                  <p className="mt-1 text-[11px] text-slate-400">Each code works once if you lose access to your authenticator app.</p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {recoveryCodes.map((code) => (
                      <code key={code} className="rounded bg-black/30 px-2 py-1 text-center text-[11px] font-medium tracking-wider text-slate-200">
                        {code}
                      </code>
                    ))}
                  </div>
                  <Button size="sm" variant="ghost" className="mt-2" onClick={() => setRecoveryCodes(null)}>
                    I've saved them
                  </Button>
                </div>
              )}

              {twoFactor.data?.enabled && !recoveryCodes && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="two-factor-disable-password">Confirm your password to disable</Label>
                    <Input
                      id="two-factor-disable-password"
                      type="password"
                      autoComplete="current-password"
                      value={twoFactorPassword}
                      onChange={(event) => setTwoFactorPassword(event.target.value)}
                    />
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={!twoFactorPassword}
                      loading={disableTwoFactor.isPending}
                      onClick={() => disableTwoFactor.mutate()}
                    >
                      Disable two-factor
                    </Button>
                  </div>

                  <div className="space-y-2 border-t border-white/5 pt-3">
                    <Label htmlFor="two-factor-regen-code">Regenerate recovery codes</Label>
                    <div className="flex gap-2">
                      <Input
                        id="two-factor-regen-code"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="123456"
                        value={twoFactorCode}
                        onChange={(event) => setTwoFactorCode(event.target.value)}
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={twoFactorCode.trim().length !== 6}
                        loading={regenerateRecoveryCodes.isPending}
                        onClick={() => regenerateRecoveryCodes.mutate()}
                      >
                        Regenerate
                      </Button>
                    </div>
                  </div>
                </>
              )}

              {!twoFactor.data?.enabled && twoFactorSetup && (
                <div className="space-y-2">
                  <Label>Authenticator key</Label>
                  <code className="block break-all rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs font-medium tracking-widest text-volt-200">
                    {twoFactorSetup.secret}
                  </code>
                  <p className="text-[11px] text-slate-500">
                    Paste this key into Google Authenticator, Authy, or any TOTP app, then confirm with the
                    six-digit code it generates.
                  </p>
                  <Label htmlFor="two-factor-confirm-code">Six-digit code</Label>
                  <Input
                    id="two-factor-confirm-code"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    value={twoFactorCode}
                    onChange={(event) => setTwoFactorCode(event.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={twoFactorCode.trim().length !== 6}
                      loading={confirmTwoFactor.isPending}
                      onClick={() => confirmTwoFactor.mutate()}
                    >
                      Confirm and enable
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setTwoFactorSetup(null);
                        setTwoFactorCode('');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {!twoFactor.data?.enabled && !twoFactorSetup && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500">
                    Add a second step at sign-in using a time-based one-time password (TOTP) app.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={enableTwoFactor.isPending}
                    onClick={() => enableTwoFactor.mutate()}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {twoFactor.data?.pending ? 'Continue setup' : 'Enable two-factor'}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Subscription</CardTitle>
              <CreditCard className="h-4 w-4 text-neon-400" />
            </CardHeader>
            <CardContent className="space-y-3">
              {subscription.data ? (
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">{subscription.data.plan?.name ?? 'Plan'}</p>
                    <Badge status={subscription.data.status} />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {subscription.data.plan ? formatCurrency(subscription.data.plan.price, subscription.data.plan.currency) : ''}
                    {subscription.data.ends_at ? ` · renews ${formatDate(subscription.data.ends_at)}` : ''}
                  </p>
                  {subscription.data.status === 'active' && (
                    <Button size="sm" variant="ghost" className="mt-2" onClick={() => cancel.mutate(subscription.data!.id)}>
                      Cancel subscription
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No active subscription.</p>
              )}

              {(plans.data?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  <Select value={subscribePlan} onChange={(event) => setSubscribePlan(event.target.value)}>
                    <option value="">Choose a plan</option>
                    {plans.data?.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} — {formatCurrency(plan.price, plan.currency)} / {plan.interval}
                      </option>
                    ))}
                  </Select>
                  <Button size="sm" disabled={!subscribePlan} loading={subscribe.isPending} onClick={() => subscribe.mutate()}>
                    Subscribe
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {(user?.roles ?? []).map((role) => (
                  <Badge key={role} tone="slate">{role}</Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
