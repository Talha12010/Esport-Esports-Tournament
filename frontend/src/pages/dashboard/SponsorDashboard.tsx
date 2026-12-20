import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Building2, Handshake, Megaphone, Target } from 'lucide-react';
import { apiGet, apiPage, apiPost, errorMessage } from '@/lib/api';
import { formatCurrency, formatDate, labelize } from '@/lib/format';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatCard } from '@/components/ui/blocks';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import type { Sponsor, SponsorshipPackage, Tournament } from '@/types';

const emptyProfile = {
  company_name: '',
  website: '',
  description: '',
  category: '',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
};

export function SponsorDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const [profile, setProfile] = useState(emptyProfile);
  const [application, setApplication] = useState({ tournament_id: '', package_id: '', message: '' });

  const sponsor = useQuery({
    queryKey: ['sponsors', 'mine'],
    queryFn: () => apiGet<Sponsor | null>('/sponsors/mine'),
  });

  const packages = useQuery({
    queryKey: ['sponsorship-packages'],
    queryFn: () => apiGet<SponsorshipPackage[]>('/sponsorship-packages'),
  });

  const tournaments = useQuery({
    queryKey: ['tournaments', 'sponsor-picker'],
    queryFn: () => apiPage<Tournament>('/tournaments', { params: { status: 'registration_open' } }),
  });

  const applyProfile = useMutation({
    mutationFn: () => apiPost('/sponsors/apply', { ...profile, website: profile.website || null, description: profile.description || null }),
    onSuccess: () => {
      toast.success('Sponsor profile submitted for review');
      void sponsor.refetch();
    },
    onError: (error) => toast.error('Could not submit profile', errorMessage(error)),
  });

  const applySponsorship = useMutation({
    mutationFn: () =>
      apiPost('/sponsorships', {
        tournament_id: Number(application.tournament_id),
        package_id: application.package_id ? Number(application.package_id) : null,
        message: application.message || null,
      }),
    onSuccess: () => {
      toast.success('Sponsorship application submitted');
      setApplication({ tournament_id: '', package_id: '', message: '' });
      void sponsor.refetch();
    },
    onError: (error) => toast.error('Could not apply', errorMessage(error)),
  });

  if (sponsor.isLoading) {
    return <LoadingState label="Loading sponsor profile…" />;
  }

  if (sponsor.isError) {
    return <ErrorState onRetry={() => void sponsor.refetch()} />;
  }

  const data = sponsor.data;
  const applications = data?.applications ?? [];
  const approved = applications.filter((item) => ['approved', 'active'].includes(item.status)).length;
  const pending = applications.filter((item) => ['submitted', 'under_review'].includes(item.status)).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={data ? labelize(data.status ?? 'pending') : 'Partnerships'}
        title="Sponsor hub"
        description="Discover sponsorship packages, apply to events, and track campaign approvals."
      />

      {!data ? (
        <Card className="mx-auto max-w-2xl">
          <CardHeader>
            <CardTitle>Create sponsor profile</CardTitle>
            <Building2 className="h-4 w-4 text-volt-300" />
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-slate-400">
              Submit your brand details for platform review. Approved sponsors can apply to tournaments and manage campaigns.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="sp-company">Company name</Label>
                <Input id="sp-company" value={profile.company_name} onChange={(event) => setProfile({ ...profile, company_name: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="sp-contact">Contact name</Label>
                <Input id="sp-contact" value={profile.contact_name} onChange={(event) => setProfile({ ...profile, contact_name: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="sp-email">Contact email</Label>
                <Input id="sp-email" type="email" value={profile.contact_email || user?.email || ''} onChange={(event) => setProfile({ ...profile, contact_email: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="sp-website">Website</Label>
                <Input id="sp-website" placeholder="https://" value={profile.website} onChange={(event) => setProfile({ ...profile, website: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="sp-phone">Phone</Label>
                <Input id="sp-phone" value={profile.contact_phone} onChange={(event) => setProfile({ ...profile, contact_phone: event.target.value })} />
              </div>
              <div>
                <Label htmlFor="sp-category">Category</Label>
                <Input id="sp-category" placeholder="e.g. hardware" value={profile.category} onChange={(event) => setProfile({ ...profile, category: event.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="sp-description">About the brand</Label>
                <Textarea id="sp-description" rows={4} value={profile.description} onChange={(event) => setProfile({ ...profile, description: event.target.value })} />
              </div>
            </div>
            <Button
              size="sm"
              disabled={!profile.company_name.trim() || !profile.contact_name.trim() || !profile.contact_email.trim()}
              loading={applyProfile.isPending}
              onClick={() => applyProfile.mutate()}
            >
              Submit for review
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Applications" value={applications.length} icon={Handshake} />
            <StatCard label="Approved" value={approved} hint="Live campaigns" icon={Megaphone} />
            <StatCard label="Pending" value={pending} hint="Awaiting organizer decision" icon={Target} />
            <StatCard label="Packages" value={packages.data?.length ?? 0} hint="Available tiers" icon={Building2} />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>My applications</CardTitle>
                  <Handshake className="h-4 w-4 text-neon-400" />
                </CardHeader>
                <CardContent>
                  {applications.length === 0 ? (
                    <p className="text-sm text-slate-500">No sponsorship applications yet.</p>
                  ) : (
                    <Table>
                      <THead>
                        <TR>
                          <TH>Tournament</TH>
                          <TH>Package</TH>
                          <TH>Status</TH>
                          <TH>Submitted</TH>
                        </TR>
                      </THead>
                      <TBody>
                        {applications.map((item) => (
                          <TR key={item.id}>
                            <TD>
                              <Link to={`/tournaments/${item.tournament?.slug ?? ''}`} className="font-semibold text-white hover:text-volt-200">
                                {item.tournament?.title ?? `Event #${item.tournament_id}`}
                              </Link>
                            </TD>
                            <TD className="text-xs text-slate-400">{item.package?.name ?? 'Custom'}</TD>
                            <TD><Badge status={item.status} dot /></TD>
                            <TD className="text-xs text-slate-500">{formatDate(item.created_at)}</TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  )}
                </CardContent>
              </Card>

              <div>
                <p className="mb-2 font-display text-sm font-bold text-white">Available packages</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(packages.data ?? []).map((tier) => (
                    <div key={tier.id} className="rounded-xl border border-white/[0.06] bg-arena-850/60 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-white">{tier.name}</p>
                        <Badge tone="violet">{tier.level ?? 'Tier'}</Badge>
                      </div>
                      <p className="mt-1 font-display text-lg font-bold text-volt-300">
                        {formatCurrency(tier.price, tier.currency)}
                      </p>
                      {tier.description && <p className="mt-1 text-xs text-slate-400">{tier.description}</p>}
                      {tier.benefits && tier.benefits.length > 0 && (
                        <ul className="mt-2 space-y-1 text-[11px] text-slate-400">
                          {tier.benefits.map((benefit) => (
                            <li key={benefit}>· {benefit}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <Card className="h-fit">
              <CardHeader>
                <CardTitle>Apply to a tournament</CardTitle>
                <Target className="h-4 w-4 text-volt-300" />
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label htmlFor="app-tournament">Tournament</Label>
                  <Select
                    id="app-tournament"
                    value={application.tournament_id}
                    onChange={(event) => setApplication({ ...application, tournament_id: event.target.value })}
                  >
                    <option value="">Select an event</option>
                    {(tournaments.data?.data ?? []).map((tournament) => (
                      <option key={tournament.id} value={tournament.id}>
                        {tournament.title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="app-package">Package</Label>
                  <Select
                    id="app-package"
                    value={application.package_id}
                    onChange={(event) => setApplication({ ...application, package_id: event.target.value })}
                  >
                    <option value="">Custom proposal</option>
                    {(packages.data ?? []).map((tier) => (
                      <option key={tier.id} value={tier.id}>
                        {tier.name} · {formatCurrency(tier.price, tier.currency)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="app-message">Message</Label>
                  <Textarea
                    id="app-message"
                    rows={4}
                    placeholder="Outline your campaign idea and deliverables."
                    value={application.message}
                    onChange={(event) => setApplication({ ...application, message: event.target.value })}
                  />
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  disabled={!application.tournament_id}
                  loading={applySponsorship.isPending}
                  onClick={() => applySponsorship.mutate()}
                >
                  Submit application
                </Button>
                <p className="text-[11px] text-slate-500">
                  Organizers review sponsorship requests from their tournament dashboard.
                </p>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
