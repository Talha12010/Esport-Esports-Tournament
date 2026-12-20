import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Eye, EyeOff, KeyRound, Mail, ShieldCheck, Swords, UserPlus } from 'lucide-react';
import { TwoFactorRequiredError, useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { errorMessage } from '@/lib/api';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Label, FieldError } from '@/components/ui/input';
import { cn } from '@/lib/cn';

const loginSchema = z.object({
  identifier: z.string().min(1, 'Enter your username or email.'),
  password: z.string().min(1, 'Enter your password.'),
});

type LoginValues = z.infer<typeof loginSchema>;

const registerSchema = z
  .object({
    name: z.string().min(2, 'Enter your name.').max(120),
    username: z
      .string()
      .min(3, 'Usernames need at least 3 characters.')
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, dashes, or underscores only.'),
    email: z.string().email('Enter a valid email address.'),
    password: z.string().min(8, 'Use at least 8 characters.'),
    password_confirmation: z.string().min(8, 'Confirm your password.'),
    country: z.string().max(80).optional(),
    region: z.string().max(80).optional(),
    accept_rules: z.literal(true, { errorMap: () => ({ message: 'Accept the fair play policy to continue.' }) }),
  })
  .refine((values) => values.password === values.password_confirmation, {
    path: ['password_confirmation'],
    message: 'Passwords do not match.',
  });

type RegisterValues = z.infer<typeof registerSchema>;

function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="container-page grid min-h-[calc(100vh-4rem)] items-center gap-10 py-12 lg:grid-cols-[1fr_460px]">
      <div className="hidden lg:block">
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.06] bg-gradient-to-br from-volt-700/25 via-arena-850 to-neon-600/15 p-10">
          <div className="arena-grid absolute inset-0 opacity-40" />
          <div className="relative">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-volt-600 to-neon-500 shadow-glow">
              <Swords className="h-6 w-6 text-white" />
            </span>
            <h2 className="mt-8 max-w-sm font-display text-3xl font-bold leading-tight text-white">
              Your next match starts <span className="text-gradient">here.</span>
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-300">
              Join players, teams, and organizers running verified competitions on ARENA X — brackets,
              live scoreboards, referees, payments, and rankings in one place.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-3 text-center">
              {[
                { label: 'Games', value: '9+' },
                { label: 'Verified results', value: '100%' },
                { label: 'Live brackets', value: 'Real-time' },
              ].map((item) => (
                <div key={item.label} className="glass rounded-xl px-3 py-4">
                  <p className="font-display text-lg font-bold text-white">{item.value}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="w-full rounded-2xl border border-white/[0.07] bg-arena-850/80 p-6 shadow-2xl sm:p-8">
        <h1 className="font-display text-2xl font-bold text-white">{title}</h1>
        <p className="mt-1.5 text-sm text-slate-400">{description}</p>
        <div className="mt-6">{children}</div>
        <div className="mt-6 border-t border-white/5 pt-5 text-sm text-slate-400">{footer}</div>
      </div>
    </div>
  );
}

export function Login() {
  const { login, loginWithTwoFactor } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorToken, setTwoFactorToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [twoFactorSubmitting, setTwoFactorSubmitting] = useState(false);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const next =
    searchParams.get('next') ??
    (location.state as { from?: string } | null)?.from ??
    '/dashboard';

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const user = await login(values.identifier.trim(), values.password);
      toast.success('Welcome back', `Signed in as ${user.name}.`);
      navigate(next, { replace: true });
    } catch (error) {
      if (error instanceof TwoFactorRequiredError) {
        setTwoFactorToken(error.twoFactorToken);
        setTwoFactorCode('');
        setTwoFactorError(null);
        return;
      }
      form.setError('root', { message: errorMessage(error, 'Invalid credentials.') });
    }
  });

  const onTwoFactorSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!twoFactorToken || twoFactorCode.trim().length < 6) return;

    setTwoFactorSubmitting(true);
    setTwoFactorError(null);

    try {
      const user = await loginWithTwoFactor(twoFactorToken, twoFactorCode);
      toast.success('Welcome back', `Signed in as ${user.name}.`);
      navigate(next, { replace: true });
    } catch (error) {
      setTwoFactorError(errorMessage(error, 'That verification code is not valid.'));
    } finally {
      setTwoFactorSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Sign in"
      description="Access your dashboard, teams, and match schedule."
      footer={
        <p>
          New to ARENA X?{' '}
          <Link to="/register" className="font-semibold text-volt-300 hover:text-volt-200">
            Create an account
          </Link>
        </p>
      }
    >
      {twoFactorToken ? (
        <form onSubmit={onTwoFactorSubmit} className="space-y-4" noValidate>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs text-slate-400">
            <p className="flex items-center gap-1.5 font-semibold text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Two-factor verification
            </p>
            <p className="mt-1">Enter the six-digit code from your authenticator app, or one of your recovery codes.</p>
          </div>

          <div>
            <Label htmlFor="two-factor-code">Authentication code</Label>
            <div className="relative">
              <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                id="two-factor-code"
                className="pl-9"
                autoComplete="one-time-code"
                maxLength={11}
                placeholder="123456"
                autoFocus
                value={twoFactorCode}
                onChange={(event) => {
                  setTwoFactorCode(event.target.value);
                  setTwoFactorError(null);
                }}
              />
            </div>
          </div>

          {twoFactorError && (
            <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300">
              {twoFactorError}
            </p>
          )}

          <Button type="submit" className="w-full" loading={twoFactorSubmitting} disabled={twoFactorCode.trim().length < 6}>
            Verify and continue
            <ArrowRight className="h-4 w-4" />
          </Button>

          <button
            type="button"
            onClick={() => {
              setTwoFactorToken(null);
              setTwoFactorCode('');
              setTwoFactorError(null);
            }}
            className="w-full text-center text-xs text-slate-400 transition hover:text-white"
          >
            Back to password entry
          </button>
        </form>
      ) : (
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div>
          <Label htmlFor="identifier">Username or email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input id="identifier" className="pl-9" autoComplete="username" {...form.register('identifier')} />
          </div>
          <FieldError message={form.formState.errors.identifier?.message} />
        </div>

        <div>
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              className="pl-9 pr-10"
              autoComplete="current-password"
              {...form.register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-500 transition hover:text-white"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <FieldError message={form.formState.errors.password?.message} />
        </div>

        {form.formState.errors.root?.message && (
          <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300">
            {form.formState.errors.root.message}
          </p>
        )}

        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          Enter the arena
          <ArrowRight className="h-4 w-4" />
        </Button>

        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs text-slate-400">
          <p className="font-semibold text-slate-300">Demo accounts</p>
          <p className="mt-1">admin@arenax.gg · organizer@arenax.gg · referee@arenax.gg</p>
          <p>Password: Password123!</p>
        </div>
      </form>
      )}
    </AuthShell>
  );
}

