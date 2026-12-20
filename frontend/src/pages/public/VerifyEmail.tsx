import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { MailCheck, RefreshCw, ShieldAlert, Swords } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { apiGet, apiPost, errorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/blocks';

export function VerifyEmail() {
  const { user, loading, refresh } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);

  const verifiedLink = searchParams.get('verified') === '1';
  const invalidLink = searchParams.get('verify_error') === '1';

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (user?.email_verified) {
    if (verifiedLink) {
      return <Navigate to="/dashboard" replace />;
    }
  }

  const handleResend = async () => {
    setSending(true);
    try {
      await apiPost('/email/resend');
      toast.success('Verification email sent', 'Check your inbox for the activation link.');
    } catch (error) {
      toast.error('Could not send email', errorMessage(error));
    } finally {
      setSending(false);
    }
  };

  const handleContinue = async () => {
    setChecking(true);
    try {
      const me = await apiGet<{ email_verified: boolean }>('/me');
      if (me.email_verified) {
        await refresh();
        toast.success('Email verified', 'Your account is fully activated.');
        navigate('/dashboard', { replace: true });
      } else {
        toast.error('Still unverified', 'Open the link in your email, then try again.');
      }
    } catch (error) {
      toast.error('Could not check status', errorMessage(error));
    } finally {
      setChecking(false);
    }
  };

  if (!user) {
    return (
      <div className="container-page flex min-h-[calc(100vh-4rem)] items-center justify-center py-12">
        <div className="w-full max-w-md rounded-2xl border border-white/[0.07] bg-arena-850/80 p-8 text-center shadow-2xl">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-volt-600 to-neon-500">
            <Swords className="h-6 w-6 text-white" />
          </span>
          <h1 className="mt-6 font-display text-2xl font-bold text-white">
            {verifiedLink ? 'Email verified' : 'Verify your email'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            {verifiedLink
              ? 'Your address is confirmed. Sign in to enter the arena.'
              : 'Sign in to manage your email verification and continue setting up your account.'}
          </p>
          <Link to={verifiedLink ? '/login?verified=1' : '/login'} className="mt-6 inline-block">
            <Button size="lg">Continue to sign in</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page flex min-h-[calc(100vh-4rem)] items-center justify-center py-12">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.07] bg-arena-850/80 p-8 shadow-2xl">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-volt-600 to-neon-500">
          {invalidLink ? (
            <ShieldAlert className="h-6 w-6 text-white" />
          ) : (
            <MailCheck className="h-6 w-6 text-white" />
          )}
        </span>

        <h1 className="mt-6 font-display text-2xl font-bold text-white">
          {user.email_verified ? 'Email verified' : 'Check your inbox'}
        </h1>

        {user.email_verified ? (
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            {user.email ? `${user.email} is confirmed.` : 'Your email address is confirmed.'} Your account can
            now register for tournaments, join teams, and submit results.
          </p>
        ) : (
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            We sent a verification link to{' '}
            <span className="font-semibold text-white">{user.email ?? 'your email address'}</span>. Open it to
            activate team creation, tournament registration, and match submissions.
          </p>
        )}

        {invalidLink && !user.email_verified && (
          <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            That verification link is invalid or has expired. Request a new one below.
          </p>
        )}

        {verifiedLink && user.email_verified && (
          <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            Your email address has been verified.
          </p>
        )}

        <div className="mt-6 space-y-3">
          {user.email_verified ? (
            <Button className="w-full" size="lg" onClick={() => navigate('/dashboard', { replace: true })}>
              Go to dashboard
            </Button>
          ) : (
            <>
              <Button className="w-full" size="lg" onClick={handleContinue} disabled={checking}>
                {checking && <RefreshCw className="mr-2 h-4 w-4 animate-spin" />}
                I&apos;ve verified — continue
              </Button>
              <Button
                className="w-full"
                variant="secondary"
                size="lg"
                onClick={handleResend}
                disabled={sending}
              >
                {sending && <RefreshCw className="mr-2 h-4 w-4 animate-spin" />}
                Resend verification email
              </Button>
            </>
          )}
        </div>

        <p className="mt-6 border-t border-white/5 pt-5 text-center text-sm text-slate-400">
          Wrong account?{' '}
          <Link to="/login" className="font-semibold text-volt-300 hover:text-volt-200">
            Sign in with another account
          </Link>
        </p>
      </div>
    </div>
  );
}
