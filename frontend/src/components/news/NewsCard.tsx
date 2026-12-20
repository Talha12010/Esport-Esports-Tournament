import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { formatDate } from '@/lib/format';
import type { NewsPost } from '@/types';

export function NewsCard({ post }: { post: NewsPost }) {
  return (
    <Link
      to={`/news/${post.slug}`}
      className="group overflow-hidden rounded-2xl border border-white/[0.07] bg-arena-850/80 transition hover:-translate-y-0.5 hover:border-white/15"
    >
      <div className="relative h-40 overflow-hidden bg-gradient-to-br from-volt-700/25 via-arena-800 to-neon-600/15">
        {post.image_url ? (
          <img
            src={post.image_url}
            alt={post.title}
            className="h-full w-full object-cover opacity-80 transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="arena-grid absolute inset-0 opacity-60" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-arena-850 to-transparent" />
      </div>
      <div className="p-4">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
          <CalendarDays className="h-3.5 w-3.5" />
          {formatDate(post.published_at ?? post.created_at, 'MMM d, yyyy')}
        </p>
        <h3 className="mt-2 line-clamp-2 font-display text-base font-bold text-white transition group-hover:text-volt-200">
          {post.title}
        </h3>
        {post.excerpt && <p className="mt-2 line-clamp-2 text-sm text-slate-400">{post.excerpt}</p>}
      </div>
    </Link>
  );
}
