import { useDeferredValue, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, Newspaper, Search, User as UserIcon } from 'lucide-react';
import { apiGet, apiPage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Avatar } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { NewsCard } from '@/components/news/NewsCard';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { SkeletonCard } from '@/components/ui/skeleton';
import type { NewsPost } from '@/types';

export function News() {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [deferredSearch]);

  const news = useQuery({
    queryKey: ['news', { q: deferredSearch, page }],
    queryFn: () => apiPage<NewsPost>('/news', { params: { q: deferredSearch || undefined, page } }),
  });

  return (
    <div className="container-page py-10">
      <PageHeader
        eyebrow="Arena wire"
        title="Esports news"
        description="Announcements, competitive recaps, and stories from across the circuit."
      />

      <div className="mt-8 max-w-md">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input
            className="pl-9"
            placeholder="Search articles…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      <div className="mt-8">
        {news.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : news.isError ? (
          <ErrorState onRetry={() => void news.refetch()} />
        ) : (news.data?.data.length ?? 0) === 0 ? (
          <EmptyState title="No articles found" description="Try a different search term." icon={Newspaper} />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {news.data?.data.map((post) => (
                <NewsCard key={post.id} post={post} />
              ))}
            </div>
            <Pagination meta={news.data?.meta} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

export function NewsDetail() {
  const { slug = '' } = useParams();

  const post = useQuery({
    queryKey: ['news', slug],
    queryFn: () => apiGet<NewsPost>(`/news/${slug}`),
  });

  if (post.isLoading) {
    return (
      <div className="container-page py-10">
        <LoadingState label="Loading article…" />
      </div>
    );
  }

  if (post.isError || !post.data) {
    return (
      <div className="container-page py-10">
        <ErrorState message="This article could not be found." onRetry={() => void post.refetch()} />
      </div>
    );
  }

  const article = post.data;

  return (
    <article className="container-page py-10">
      <Link
        to="/news"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        All news
      </Link>

      <header className="mx-auto mt-8 max-w-3xl">
        <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-volt-400">
          <CalendarDays className="h-3.5 w-3.5" />
          {formatDateTime(article.published_at ?? article.created_at)}
        </p>
        <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
          {article.title}
        </h1>
        {article.excerpt && <p className="mt-4 text-lg text-slate-400">{article.excerpt}</p>}
        <div className="mt-6 flex items-center gap-3 border-y border-white/[0.06] py-4">
          <Avatar src={article.author?.avatar_url} name={article.author?.name} size="sm" />
          <div>
            <p className="text-sm font-semibold text-white">{article.author?.name ?? 'ARENA X Staff'}</p>
            <p className="inline-flex items-center gap-1 text-xs text-slate-500">
              <UserIcon className="h-3 w-3" />
              {article.author?.username ? `@${article.author.username}` : 'Editorial team'}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto mt-8 max-w-3xl">
        {article.image_url && (
          <img
            src={article.image_url}
            alt={article.title}
            className="mb-8 w-full rounded-2xl border border-white/[0.06] object-cover"
          />
        )}
        <div className="whitespace-pre-line text-base leading-relaxed text-slate-300">
          {article.body ?? article.excerpt ?? 'No content available.'}
        </div>
      </div>
    </article>
  );
}
