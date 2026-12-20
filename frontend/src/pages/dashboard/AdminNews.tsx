import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Newspaper, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiDelete, apiPage, apiPost, apiPut, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { NewsPost } from '@/types';

const emptyPost = { title: '', excerpt: '', body: '', image_url: '', status: 'published' };

export function AdminNews() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<NewsPost | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyPost);

  const posts = useQuery({
    queryKey: ['admin', 'news', page],
    queryFn: () => apiPage<NewsPost>('/news', { params: { all: 1, page } }),
  });

  const save = useMutation({
    mutationFn: () =>
      editing
        ? apiPut(`/admin/news/${editing.id}`, { ...form, excerpt: form.excerpt || null, image_url: form.image_url || null })
        : apiPost('/admin/news', { ...form, excerpt: form.excerpt || null, image_url: form.image_url || null }),
    onSuccess: () => {
      toast.success(editing ? 'Article updated' : 'Article published');
      setOpen(false);
      void posts.refetch();
    },
    onError: (error) => toast.error('Could not save article', errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiDelete(`/admin/news/${id}`),
    onSuccess: () => {
      toast.info('Article deleted');
      void posts.refetch();
    },
    onError: (error) => toast.error('Could not delete article', errorMessage(error)),
  });

  const startCreate = () => {
    setEditing(null);
    setForm(emptyPost);
    setOpen(true);
  };

  const startEdit = (post: NewsPost) => {
    setEditing(post);
    setForm({
      title: post.title,
      excerpt: post.excerpt ?? '',
      body: post.body ?? '',
      image_url: post.image_url ?? '',
      status: post.status ?? 'published',
    });
    setOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Content"
        title="Newsroom"
        description="Publish platform announcements and esports stories."
        actions={
          <Button size="sm" onClick={startCreate}>
            <Plus className="h-4 w-4" />
            New article
          </Button>
        }
      />

      {posts.isLoading ? (
        <LoadingState />
      ) : posts.isError ? (
        <ErrorState onRetry={() => void posts.refetch()} />
      ) : (posts.data?.data.length ?? 0) === 0 ? (
        <EmptyState title="No articles" description="Write the first newsroom post." icon={Newspaper} />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
            <Table>
              <THead>
                <TR>
                  <TH>Article</TH>
                  <TH>Author</TH>
                  <TH>Status</TH>
                  <TH>Published</TH>
                  <TH className="text-right">Actions</TH>
                </TR>
              </THead>
              <TBody>
                {posts.data?.data.map((post) => (
                  <TR key={post.id}>
                    <TD>
                      <p className="font-semibold text-white">{post.title}</p>
                      <p className="line-clamp-1 text-[11px] text-slate-500">{post.excerpt ?? `/${post.slug}`}</p>
                    </TD>
                    <TD className="text-xs text-slate-400">{post.author?.name ?? 'ARENA X'}</TD>
                    <TD><Badge status={post.status ?? 'draft'} dot /></TD>
                    <TD className="text-xs text-slate-500">{formatDateTime(post.published_at)}</TD>
                    <TD className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => startEdit(post)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => remove.mutate(post.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <Pagination meta={posts.data?.meta} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit article' : 'New article'}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="sm" disabled={!form.title.trim() || !form.body.trim()} loading={save.isPending} onClick={() => save.mutate()}>
              Save article
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label htmlFor="news-title">Title</Label>
            <Input id="news-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="news-excerpt">Excerpt</Label>
            <Input id="news-excerpt" value={form.excerpt} onChange={(event) => setForm({ ...form, excerpt: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="news-body">Body</Label>
            <Textarea id="news-body" rows={8} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="news-image">Cover image URL</Label>
              <Input id="news-image" value={form.image_url} onChange={(event) => setForm({ ...form, image_url: event.target.value })} />
            </div>
            <div>
              <Label htmlFor="news-status">Status</Label>
              <Select id="news-status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </Select>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
