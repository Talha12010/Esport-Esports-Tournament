import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Trophy } from 'lucide-react';
import { apiPage, apiPost, errorMessage } from '@/lib/api';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea, FieldError } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/blocks';
import { Link } from 'react-router-dom';
import type { Game, Tournament } from '@/types';

const formats = [
  ['single_elimination', 'Single elimination'],
  ['double_elimination', 'Double elimination'],
  ['round_robin', 'Round robin'],
  ['swiss', 'Swiss'],
  ['group_stage', 'Group stage'],
  ['group_playoffs', 'Group + playoffs'],
  ['league', 'League'],
  ['battle_royale', 'Battle royale'],
];

const participantTypes = [
  ['team', 'Teams'],
  ['squad', 'Squads'],
  ['duo', 'Duos'],
  ['trio', 'Trios'],
  ['solo', 'Solo'],
];

export function OrganizerNewTournament() {
  const toast = useToast();
  const navigate = useNavigate();

  const games = useQuery({
    queryKey: ['games', 'all'],
    queryFn: () => apiPage<Game>('/games'),
  });

  const [form, setForm] = useState({
    title: '',
    game_id: '',
    description: '',
    region: '',
    platform: '',
    participant_type: 'team',
    format: 'single_elimination',
    max_participants: '16',
    min_participants: '2',
    entry_fee: '0',
    prize_pool: '0',
    currency: 'USD',
    registration_starts_at: '',
    registration_ends_at: '',
    starts_at: '',
    ends_at: '',
    rules_summary: '',
    best_of: '1',
    waitlist_enabled: true,
    auto_approve: false,
    require_referee_verification: true,
    auto_verify_results: false,
    third_place_match: false,
    win_points: '3',
    draw_points: '1',
  });
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof typeof form, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));

  const create = useMutation({
    mutationFn: () =>
      apiPost<Tournament>('/tournaments', {
        title: form.title,
        game_id: Number(form.game_id),
        description: form.description || null,
        region: form.region || null,
        platform: form.platform || null,
        participant_type: form.participant_type,
        format: form.format,
        max_participants: Number(form.max_participants),
        min_participants: Number(form.min_participants),
        entry_fee: Number(form.entry_fee),
        prize_pool: Number(form.prize_pool),
        currency: form.currency,
        registration_starts_at: form.registration_starts_at || null,
        registration_ends_at: form.registration_ends_at || null,
        starts_at: form.starts_at || null,
        ends_at: form.ends_at || null,
        rules_summary: form.rules_summary || null,
        settings: {
          best_of: Number(form.best_of),
          waitlist_enabled: form.waitlist_enabled,
          auto_approve: form.auto_approve,
          require_referee_verification: form.require_referee_verification,
          auto_verify_results: form.auto_verify_results,
          third_place_match: form.third_place_match,
          win_points: Number(form.win_points),
          draw_points: Number(form.draw_points),
        },
      }),
    onSuccess: (tournament) => {
      toast.success('Tournament created', 'Publish it when registration should open.');
      navigate(`/dashboard/organizer/tournaments/${tournament.id}`);
    },
    onError: (err) => {
      const message = errorMessage(err);
      setError(message);
      toast.error('Could not create tournament', message);
    },
  });

  return (
    <div className="space-y-6">
      <Link to="/dashboard/organizer" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" />
        Organizer hub
      </Link>

      <PageHeader
        eyebrow="New event"
        title="Create a tournament"
        description="Set the format and capacity now. Brackets can be generated once registrations close."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-white/[0.06] bg-arena-850/60 p-5">
          <p className="font-display text-sm font-bold text-white">Basics</p>
          <div>
            <Label htmlFor="t-title">Title</Label>
            <Input id="t-title" value={form.title} onChange={(event) => set('title', event.target.value)} placeholder="Arena X Winter Championship" />
            <FieldError message={error ?? undefined} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="t-game">Game</Label>
              <Select id="t-game" value={form.game_id} onChange={(event) => set('game_id', event.target.value)}>
                <option value="">Select a game</option>
                {games.data?.data.map((game) => (
                  <option key={game.id} value={game.id}>
                    {game.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="t-region">Region</Label>
              <Input id="t-region" value={form.region} onChange={(event) => set('region', event.target.value)} placeholder="EU / NA / Global" />
            </div>
          </div>
          <div>
            <Label htmlFor="t-desc">Description</Label>
            <Textarea id="t-desc" rows={4} value={form.description} onChange={(event) => set('description', event.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="t-format">Format</Label>
              <Select id="t-format" value={form.format} onChange={(event) => set('format', event.target.value)}>
                {formats.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="t-type">Participants</Label>
              <Select id="t-type" value={form.participant_type} onChange={(event) => set('participant_type', event.target.value)}>
                {participantTypes.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="t-max">Max entrants</Label>
              <Input id="t-max" type="number" min={2} value={form.max_participants} onChange={(event) => set('max_participants', event.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-min">Min entrants</Label>
              <Input id="t-min" type="number" min={2} value={form.min_participants} onChange={(event) => set('min_participants', event.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-bo">Series</Label>
              <Select id="t-bo" value={form.best_of} onChange={(event) => set('best_of', event.target.value)}>
                {[1, 3, 5, 7].map((value) => (
                  <option key={value} value={value}>
                    Best of {value}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-white/[0.06] bg-arena-850/60 p-5">
          <p className="font-display text-sm font-bold text-white">Schedule & prizes</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="t-reg-start">Registration opens</Label>
              <Input id="t-reg-start" type="datetime-local" value={form.registration_starts_at} onChange={(event) => set('registration_starts_at', event.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-reg-end">Registration closes</Label>
              <Input id="t-reg-end" type="datetime-local" value={form.registration_ends_at} onChange={(event) => set('registration_ends_at', event.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-start">Starts</Label>
              <Input id="t-start" type="datetime-local" value={form.starts_at} onChange={(event) => set('starts_at', event.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-end">Ends</Label>
              <Input id="t-end" type="datetime-local" value={form.ends_at} onChange={(event) => set('ends_at', event.target.value)} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="t-fee">Entry fee</Label>
              <Input id="t-fee" type="number" min={0} value={form.entry_fee} onChange={(event) => set('entry_fee', event.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-prize">Prize pool</Label>
              <Input id="t-prize" type="number" min={0} value={form.prize_pool} onChange={(event) => set('prize_pool', event.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-currency">Currency</Label>
              <Input id="t-currency" value={form.currency} onChange={(event) => set('currency', event.target.value.toUpperCase())} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="t-win">Win points</Label>
              <Input id="t-win" type="number" min={0} value={form.win_points} onChange={(event) => set('win_points', event.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-draw">Draw points</Label>
              <Input id="t-draw" type="number" min={0} value={form.draw_points} onChange={(event) => set('draw_points', event.target.value)} />
            </div>
          </div>

          <div>
            <Label htmlFor="t-rules">Rules summary</Label>
            <Textarea id="t-rules" rows={3} value={form.rules_summary} onChange={(event) => set('rules_summary', event.target.value)} />
          </div>

          <div className="space-y-2">
            {[
              ['waitlist_enabled', 'Enable waitlist when full'],
              ['auto_approve', 'Auto-approve registrations'],
              ['require_referee_verification', 'Require referee verification'],
              ['auto_verify_results', 'Auto-verify official results'],
              ['third_place_match', 'Play a third-place match'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm text-slate-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-white/20 accent-volt-600"
                  checked={Boolean(form[key as keyof typeof form])}
                  onChange={(event) => set(key as keyof typeof form, event.target.checked)}
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <Button
          disabled={!form.title.trim() || !form.game_id || create.isPending}
          loading={create.isPending}
          onClick={() => {
            setError(null);
            create.mutate();
          }}
        >
          <Trophy className="h-4 w-4" />
          Create tournament
        </Button>
      </div>
    </div>
  );
}
