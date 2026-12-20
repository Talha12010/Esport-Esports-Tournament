import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Gamepad2, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiDelete, apiGet, apiPage, apiPost, apiPut, errorMessage } from '@/lib/api';
import { labelize } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { Game } from '@/types';

const emptyGame = {
  name: '',
  description: '',
  logo_url: '',
  banner_url: '',
  game_type: 'team',
  team_size: '5',
  min_roster: '5',
  max_roster: '7',
  platforms: 'PC',
  positions: '',
  match_types: '5v5',
  scoring_type: 'head_to_head',
  is_active: true,
};

export function AdminGames() {
  const toast = useToast();
  const [editing, setEditing] = useState<Game | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyGame);

  const games = useQuery({
    queryKey: ['admin', 'games'],
    queryFn: () => apiPage<Game>('/games', { params: { include_inactive: 1 } }),
  });

  const startCreate = () => {
    setEditing(null);
    setForm(emptyGame);
    setOpen(true);
  };

  const startEdit = (game: Game) => {
    setEditing(game);
    setForm({
      name: game.name,
      description: game.description ?? '',
      logo_url: game.logo_url ?? '',
      banner_url: game.banner_url ?? '',
      game_type: game.game_type ?? 'team',
      team_size: String(game.team_size ?? 5),
      min_roster: String(game.min_roster ?? 5),
      max_roster: String(game.max_roster ?? 7),
      platforms: (game.platforms ?? []).join(', '),
      positions: (game.positions ?? []).join(', '),
      match_types: (game.match_types ?? []).join(', '),
      scoring_type: game.scoring_type ?? 'head_to_head',
      is_active: Boolean(game.is_active),
    });
    setOpen(true);
  };

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name,
        description: form.description || null,
        logo_url: form.logo_url || null,
        banner_url: form.banner_url || null,
        game_type: form.game_type,
        team_size: Number(form.team_size) || null,
        min_roster: Number(form.min_roster) || null,
        max_roster: Number(form.max_roster) || null,
        platforms: form.platforms.split(',').map((value) => value.trim()).filter(Boolean),
        positions: form.positions.split(',').map((value) => value.trim()).filter(Boolean),
        match_types: form.match_types.split(',').map((value) => value.trim()).filter(Boolean),
        scoring_type: form.scoring_type,
        is_active: form.is_active,
      };
      return editing ? apiPut(`/admin/games/${editing.id}`, payload) : apiPost('/admin/games', payload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Game updated' : 'Game created');
      setOpen(false);
      void games.refetch();
    },
    onError: (error) => toast.error('Could not save game', errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (id: number) => apiDelete(`/admin/games/${id}`),
    onSuccess: () => {
      toast.info('Game deleted');
      void games.refetch();
    },
    onError: (error) => toast.error('Could not delete game', errorMessage(error)),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catalogue"
        title="Games"
        description="Manage supported titles, roster requirements, platforms, and scoring styles."
        actions={
          <Button size="sm" onClick={startCreate}>
            <Plus className="h-4 w-4" />
            New game
          </Button>
        }
      />

      {games.isLoading ? (
        <LoadingState />
      ) : games.isError ? (
        <ErrorState onRetry={() => void games.refetch()} />
      ) : (games.data?.data.length ?? 0) === 0 ? (
        <EmptyState title="No games" description="Add the first supported title." icon={Gamepad2} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-arena-850/60">
          <Table>
            <THead>
              <TR>
                <TH>Game</TH>
                <TH>Type</TH>
                <TH>Roster</TH>
                <TH>Platforms</TH>
                <TH>Tournaments</TH>
                <TH>Status</TH>
                <TH className="text-right">Actions</TH>
              </TR>
            </THead>
            <TBody>
              {games.data?.data.map((game) => (
                <TR key={game.id}>
                  <TD>
                    <p className="font-semibold text-white">{game.name}</p>
                    <p className="text-[11px] text-slate-500">/{game.slug}</p>
                  </TD>
                  <TD className="text-xs text-slate-400">{labelize(game.game_type ?? 'team')}</TD>
                  <TD className="text-xs text-slate-400">{game.min_roster ?? '—'}–{game.max_roster ?? '—'} · {game.team_size ?? '—'}/team</TD>
                  <TD className="text-xs text-slate-400">{(game.platforms ?? []).join(', ') || '—'}</TD>
                  <TD className="text-xs text-slate-300">{game.tournaments_count ?? 0}</TD>
                  <TD><Badge tone={game.is_active ? 'green' : 'slate'}>{game.is_active ? 'Active' : 'Hidden'}</Badge></TD>
                  <TD className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => startEdit(game)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => remove.mutate(game.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'New game'}
        description="Advanced scoring configs, rules, and player fields remain available through the API."
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="sm" disabled={!form.name.trim()} loading={save.isPending} onClick={() => save.mutate()}>Save game</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label htmlFor="game-name">Name</Label>
            <Input id="game-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="game-description">Description</Label>
            <Textarea id="game-description" rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="game-type">Game type</Label>
              <Select id="game-type" value={form.game_type} onChange={(event) => setForm({ ...form, game_type: event.target.value })}>
                {['team', 'individual', 'battle_royale'].map((type) => (
                  <option key={type} value={type}>{labelize(type)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="game-scoring">Scoring</Label>
              <Select id="game-scoring" value={form.scoring_type} onChange={(event) => setForm({ ...form, scoring_type: event.target.value })}>
                {['head_to_head', 'placement', 'points'].map((type) => (
                  <option key={type} value={type}>{labelize(type)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="game-team-size">Team size</Label>
              <Input id="game-team-size" type="number" value={form.team_size} onChange={(event) => setForm({ ...form, team_size: event.target.value })} />
            </div>
            <div>
              <Label htmlFor="game-roster">Roster min / max</Label>
              <div className="flex gap-2">
                <Input type="number" value={form.min_roster} onChange={(event) => setForm({ ...form, min_roster: event.target.value })} />
                <Input type="number" value={form.max_roster} onChange={(event) => setForm({ ...form, max_roster: event.target.value })} />
              </div>
            </div>
            <div>
              <Label htmlFor="game-platforms">Platforms</Label>
              <Input id="game-platforms" placeholder="PC, PS5, Xbox" value={form.platforms} onChange={(event) => setForm({ ...form, platforms: event.target.value })} />
            </div>
            <div>
              <Label htmlFor="game-positions">Positions</Label>
              <Input id="game-positions" placeholder="Duelist, Controller" value={form.positions} onChange={(event) => setForm({ ...form, positions: event.target.value })} />
            </div>
            <div>
              <Label htmlFor="game-match-types">Match types</Label>
              <Input id="game-match-types" placeholder="5v5, 1v1" value={form.match_types} onChange={(event) => setForm({ ...form, match_types: event.target.value })} />
            </div>
            <div>
              <Label htmlFor="game-logo">Logo URL</Label>
              <Input id="game-logo" value={form.logo_url} onChange={(event) => setForm({ ...form, logo_url: event.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input type="checkbox" className="h-4 w-4 accent-volt-600" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} />
            Visible on the public game directory
          </label>
        </div>
      </Modal>
    </div>
  );
}
