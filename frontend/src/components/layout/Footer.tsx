import { Link } from 'react-router-dom';
import { Swords } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-white/[0.06] bg-arena-900/60">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-volt-600 to-neon-500">
              <Swords className="h-5 w-5 text-white" />
            </span>
            <span className="font-display text-lg font-bold text-white">
              ARENA <span className="text-gradient">X</span>
            </span>
          </Link>
          <p className="mt-4 max-w-xs text-sm text-slate-500">
            The competitive home for esports. Host tournaments, build teams, and climb the rankings.
          </p>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500">Compete</p>
          <ul className="mt-4 space-y-2 text-sm text-slate-400">
            <li><Link className="hover:text-white" to="/tournaments">Tournaments</Link></li>
            <li><Link className="hover:text-white" to="/live">Live matches</Link></li>
            <li><Link className="hover:text-white" to="/games">Games</Link></li>
            <li><Link className="hover:text-white" to="/rankings">Rankings</Link></li>
            <li><Link className="hover:text-white" to="/teams">Teams</Link></li>
          </ul>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500">Community</p>
          <ul className="mt-4 space-y-2 text-sm text-slate-400">
            <li><Link className="hover:text-white" to="/players">Players</Link></li>
            <li><Link className="hover:text-white" to="/news">News</Link></li>
            <li><Link className="hover:text-white" to="/search">Search</Link></li>
            <li><Link className="hover:text-white" to="/register">Create account</Link></li>
          </ul>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500">Platform</p>
          <ul className="mt-4 space-y-2 text-sm text-slate-400">
            <li><Link className="hover:text-white" to="/dashboard">Dashboard</Link></li>
            <li><Link className="hover:text-white" to="/login">Sign in</Link></li>
            <li><Link className="hover:text-white" to="/about">About ARENA X</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/5">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-5 text-xs text-slate-600 sm:flex-row">
          <p>© {new Date().getFullYear()} ARENA X. All rights reserved.</p>
          <p>Built for competitors.</p>
        </div>
      </div>
    </footer>
  );
}
