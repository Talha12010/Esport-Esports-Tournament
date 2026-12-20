import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, Menu, Search, Swords, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';

const links = [
  { to: '/tournaments', label: 'Tournaments' },
  { to: '/live', label: 'Live' },
  { to: '/games', label: 'Games' },
  { to: '/teams', label: 'Teams' },
  { to: '/players', label: 'Players' },
  { to: '/rankings', label: 'Rankings' },
  { to: '/news', label: 'News' },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const handleLogout = async () => {
    await logout();
    toast.info('Signed out', 'See you in the arena.');
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-arena-950/85 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Link to="/" className="focus-ring flex items-center gap-2.5 rounded-lg">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-volt-600 to-neon-500 shadow-glow">
              <Swords className="h-5 w-5 text-white" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-white">
              ARENA <span className="text-gradient">X</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cn(
                    'focus-ring rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive ? 'bg-white/[0.06] text-white' : 'text-slate-400 hover:text-white',
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/search"
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'hidden sm:inline-flex')}
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </Link>

          {loading ? (
            <div className="h-9 w-24 animate-pulse rounded-lg bg-white/5" />
          ) : user ? (
            <>
              <Link to="/dashboard" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'hidden sm:inline-flex')}>
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              <Link to="/dashboard" className="focus-ring rounded-full">
                <Avatar src={user.avatar_url} name={user.name} size="sm" />
              </Link>
              <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Sign out" className="hidden sm:inline-flex">
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              <Link to="/login" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
                Log in
              </Link>
              <Link to="/register" className={cn(buttonVariants({ variant: 'primary', size: 'sm' }))}>
                Sign up
              </Link>
            </>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setOpen((value) => !value)}
            aria-label="Toggle menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {open && (
        <div className="border-t border-white/5 bg-arena-950/95 lg:hidden">
          <nav className="container-page grid gap-1 py-3">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2.5 text-sm font-medium',
                    isActive ? 'bg-white/[0.06] text-white' : 'text-slate-400',
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
            <NavLink to="/search" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-400">
              Search
            </NavLink>
            {user && (
              <NavLink
                to="/dashboard"
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-volt-300"
              >
                Dashboard
              </NavLink>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