export function Register() {
  const { register: signUp } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      username: '',
      email: '',
      password: '',
      password_confirmation: '',
      country: '',
      region: '',
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const user = await signUp({
        name: values.name,
        username: values.username,
        email: values.email,
        password: values.password,
        password_confirmation: values.password_confirmation,
        country: values.country || undefined,
        region: values.region || undefined,
      });
      toast.success('Account created', `Welcome to ARENA X, ${user.name}.`);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      form.setError('root', { message: errorMessage(error, 'Could not create your account.') });
    }
  });

  return (
    <AuthShell
      title="Create your account"
      description="Build a player profile, join teams, and register for tournaments."
      footer={
        <p>
          Already competing?{' '}
          <Link to="/login" className="font-semibold text-volt-300 hover:text-volt-200">
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="name">Full name</Label>
            <Input id="name" autoComplete="name" {...form.register('name')} />
            <FieldError message={form.formState.errors.name?.message} />
          </div>
          <div>
            <Label htmlFor="username">Username</Label>
            <Input id="username" autoComplete="username" {...form.register('username')} />
            <FieldError message={form.formState.errors.username?.message} />
          </div>
        </div>

        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
          <FieldError message={form.formState.errors.email?.message} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="country">Country</Label>
            <Input id="country" placeholder="United States" {...form.register('country')} />
            <FieldError message={form.formState.errors.country?.message} />
          </div>
          <div>
            <Label htmlFor="region">Region</Label>
            <Input id="region" placeholder="NA" {...form.register('region')} />
            <FieldError message={form.formState.errors.region?.message} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="new-password">Password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              {...form.register('password')}
            />
            <FieldError message={form.formState.errors.password?.message} />
          </div>
          <div>
            <Label htmlFor="confirm-password">Confirm password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              {...form.register('password_confirmation')}
            />
            <FieldError message={form.formState.errors.password_confirmation?.message} />
          </div>
        </div>

        <label className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-xs text-slate-400">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-white/20 bg-arena-900 accent-volt-600"
            {...form.register('accept_rules')}
          />
          <span className="inline-flex flex-wrap items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            I accept the fair play policy and tournament rules.
          </span>
        </label>
        <FieldError message={form.formState.errors.accept_rules?.message} />

        {form.formState.errors.root?.message && (
          <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300">
            {form.formState.errors.root.message}
          </p>
        )}

        <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
          <UserPlus className="h-4 w-4" />
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}
