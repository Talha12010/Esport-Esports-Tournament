import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';

interface EntityLogoProps {
  src?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  rounded?: 'lg' | 'xl' | 'full';
}

const sizeMap = {
  xs: 'h-6 w-6 text-[8px]',
  sm: 'h-9 w-9 text-[10px]',
  md: 'h-12 w-12 text-xs',
  lg: 'h-16 w-16 text-base',
  xl: 'h-24 w-24 text-2xl',
};

export function EntityLogo({ src, name, size = 'md', className, rounded = 'xl' }: EntityLogoProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden border border-white/10 bg-gradient-to-br from-volt-600/30 via-arena-700 to-neon-500/20 font-display font-bold text-white',
        sizeMap[size],
        rounded === 'full' ? 'rounded-full' : rounded === 'lg' ? 'rounded-lg' : 'rounded-xl',
        className,
      )}
    >
      {src ? (
        <img
          src={src}
          alt={name ?? 'Logo'}
          className="h-full w-full object-cover"
          onError={(event) => {
            (event.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      ) : (
        initials(name)
      )}
    </div>
  );
}

export function SectionHeading({
  title,
  description,
  to,
  linkLabel = 'View all',
}: {
  title: string;
  description?: string;
  to?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-xl font-bold text-white sm:text-2xl">{title}</h2>
        {description && <p className="mt-1 text-sm text-slate-400">{description}</p>}
      </div>
      {to && (
        <Link
          to={to}
          className="focus-ring inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-volt-300 transition hover:text-volt-200"
        >
          {linkLabel}
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}
