import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Save, Settings2 } from 'lucide-react';
import { apiGet, apiPut, errorMessage } from '@/lib/api';
import { labelize } from '@/lib/format';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
import { ErrorState, LoadingState, PageHeader } from '@/components/ui/blocks';
import type { SystemSetting } from '@/types';

type Draft = Record<string, SystemSetting>;

const groups = ['general', 'regional', 'competition', 'payments', 'system', 'features'];
const types = ['string', 'boolean', 'integer', 'json'];

export function AdminSettings() {
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>({});
  const [newSetting, setNewSetting] = useState({ key: '', value: '', type: 'string', group: 'general', is_public: false });

  const settings = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => apiGet<Record<string, SystemSetting[]>>('/admin/settings'),
  });

  useEffect(() => {
    if (!settings.data) return;
    const next: Draft = {};
    for (const list of Object.values(settings.data)) {
      for (const setting of list) {
        next[setting.key] = { ...setting };
      }
    }
    setDraft(next);
  }, [settings.data]);

  const save = useMutation({
    mutationFn: () =>
      apiPut('/admin/settings', {
        settings: Object.fromEntries(
          Object.entries(draft).map(([key, setting]) => [
            key,
            { value: setting.value, type: setting.type, group: setting.group, is_public: setting.is_public },
          ]),
        ),
      }),
    onSuccess: () => {
      toast.success('Settings saved');
      void settings.refetch();
    },
    onError: (error) => toast.error('Could not save settings', errorMessage(error)),
  });

  const update = (key: string, patch: Partial<SystemSetting>) => {
    setDraft((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
  };

  const addSetting = () => {
    if (!newSetting.key.trim()) return;
    setDraft((current) => ({
      ...current,
      [newSetting.key]: { ...newSetting, key: newSetting.key },
    }));
    setNewSetting({ key: '', value: '', type: 'string', group: 'general', is_public: false });
  };

  if (settings.isLoading) {
    return <LoadingState label="Loading platform settings…" />;
  }

  if (settings.isError) {
    return <ErrorState onRetry={() => void settings.refetch()} />;
  }

  const byGroup = Object.entries(draft).reduce<Record<string, SystemSetting[]>>((acc, [, setting]) => {
    const group = setting.group || 'general';
    acc[group] = [...(acc[group] ?? []), setting];
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Configuration"
        title="Platform settings"
        description="Tune site copy, regional defaults, competition rules, and feature flags."
        actions={
          <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>
            <Save className="h-4 w-4" />
            Save all
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((group) => (
          <Card key={group}>
            <CardHeader>
              <CardTitle>{labelize(group)}</CardTitle>
              <Badge tone="slate">{(byGroup[group] ?? []).length} keys</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {(byGroup[group] ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">No settings in this group.</p>
              ) : (
                (byGroup[group] ?? [])
                  .sort((a, b) => a.key.localeCompare(b.key))
                  .map((setting) => (
                    <div key={setting.key} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <code className="text-[11px] font-semibold text-volt-200">{setting.key}</code>
                        <div className="flex items-center gap-1.5">
                          <Select
                            className="h-7 w-24 text-[11px]"
                            value={setting.type}
                            onChange={(event) => update(setting.key, { type: event.target.value })}
                          >
                            {types.map((type) => (
                              <option key={type} value={type}>{type}</option>
                            ))}
                          </Select>
                          <label className="flex items-center gap-1 text-[10px] text-slate-500">
                            <input
                              type="checkbox"
                              className="h-3 w-3 accent-volt-600"
                              checked={Boolean(setting.is_public)}
                              onChange={(event) => update(setting.key, { is_public: event.target.checked })}
                            />
                            Public
                          </label>
                        </div>
                      </div>
                      <Input
                        className="mt-2 h-8 text-xs"
                        value={String(setting.value ?? '')}
                        onChange={(event) => update(setting.key, { value: event.target.value })}
                      />
                    </div>
                  ))
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add setting</CardTitle>
          <Plus className="h-4 w-4 text-neon-400" />
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <Label htmlFor="new-key">Key</Label>
              <Input id="new-key" value={newSetting.key} onChange={(event) => setNewSetting({ ...newSetting, key: event.target.value })} />
            </div>
            <div>
              <Label htmlFor="new-value">Value</Label>
              <Input id="new-value" value={newSetting.value} onChange={(event) => setNewSetting({ ...newSetting, value: event.target.value })} />
            </div>
            <div>
              <Label htmlFor="new-type">Type</Label>
              <Select id="new-type" value={newSetting.type} onChange={(event) => setNewSetting({ ...newSetting, type: event.target.value })}>
                {types.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="new-group">Group</Label>
              <Select id="new-group" value={newSetting.group} onChange={(event) => setNewSetting({ ...newSetting, group: event.target.value })}>
                {groups.map((group) => (
                  <option key={group} value={group}>{group}</option>
                ))}
              </Select>
            </div>
            <div className="flex items-end">
              <Button size="sm" variant="secondary" className="w-full" onClick={addSetting} disabled={!newSetting.key.trim()}>
                <Settings2 className="h-4 w-4" />
                Add
              </Button>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">New keys are stored after pressing “Save all”.</p>
        </CardContent>
      </Card>
    </div>
  );
}
