<?php

namespace App\Http\Controllers;

use App\Models\Team;
use App\Models\Tournament;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

abstract class Controller
{
    protected function requireAdmin(): void
    {
        abort_unless(request()->user()?->isAdministrator(), 403, 'Administrator access is required.');
    }

    protected function requireOrganizer(): void
    {
        abort_unless(request()->user()?->isOrganizer(), 403, 'Organizer access is required.');
    }

    protected function canManageTournament(Tournament $tournament, ?User $user = null): bool
    {
        $user ??= request()->user();

        return $user && ($user->isAdministrator() || $tournament->organizer_id === $user->id);
    }

    protected function assertCanManageTournament(Tournament $tournament): void
    {
        abort_unless($this->canManageTournament($tournament), 403, 'You are not authorized to manage this tournament.');
    }

    protected function canManageTeam(Team $team, ?User $user = null): bool
    {
        $user ??= request()->user();

        return $user && ($user->isAdministrator() || $team->canManage($user->id));
    }

    protected function assertCanManageTeam(Team $team): void
    {
        abort_unless($this->canManageTeam($team), 403, 'You are not authorized to manage this team.');
    }

    protected function canViewTournament(Tournament $tournament, ?User $user = null): bool
    {
        $user ??= request()->user();

        return in_array($tournament->status, ['draft', 'private'], true) === false
            || ($user && ($user->isAdministrator() || $tournament->organizer_id === $user->id));
    }

    protected function ok(mixed $data, string $message = 'OK', int $status = 200): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data' => $data,
        ], $status);
    }

    /**
     * @param  list<string>  $header
     * @param  iterable<array<int, mixed>>  $rows
     */
    protected function csvDownload(string $filename, array $header, iterable $rows): StreamedResponse
    {
        return response()->streamDownload(function () use ($header, $rows) {
            $handle = fopen('php://output', 'w');

            fwrite($handle, "\xEF\xBB\xBF");
            fputcsv($handle, $header, ',', '"', '\\');

            foreach ($rows as $row) {
                fputcsv($handle, $row, ',', '"', '\\');
            }

            fclose($handle);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
