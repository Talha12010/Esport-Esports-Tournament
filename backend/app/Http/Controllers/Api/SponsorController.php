<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\SponsorResource;
use App\Models\AdvertisingCampaign;
use App\Models\AdvertisementEvent;
use App\Models\Sponsor;
use App\Models\SponsorshipApplication;
use App\Models\SponsorshipPackage;
use App\Models\Tournament;
use App\Models\TournamentSponsor;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class SponsorController extends Controller
{
    public function index(Request $request)
    {
        $sponsors = Sponsor::where('status', 'approved')
            ->when($request->filled('q'), fn ($query) => $query->where('company_name', 'like', '%'.$request->string('q').'%'))
            ->latest()
            ->paginate(24);

        return SponsorResource::collection($sponsors);
    }

    public function show(string $sponsor)
    {
        $model = Sponsor::where('slug', $sponsor)->where('status', 'approved')->firstOrFail();

        return $this->ok(new SponsorResource($model->load('tournaments.tournament')));
    }

    public function apply(Request $request)
    {
        $data = $request->validate([
            'company_name' => ['required', 'string', 'max:160'],
            'website' => ['nullable', 'url', 'max:255'],
            'logo_url' => ['nullable', 'url', 'max:500'],
            'description' => ['nullable', 'string', 'max:2000'],
            'contact_name' => ['required', 'string', 'max:120'],
            'contact_email' => ['required', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:40'],
            'category' => ['nullable', 'string', 'max:40'],
        ]);

        if (Sponsor::where('user_id', $request->user()->id)->exists()) {
            return response()->json(['success' => false, 'message' => 'You already have a sponsor profile.'], 422);
        }

        $sponsor = Sponsor::create([
            ...$data,
            'user_id' => $request->user()->id,
            'slug' => Str::slug($data['company_name']),
            'status' => 'pending',
        ]);

        AuditLogger::log('sponsor.application.submitted', $sponsor);

        return $this->ok(new SponsorResource($sponsor), 'Sponsor application submitted.', 201);
    }

    public function mySponsor(Request $request)
    {
        $sponsor = Sponsor::with(['applications.tournament', 'applications.package'])
            ->where('user_id', $request->user()->id)
            ->first();

        return $this->ok($sponsor);
    }

    public function packages()
    {
        return $this->ok(SponsorshipPackage::where('is_active', true)->orderByDesc('price')->get());
    }

    public function applySponsorship(Request $request)
    {
        $data = $request->validate([
            'tournament_id' => ['required', 'exists:tournaments,id'],
            'package_id' => ['nullable', 'exists:sponsorship_packages,id'],
            'message' => ['nullable', 'string', 'max:2000'],
            'campaign_starts_at' => ['nullable', 'date'],
            'campaign_ends_at' => ['nullable', 'date', 'after_or_equal:campaign_starts_at'],
        ]);

        $sponsor = Sponsor::where('user_id', $request->user()->id)->firstOrFail();

        $application = SponsorshipApplication::create([
            ...$data,
            'sponsor_id' => $sponsor->id,
            'status' => 'submitted',
        ]);

        AuditLogger::log('sponsorship.application.submitted', $application);

        return $this->ok($application->load(['sponsor', 'tournament', 'package']), 'Sponsorship application submitted.', 201);
    }

    public function myApplications(Request $request)
    {
        $sponsor = Sponsor::where('user_id', $request->user()->id)->first();

        if (! $sponsor) {
            return $this->ok([]);
        }

        return $this->ok(
            $sponsor->applications()->with(['tournament.game', 'package'])->latest()->get()
        );
    }

    public function adminIndex(Request $request)
    {
        $this->requireAdmin();

        $sponsors = Sponsor::when($request->filled('status'), fn ($query) => $query->where('status', $request->string('status')))
            ->withCount('applications')
            ->latest()
            ->paginate(30);

        return SponsorResource::collection($sponsors);
    }

    public function updateStatus(Request $request, Sponsor $sponsor)
    {
        $this->requireAdmin();
        $data = $request->validate([
            'status' => ['required', Rule::in(['pending', 'approved', 'rejected', 'suspended'])],
        ]);

        $sponsor->update($data);
        AuditLogger::log('sponsor.status.updated', $sponsor, $data);

        return $this->ok(new SponsorResource($sponsor->fresh()), 'Sponsor updated.');
    }

    public function applications(Request $request)
    {
        $user = $request->user();
        $query = SponsorshipApplication::with(['sponsor', 'tournament.game', 'package']);

        if ($user->isAdministrator()) {
            // all applications
        } elseif ($request->filled('tournament_id')) {
            $tournament = Tournament::findOrFail((int) $request->input('tournament_id'));
            $this->assertCanManageTournament($tournament);
            $query->where('tournament_id', $tournament->id);
        } elseif ($user->hasRole('sponsor')) {
            $query->whereHas('sponsor', fn ($builder) => $builder->where('user_id', $user->id));
        } else {
            $query->whereHas('tournament', fn ($builder) => $builder->where('organizer_id', $user->id));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return $this->ok($query->latest()->paginate(30));
    }

    public function reviewApplication(Request $request, SponsorshipApplication $application)
    {
        $this->assertCanManageTournament($application->tournament);
        $data = $request->validate([
            'status' => ['required', Rule::in(['approved', 'rejected', 'negotiating'])],
            'contract_details' => ['nullable', 'string', 'max:5000'],
        ]);

        $application->update([
            ...$data,
            'approved_by' => $data['status'] === 'approved' ? $request->user()->id : null,
            'approved_at' => $data['status'] === 'approved' ? now() : null,
        ]);

        if ($data['status'] === 'approved') {
            $exists = TournamentSponsor::where('tournament_id', $application->tournament_id)
                ->where('sponsor_id', $application->sponsor_id)
                ->exists();

            if (! $exists) {
                TournamentSponsor::create([
                    'tournament_id' => $application->tournament_id,
                    'sponsor_id' => $application->sponsor_id,
                    'package_id' => $application->package_id,
                    'placement' => $application->package?->level,
                    'starts_at' => $application->campaign_starts_at,
                    'ends_at' => $application->campaign_ends_at,
                ]);
            }
        }

        AuditLogger::log('sponsorship.application.reviewed', $application, ['status' => $data['status']]);

        return $this->ok($application->fresh(), 'Sponsorship application updated.');
    }

    public function attachToTournament(Request $request, Tournament $tournament)
    {
        $this->assertCanManageTournament($tournament);

        $data = $request->validate([
            'sponsor_id' => ['required', 'exists:sponsors,id'],
            'package_id' => ['nullable', 'exists:sponsorship_packages,id'],
            'placement' => ['nullable', 'string', 'max:40'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
        ]);

        $sponsor = TournamentSponsor::updateOrCreate(
            ['tournament_id' => $tournament->id, 'sponsor_id' => $data['sponsor_id']],
            collect($data)->except('sponsor_id')->all()
        );

        AuditLogger::log('tournament.sponsor.attached', $tournament, ['sponsor_id' => $data['sponsor_id']]);

        return $this->ok($sponsor->load('sponsor', 'package'), 'Sponsor attached.', 201);
    }

    public function detachFromTournament(Tournament $tournament, Sponsor $sponsor)
    {
        $this->assertCanManageTournament($tournament);
        TournamentSponsor::where('tournament_id', $tournament->id)->where('sponsor_id', $sponsor->id)->delete();

        return $this->ok(null, 'Sponsor detached.');
    }

    public function advertisements(Request $request)
    {
        $ads = AdvertisingCampaign::where('status', 'active')
            ->when($request->filled('placement'), fn ($query) => $query->where('placement', $request->string('placement')))
            ->where(fn ($query) => $query->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
            ->where(fn ($query) => $query->whereNull('ends_at')->orWhere('ends_at', '>=', now()))
            ->get();

        return $this->ok($ads);
    }

    public function trackAdvertisement(Request $request, AdvertisingCampaign $advertisement)
    {
        $data = $request->validate(['type' => ['required', Rule::in(['impression', 'click'])]]);

        AdvertisementEvent::create([
            'advertising_campaign_id' => $advertisement->id,
            'type' => $data['type'],
            'ip_hash' => hash('sha256', (string) $request->ip()),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
            'page' => $request->input('page'),
        ]);

        $advertisement->increment($data['type'] === 'click' ? 'clicks' : 'impressions');

        return $this->ok(null, 'Recorded.');
    }

    public function storeAdvertisement(Request $request)
    {
        $this->requireAdmin();

        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'advertiser_name' => ['required', 'string', 'max:160'],
            'image_url' => ['nullable', 'url', 'max:500'],
            'target_url' => ['nullable', 'url', 'max:500'],
            'placement' => ['nullable', 'string', 'max:30'],
            'status' => ['nullable', Rule::in(['draft', 'active', 'paused', 'ended'])],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'budget' => ['nullable', 'numeric', 'min:0'],
        ]);

        $ad = AdvertisingCampaign::create([
            ...$data,
            'created_by' => $request->user()->id,
        ]);

        return $this->ok($ad, 'Campaign created.', 201);
    }
}
