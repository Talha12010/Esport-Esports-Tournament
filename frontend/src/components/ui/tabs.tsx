import { cn } from '@/lib/cn';

interface TabsProps {
  items: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
}

export function Tabs({ items, value, onChange, className }: TabsProps) {
  return (
    <div className={cn('no-scrollbar flex gap-1 overflow-x-auto border-b border-white/10', className)}>
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={cn(
              'focus-ring relative whitespace-nowrap px-4 py-3 text-sm font-medium transition-colors',
              active ? 'text-white' : 'text-slate-400 hover:text-slate-200',
            )}
          >
            <span className="flex items-center gap-2">
              {item.label}
              {typeof item.count === 'number' && (
                <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                  {item.count}
                </span>
              )}
            </span>
            {active && (
              <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-gradient-to-r from-volt-500 to-neon-400" />
            )}
          </button>
        );
      })}
    </div>
  );
}
