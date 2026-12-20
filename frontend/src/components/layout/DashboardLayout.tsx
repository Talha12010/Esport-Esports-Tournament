import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  ClipboardList,
  CreditCard,
  Flag,
  Gamepad2,
  Newspaper,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { apiGet } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

export function DashboardLayout() {
  const { user, logout, isAdmin, isOrganizer, hasRole } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  const { data: unread } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => apiGet<{ count: number }>('/notifications/unread-count'),
    refetchInterval: 60_000,
  });

  const primary: NavItem[] = [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/dashboard/matches', label: 'My Matches', icon: Swords },
    { to: '/dashboard/teams', label: 'My Teams', icon: Users },
    { to: '/dashboard/registrations', label: 'Registrations', icon: ClipboardList },
  ];

  const roleItems: NavItem[] = [];
  if (isOrganizer) roleItems.push({ to: '/dashboard/organizer', label: 'Organizer Hub', icon: Trophy });
  if (hasRole('referee') || isAdmin) roleItems.push({ to: '/dashboard/referee', label: 'Referee Desk', icon: ShieldCheck });
  if (hasRole('sponsor') || isAdmin) roleItems.push({ to: '/dashboard/sponsor', label: 'Sponsor Hub', icon: Handshake });
  if (isAdmin) {
    roleItems.push({ to: '/dashboard/admin', label: 'Admin Panel', icon: Settings, end: true });
    roleItems.push({ to: '/dashboard/admin/tournaments', label: 'Tournaments', icon: Trophy });
    roleItems.push({ to: '/dashboard/admin/users', label: 'Users', icon: Users });
    roleItems.push({ to: '/dashboard/admin/teams', label: 'Teams', icon: Users });
    roleItems.push({ to: '/dashboard/admin/games', label: 'Games', icon: Gamepad2 });
    roleItems.push({ to: '/dashboard/admin/sponsors', label: 'Sponsors', icon: Handshake });
    roleItems.push({ to: '/dashboard/admin/news', label: 'Newsroom', icon: Newspaper });
    roleItems.push({ to: '/dashboard/admin/payments', label: 'Payments', icon: CreditCard });
    roleItems.push({ to: '/dashboard/admin/reports', label: 'Reports', icon: Flag });
    roleItems.push({ to: '/dashboard/admin/settings', label: 'Platform Settings', icon: Settings });
    roleItems.push({ to: '/dashboard/admin/logs', label: 'Logs', icon: ScrollText });
  }

  const secondary: NavItem[] = [
    { to: '/dashboard/notifications', label: 'Notifications', icon: Bell },
    { to: '/dashboard/settings', label: 'Settings', icon: Settings },
  ];

  const handleLogout = async () => {
    await logout();
    toast.info('Signed out', 'See you in the arena.');
    navigate('/');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'focus-ring flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
      isActive
        ? 'bg-volt-600/15 text-volt-200 ring-1 ring-inset ring-volt-500/20'
        : 'text-slate-400 hover:bg-white/[0.04] hover:text-white',
    );

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link to="/" className="flex h-16 items-center gap-2.5 border-b border-white/5 px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-volt-600 to-neon-500">
          <Swords className="h-4 w-4 text-white" />
        </span>
        <span className="font-display text-base font-bold text-white">
          ARENA <span className="text-gradient">X</span>
        </span>
      </Link>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <div className="space-y-1">
          {primary.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={linkClass} onClick={() => setOpen(false)}>
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </div>

        {roleItems.length > 0 && (
          <div>
            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-600">Management</p>
            <div className="space-y-1">
              {roleItems.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={linkClass} onClick={() => setOpen(false)}>
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1">
          {secondary.map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClass} onClick={() => setOpen(false)}>
              <item.icon className="h-4 w-4" />
              {item.label}
              {item.label === 'Notifications' && unread && unread.count > 0 && (
                <span className="ml-auto rounded-full bg-volt-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unread.count}
                </span>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <div className="border-t border-white/5 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar src={user?.avatar_url} name={user?.name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="truncate text-xs text-slate-500">@{user?.username}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-arena-950">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-white/[0.06] bg-arena-900/70 backdrop-blur lg:block">
        {sidebar}
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-white/10 bg-arena-900">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/[0.06] bg-arena-950/85 px-4 backdrop-blur-xl sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </Button>
          <div className="hidden sm:block">
            <Link to="/tournaments" className="text-sm font-medium text-slate-400 transition hover:text-white">
              Browse the arena →
            </Link>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/dashboard/notifications"
              className="focus-ring relative rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-white"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unread && unread.count > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                  {unread.count > 9 ? '9+' : unread.count}
                </span>
              )}
            </Link>
            <Avatar src={user?.avatar_url} name={user?.name} size="sm" />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
