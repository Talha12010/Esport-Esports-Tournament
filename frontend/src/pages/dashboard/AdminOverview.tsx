import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowUpRight,
  Database,
  DollarSign,
  Flag,
  Gauge,
  Gamepad2,
  Handshake,
  ShieldAlert,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatCurrency, formatDate, labelize } from '@/lib/format';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, LoadingState, PageHeader, StatCard } from '@/components/ui/blocks';
import type { Tournament, User } from '@/types';

interface AdminDashboardPayload {
  users: { total: number; active: number; suspended: number; new_last_30_days: number };
  teams: { total: number; active: number };
  tournaments: { total: number; live: number; registration_open: number; completed: number };
  matches: { total: number; live: number; awaiting_result: number };
  platform: {
    revenue_total: number;
    pending_refunds: number;
    pending_refund_amount: number;
    pending_payouts: number;
    pending_payout_amount: number;
    open_disputes: number;
    pending_sponsors: number;
    open_reports: number;
  };
  charts: {
    registrations_by_day: Record<string, number>;
    matches_by_day: Record<string, number>;
  };
  recent_users: User[];
  recent_tournaments: Tournament[];
}

const quickLinks = [
  { to: '/dashboard/admin/users', label: 'Users', description: 'Roles, suspensions, accounts', icon: Users },
  { to: '/dashboard/admin/settings', label: 'Platform settings', description: 'Fees, limits, feature flags', icon: Database },
  { to: '/dashboard/admin/logs', label: 'Audit logs', description: 'Security and activity trail', icon: Activity },
];

function chartData(series?: Record<string, number>) {
  return Object.entries(series ?? {})
    .map(([day, value]) => ({ day: day.slice(5), value: Number(value) }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export function AdminOverview() {
  const [days, setDays] = useState(30);

  const dashboard = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => apiGet<AdminDashboardPayload>('/admin/dashboard'),
  });

  const analytics = useQuery({
    queryKey: ['admin', 'analytics', days],
    queryFn: () =>
      apiGet<{
        registrations_by_day: Record<string, number>;
        new_users_by_day: Record<string, number>;
        revenue_by_day: Record<string, number>;
        tournaments_by_game: { game_id: number; tournaments: number; game?: { name: string } }[];
      }>('/admin/analytics', { params: { days } }),
  });

  if (dashboard.isLoading) {
    return <LoadingState label="Loading platform metrics…" />;
  }

  if (dashboard.isError || !dashboard.data) {
    return <ErrorState onRetry={() => void dashboard.refetch()} />;
  }

  const data = dashboard.data;
  const registrations = chartData(analytics.data?.registrations_by_day);
  const revenue = chartData(analytics.data?.revenue_by_day);
  const byGame = analytics.data?.tournaments_by_game ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Control room"
        title="Admin overview"
        description="Monitor platform health, revenue, and moderation queues in real time."
        actions={
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            className="h-9 rounded-lg border border-white/10 bg-arena-800 px-3 text-xs text-white"
          >
            {[7, 14, 30, 90].map((value) => (
              <option key={value} value={value}>Last {value} days</option>
            ))}
          </select>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total users" value={data.users.total} hint={`${data.users.active} active · ${data.users.new_last_30_days} new`} icon={Users} />
        <StatCard label="Teams" value={data.teams.total} hint={`${data.teams.active} active rosters`} icon={ShieldAlert} />
        <StatCard label="Tournaments" value={data.tournaments.total} hint={`${data.tournaments.live} live · ${data.tournaments.registration_open} open`} icon={Trophy} />
        <StatCard label="Matches" value={data.matches.total} hint={`${data.matches.live} live · ${data.matches.awaiting_result} awaiting result`} icon={Swords} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue" value={formatCurrency(data.platform.revenue_total)} hint="Paid transactions" icon={DollarSign} />
        <StatCard label="Pending refunds" value={data.platform.pending_refunds} hint={formatCurrency(data.platform.pending_refund_amount)} icon={ArrowUpRight} />
        <StatCard label="Pending payouts" value={data.platform.pending_payouts} hint={formatCurrency(data.platform.pending_payout_amount)} icon={Gauge} />
        <StatCard label="Moderation" value={data.platform.open_disputes} hint={`${data.platform.open_reports} reports · ${data.platform.pending_sponsors} sponsors`} icon={Flag} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Registrations</CardTitle>
            <span className="text-[11px] text-slate-500">Last {days} days</span>
          </CardHeader>
          <CardContent className="h-56">
            {registrations.length === 0 ? (
              <p className="text-sm text-slate-500">No registration activity.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={registrations}>
                  <defs>
                    <linearGradient id="regGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#b6f000" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#b6f000" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} width={30} />
                  <Tooltip contentStyle={{ background: '#0b0f17', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 12 }} />
                  <Area type="monotone" dataKey="value" name="Registrations" stroke="#b6f000" strokeWidth={2} fill="url(#regGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Revenue</CardTitle>
            <span className="text-[11px] text-slate-500">Last {days} days</span>
          </CardHeader>
          <CardContent className="h-56">
            {revenue.length === 0 ? (
              <p className="text-sm text-slate-500">No paid transactions in this range.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenue}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} width={40} />
                  <Tooltip
                    formatter={(value: number) => formatCurrency(value)}
                    contentStyle={{ background: '#0b0f17', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="value" name="Revenue" stroke="#22d3ee" strokeWidth={2} fill="url(#revGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Top games</CardTitle>
            <Gamepad2 className="h-4 w-4 text-neon-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            {byGame.length === 0 ? (
              <p className="text-sm text-slate-500">No tournament data.</p>
            ) : (
              byGame.map((row) => (
                <div key={row.game_id} className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm text-slate-300">{row.game?.name ?? `Game #${row.game_id}`}</p>
                  <span className="text-xs font-semibold text-white">{row.tournaments}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent users</CardTitle>
            <Users className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            {data.recent_users.map((user) => (
              <Link key={user.id} to="/dashboard/admin/users" className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-white/[0.03]">
                <Avatar name={user.name} src={user.avatar_url ?? user.profile?.avatar_url ?? undefined} size="xs" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">{user.name}</p>
                  <p className="truncate text-[10px] text-slate-500">{user.email}</p>
                </div>
                <Badge status={user.status ?? 'active'} />
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Platform</CardTitle>
            <Handshake className="h-4 w-4 text-volt-300" />
          </CardHeader>
          <CardContent className="space-y-2">
            {quickLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="flex items-center gap-2 rounded-lg border border-white/[0.06] p-2.5 transition hover:border-volt-500/30"
              >
                <link.icon className="h-4 w-4 text-volt-300" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">{link.label}</p>
                  <p className="truncate text-[10px] text-slate-500">{link.description}</p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent tournaments</CardTitle>
          <Trophy className="h-4 w-4 text-volt-300" />
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {data.recent_tournaments.map((tournament) => (
              <Link
                key={tournament.id}
                to={`/tournaments/${tournament.slug}`}
                className={cn(
                  'rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 transition hover:border-volt-500/30',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge status={tournament.status} />
                  <span className="text-[10px] text-slate-500">{formatDate(tournament.starts_at)}</span>
                </div>
                <p className="mt-2 line-clamp-2 text-xs font-semibold text-white">{tournament.title}</p>
                <p className="text-[10px] text-slate-500">{tournament.game?.name ?? labelize(tournament.format ?? '')}</p>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
