import { Link } from 'react-router-dom';
import { Home, Search } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export function NotFound() {
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="font-display text-7xl font-bold text-gradient">404</p>
      <h1 className="mt-4 font-display text-2xl font-bold text-white">Out of bounds</h1>
      <p className="mt-2 max-w-md text-sm text-slate-400">
        The page you are looking for was banned from the lobby. Check the URL or head back to the arena.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Link to="/" className={cn(buttonVariants())}>
          <Home className="h-4 w-4" />
          Back home
        </Link>
        <Link to="/tournaments" className={cn(buttonVariants({ variant: 'secondary' }))}>
          <Search className="h-4 w-4" />
          Explore tournaments
        </Link>
      </div>
    </div>
  );
}
