<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RolePermissionSeeder extends Seeder
{
    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $permissions = [
            'users.manage', 'games.manage', 'tournaments.manage', 'tournaments.moderate',
            'registrations.manage', 'teams.manage', 'teams.view', 'matches.manage',
            'matches.schedule', 'results.submit', 'results.verify', 'disputes.view',
            'disputes.manage', 'rankings.view', 'payments.manage', 'payments.view',
            'sponsors.manage', 'sponsors.submit', 'reports.view', 'reports.submit',
            'settings.manage', 'audit.view', 'media.upload', 'subscriptions.manage',
            'ads.manage', 'news.manage',
        ];

        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }

        $roles = [
            UserRole::SuperAdmin->value => $permissions,
            UserRole::Admin->value => array_values(array_diff($permissions, ['subscriptions.manage'])),
            UserRole::Organizer->value => [
                'tournaments.manage', 'registrations.manage', 'teams.view', 'matches.manage',
                'matches.schedule', 'results.verify', 'disputes.view', 'disputes.manage',
                'rankings.view', 'payments.view', 'sponsors.manage', 'reports.view',
                'reports.submit', 'media.upload', 'teams.manage',
            ],
            UserRole::Referee->value => [
                'teams.view', 'matches.manage', 'results.verify', 'disputes.view',
                'disputes.manage', 'rankings.view', 'media.upload', 'reports.submit',
            ],
            UserRole::TeamOwner->value => [
                'teams.manage', 'teams.view', 'registrations.manage', 'results.submit',
                'disputes.view', 'disputes.manage', 'rankings.view', 'media.upload',
                'reports.submit', 'sponsors.view',
            ],
            UserRole::Player->value => [
                'teams.view', 'results.submit', 'disputes.view', 'disputes.manage',
                'rankings.view', 'media.upload', 'reports.submit',
            ],
            UserRole::Spectator->value => ['rankings.view', 'teams.view'],
            UserRole::Sponsor->value => ['sponsors.submit', 'sponsors.manage', 'rankings.view'],
        ];

        foreach ($roles as $name => $rolePermissions) {
            $role = Role::firstOrCreate(['name' => $name, 'guard_name' => 'web']);
            $role->syncPermissions(array_intersect($rolePermissions, $permissions));
        }
    }
}
