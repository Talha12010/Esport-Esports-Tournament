<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DisputeController;
use App\Http\Controllers\Api\EvidenceController;
use App\Http\Controllers\Api\FollowController;
use App\Http\Controllers\Api\GameController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\MatchController;
use App\Http\Controllers\Api\NewsController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OrganizerController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\PlayerController;
use App\Http\Controllers\Api\RankingController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\ScoreboardController;
use App\Http\Controllers\Api\SearchController;
use App\Http\Controllers\Api\SponsorController;
use App\Http\Controllers\Api\StreamController;
use App\Http\Controllers\Api\TeamController;
use App\Http\Controllers\Api\TournamentController;
use App\Http\Controllers\Api\TwoFactorController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->middleware('throttle:api')->group(function () {
    Route::get('/health', HealthController::class);

    Route::middleware('throttle:auth')->group(function () {
        Route::post('/register', [AuthController::class, 'register']);
        Route::post('/login', [AuthController::class, 'login']);
    });

    Route::post('/two-factor/login', [TwoFactorController::class, 'login'])->middleware('throttle:10,1');

    Route::get('/evidence/{evidence}/download', [EvidenceController::class, 'downloadMatch'])
        ->middleware('signed')
        ->name('evidence.download');

    Route::get('/dispute-evidence/{evidence}/download', [EvidenceController::class, 'downloadDispute'])
        ->middleware('signed')
        ->name('dispute-evidence.download');

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::get('/matches/mine', [MatchController::class, 'myMatches']);
        Route::get('/teams/mine', [TeamController::class, 'myTeams']);
        Route::get('/sponsors/mine', [SponsorController::class, 'mySponsor']);
    });

    Route::middleware('optional.sanctum')->group(function () {
        Route::get('/games', [GameController::class, 'index']);
        Route::get('/games/{game}', [GameController::class, 'show']);

        Route::get('/players', [PlayerController::class, 'index']);
        Route::get('/players/{player}', [PlayerController::class, 'show']);
        Route::get('/players/{player}/statistics', [PlayerController::class, 'statistics']);
        Route::get('/players/{player}/matches', [PlayerController::class, 'matches']);

        Route::get('/teams', [TeamController::class, 'index']);
        Route::get('/teams/{team}', [TeamController::class, 'show']);

        Route::get('/tournaments', [TournamentController::class, 'index']);
        Route::get('/tournaments/{tournament}', [TournamentController::class, 'show']);
        Route::get('/tournaments/{tournament}/participants', [TournamentController::class, 'participants']);
        Route::get('/tournaments/{tournament}/standings', [TournamentController::class, 'standings']);
        Route::get('/tournaments/{tournament}/bracket', [TournamentController::class, 'bracket']);
        Route::get('/tournaments/{tournament}/matches', [TournamentController::class, 'matches']);
        Route::get('/tournaments/{tournament}/announcements', [TournamentController::class, 'announcements']);
        Route::get('/tournaments/{tournament}/scoreboard', [ScoreboardController::class, 'tournament']);

        Route::get('/matches/live', [MatchController::class, 'live']);
        Route::get('/matches', [MatchController::class, 'index']);
        Route::get('/matches/{match}', [MatchController::class, 'show']);
        Route::get('/matches/{match}/scoreboard', [ScoreboardController::class, 'match']);

        Route::get('/rankings/players', [RankingController::class, 'players']);
        Route::get('/rankings/teams', [RankingController::class, 'teams']);
        Route::get('/rankings/games', [RankingController::class, 'games']);
        Route::get('/rankings/history', [RankingController::class, 'history']);

        Route::get('/news', [NewsController::class, 'index']);
        Route::get('/news/{post}', [NewsController::class, 'show'])->name('news.show');

        Route::get('/search', [SearchController::class, 'search']);

        Route::get('/sponsors', [SponsorController::class, 'index']);
        Route::get('/sponsors/{sponsor}', [SponsorController::class, 'show']);
        Route::get('/sponsorship-packages', [SponsorController::class, 'packages']);

        Route::get('/advertisements', [SponsorController::class, 'advertisements']);
        Route::post('/advertisements/{advertisement}/track', [SponsorController::class, 'trackAdvertisement']);

        Route::get('/streams', [StreamController::class, 'index']);
        Route::get('/streams/{stream}', [StreamController::class, 'show']);
        Route::get('/overlays/{token}', [StreamController::class, 'publicOverlay']);

        Route::get('/followers/{type}/{id}', [FollowController::class, 'followers']);

        Route::get('/subscription-plans', [PaymentController::class, 'plans']);
    });

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/me', [AuthController::class, 'me']);
        Route::put('/players/profile', [AuthController::class, 'updateProfile']);
        Route::put('/me/password', [AuthController::class, 'updatePassword']);

        Route::get('/follows', [FollowController::class, 'index']);
        Route::post('/follows/toggle', [FollowController::class, 'toggle']);
        Route::delete('/follows/{follow}', [FollowController::class, 'destroy']);

        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
        Route::get('/notifications/preferences', [NotificationController::class, 'preferences']);
        Route::put('/notifications/preferences', [NotificationController::class, 'updatePreferences']);
        Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::post('/notifications/{notification}/read', [NotificationController::class, 'markRead']);
        Route::delete('/notifications/{notification}', [NotificationController::class, 'destroy']);

        Route::post('/email/resend', [AuthController::class, 'resendVerification'])->middleware('throttle:6,1');

        Route::get('/two-factor', [TwoFactorController::class, 'status']);
        Route::post('/two-factor/enable', [TwoFactorController::class, 'enable']);
        Route::post('/two-factor/confirm', [TwoFactorController::class, 'confirm']);
        Route::post('/two-factor/disable', [TwoFactorController::class, 'disable']);
        Route::post('/two-factor/recovery-codes', [TwoFactorController::class, 'regenerateRecoveryCodes']);
    });

    Route::middleware(['auth:sanctum', 'active', 'verified'])->group(function () {
        Route::put('/matches/{match}', [MatchController::class, 'update']);
        Route::patch('/matches/{match}', [MatchController::class, 'update']);
        Route::post('/matches/{match}/reschedule', [MatchController::class, 'reschedule']);
        Route::post('/matches/{match}/referee', [MatchController::class, 'assignReferee']);
        Route::post('/matches/{match}/room', [MatchController::class, 'publishRoom']);
        Route::post('/matches/{match}/start', [MatchController::class, 'start']);
        Route::post('/matches/{match}/cancel', [MatchController::class, 'cancel']);
        Route::post('/matches/{match}/result', [MatchController::class, 'submitResult']);
        Route::post('/matches/{match}/forfeit', [MatchController::class, 'recordForfeit']);
        Route::get('/matches/{match}/messages', [MatchController::class, 'messages']);
        Route::post('/matches/{match}/messages', [MatchController::class, 'postMessage']);
        Route::post('/matches/{match}/evidence', [MatchController::class, 'uploadEvidence']);
        Route::get('/matches/{match}/evidence', [MatchController::class, 'evidence']);

        Route::post('/results/{result}/accept', [MatchController::class, 'acceptResult']);
        Route::post('/results/{result}/verify', [MatchController::class, 'verifyResult']);
        Route::post('/results/{result}/reject', [MatchController::class, 'rejectResult']);
        Route::post('/results/{result}/reopen', [MatchController::class, 'reopenResult']);
        Route::post('/results/{result}/dispute', [MatchController::class, 'disputeResult']);

        Route::get('/disputes', [DisputeController::class, 'index']);
        Route::post('/disputes', [DisputeController::class, 'store']);
        Route::get('/disputes/{dispute}', [DisputeController::class, 'show']);
        Route::post('/disputes/{dispute}/messages', [DisputeController::class, 'message']);
        Route::post('/disputes/{dispute}/assign', [DisputeController::class, 'assign']);
        Route::patch('/disputes/{dispute}/status', [DisputeController::class, 'status']);
        Route::post('/disputes/{dispute}/resolve', [DisputeController::class, 'resolve']);
        Route::post('/disputes/{dispute}/escalate', [DisputeController::class, 'escalate']);
        Route::post('/disputes/{dispute}/evidence', [DisputeController::class, 'uploadEvidence']);
        Route::get('/disputes/{dispute}/evidence', [DisputeController::class, 'evidence']);

        Route::post('/teams', [TeamController::class, 'store']);
        Route::put('/teams/{team}', [TeamController::class, 'update']);
        Route::patch('/teams/{team}', [TeamController::class, 'update']);
        Route::post('/teams/{team}/invite', [TeamController::class, 'invite']);
        Route::post('/teams/{team}/applications', [TeamController::class, 'apply']);
        Route::get('/teams/{team}/applications', [TeamController::class, 'applications']);
        Route::patch('/team-applications/{application}', [TeamController::class, 'reviewApplication']);
        Route::patch('/teams/{team}/members/{member}', [TeamController::class, 'updateMember']);
        Route::delete('/teams/{team}/members/{member}', [TeamController::class, 'removeMember']);
        Route::post('/teams/{team}/captain', [TeamController::class, 'setCaptain']);
        Route::post('/teams/{team}/transfer-ownership', [TeamController::class, 'transferOwnership']);
        Route::post('/teams/{team}/roster-lock', [TeamController::class, 'toggleRosterLock']);
        Route::get('/teams/{team}/messages', [TeamController::class, 'messages']);
        Route::post('/teams/{team}/messages', [TeamController::class, 'postMessage']);
        Route::get('/team-invitations', [TeamController::class, 'invitations']);
        Route::post('/team-invitations/{invitation}/respond', [TeamController::class, 'respondToInvitation']);

        Route::post('/tournaments', [TournamentController::class, 'store']);
        Route::post('/tournaments/{tournament}/register', [TournamentController::class, 'register']);
        Route::get('/my/registrations', [TournamentController::class, 'myRegistrations']);
        Route::post('/registrations/{registration}/withdraw', [TournamentController::class, 'withdrawRegistration']);

        Route::get('/organizer/dashboard', [OrganizerController::class, 'dashboard']);
        Route::get('/organizer/export/analytics', [OrganizerController::class, 'exportAnalytics']);
        Route::get('/organizer/referees', [OrganizerController::class, 'referees']);

        Route::get('/reports/tournaments', [ReportController::class, 'tournaments']);
        Route::get('/reports/organizer', [ReportController::class, 'organizer']);

        Route::get('/search/history', [SearchController::class, 'history']);
        Route::delete('/search/history', [SearchController::class, 'clearHistory']);

        Route::get('/rankings/me', [RankingController::class, 'me']);

        Route::get('/me/subscription', [PaymentController::class, 'mySubscription']);
        Route::post('/subscriptions', [PaymentController::class, 'subscribe']);
        Route::delete('/subscriptions/{subscription}', [PaymentController::class, 'cancelSubscription']);
        Route::post('/entry-fees/{payment}/verify', [PaymentController::class, 'verifyEntryFee']);
        Route::post('/registrations/{registration}/refunds', [PaymentController::class, 'requestRefund']);
        Route::get('/refunds', [PaymentController::class, 'refunds']);
        Route::patch('/refunds/{refund}', [PaymentController::class, 'processRefund']);
        Route::get('/tournaments/{tournament}/payouts', [PaymentController::class, 'tournamentPayouts']);
        Route::post('/tournaments/{tournament}/payouts/generate', [PaymentController::class, 'generatePayouts']);
        Route::patch('/payouts/{payout}', [PaymentController::class, 'markPayout']);

        Route::post('/sponsors/apply', [SponsorController::class, 'apply']);
        Route::post('/sponsorships', [SponsorController::class, 'applySponsorship']);
        Route::get('/sponsorships/mine', [SponsorController::class, 'myApplications']);
        Route::get('/sponsorship-applications', [SponsorController::class, 'applications']);
        Route::patch('/sponsorship-applications/{application}', [SponsorController::class, 'reviewApplication']);
        Route::post('/tournaments/{tournament}/sponsors', [SponsorController::class, 'attachToTournament']);
        Route::delete('/tournaments/{tournament}/sponsors/{sponsor}', [SponsorController::class, 'detachFromTournament']);

        Route::post('/streams', [StreamController::class, 'store']);
        Route::put('/streams/{stream}', [StreamController::class, 'update']);
        Route::patch('/streams/{stream}', [StreamController::class, 'update']);
        Route::delete('/streams/{stream}', [StreamController::class, 'destroy']);
        Route::get('/broadcast-overlays', [StreamController::class, 'overlays']);
        Route::post('/broadcast-overlays', [StreamController::class, 'storeOverlay']);
        Route::put('/broadcast-overlays/{overlay}', [StreamController::class, 'updateOverlay']);
        Route::patch('/broadcast-overlays/{overlay}', [StreamController::class, 'updateOverlay']);
        Route::delete('/broadcast-overlays/{overlay}', [StreamController::class, 'destroyOverlay']);

        Route::post('/reports', [AdminController::class, 'storeReport']);

        Route::middleware('throttle:api')->group(function () {
            Route::put('/tournaments/{tournament}', [TournamentController::class, 'update']);
            Route::patch('/tournaments/{tournament}', [TournamentController::class, 'update']);
            Route::delete('/tournaments/{tournament}', [TournamentController::class, 'destroy']);
            Route::post('/tournaments/{tournament}/publish', [TournamentController::class, 'publish']);
            Route::get('/tournaments/{tournament}/registrations', [TournamentController::class, 'registrations']);
            Route::get('/tournaments/{tournament}/export/participants', [TournamentController::class, 'exportParticipants']);
            Route::post('/registrations/{registration}/approve', [TournamentController::class, 'approveRegistration']);
            Route::post('/registrations/{registration}/reject', [TournamentController::class, 'rejectRegistration']);
            Route::post('/registrations/{registration}/request-correction', [TournamentController::class, 'requestCorrection']);
            Route::post('/tournaments/{tournament}/registrations/lock', [TournamentController::class, 'lockRegistration']);
            Route::patch('/registrations/{registration}/seed', [TournamentController::class, 'setSeed']);
            Route::post('/tournaments/{tournament}/generate-bracket', [TournamentController::class, 'generateBracket']);
            Route::post('/tournaments/{tournament}/next-swiss-round', [TournamentController::class, 'nextSwissRound']);
            Route::post('/tournaments/{tournament}/group-playoffs', [TournamentController::class, 'groupPlayoffs']);
            Route::delete('/brackets/{bracket}', [TournamentController::class, 'deleteBracket']);
            Route::post('/tournaments/{tournament}/announcements', [TournamentController::class, 'postAnnouncement']);
            Route::get('/tournaments/{tournament}/analytics', [TournamentController::class, 'analytics']);
        });

        Route::prefix('admin')->group(function () {
            Route::get('/dashboard', [AdminController::class, 'dashboard']);
            Route::get('/analytics', [AdminController::class, 'analytics']);
            Route::get('/users', [AdminController::class, 'users']);
            Route::get('/users/{user}', [AdminController::class, 'showUser']);
            Route::put('/users/{user}', [AdminController::class, 'updateUser']);
            Route::patch('/users/{user}', [AdminController::class, 'updateUser']);
            Route::get('/teams', [AdminController::class, 'teams']);
            Route::put('/teams/{team}', [AdminController::class, 'updateTeam']);
            Route::patch('/teams/{team}', [AdminController::class, 'updateTeam']);
            Route::get('/tournaments', [AdminController::class, 'tournaments']);
            Route::put('/tournaments/{tournament}', [AdminController::class, 'updateTournament']);
            Route::patch('/tournaments/{tournament}', [AdminController::class, 'updateTournament']);
            Route::get('/payments', [AdminController::class, 'payments']);
            Route::get('/reports', [AdminController::class, 'reports']);
            Route::patch('/reports/{report}', [AdminController::class, 'resolveReport']);
            Route::get('/settings', [AdminController::class, 'settings']);
            Route::put('/settings', [AdminController::class, 'updateSettings']);
            Route::get('/audit-logs', [AdminController::class, 'auditLogs']);
            Route::get('/activity-logs', [AdminController::class, 'activityLogs']);
            Route::get('/transactions', [PaymentController::class, 'transactions']);
            Route::post('/rankings/rebuild', [RankingController::class, 'rebuild']);
            Route::get('/sponsors', [SponsorController::class, 'adminIndex']);
            Route::patch('/sponsors/{sponsor}', [SponsorController::class, 'updateStatus']);
            Route::post('/advertisements', [SponsorController::class, 'storeAdvertisement']);
            Route::post('/games', [GameController::class, 'store']);
            Route::put('/games/{game}', [GameController::class, 'update']);
            Route::patch('/games/{game}', [GameController::class, 'update']);
            Route::delete('/games/{game}', [GameController::class, 'destroy']);
            Route::post('/news', [NewsController::class, 'store']);
            Route::put('/news/{post}', [NewsController::class, 'update']);
            Route::patch('/news/{post}', [NewsController::class, 'update']);
            Route::delete('/news/{post}', [NewsController::class, 'destroy']);
        });
    });
});
