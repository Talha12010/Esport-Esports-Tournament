<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class EmailVerificationController extends Controller
{
    public function notice(): RedirectResponse
    {
        return redirect()->away($this->frontendUrl('/verify-email'));
    }

    public function verify(Request $request, string $id, string $hash): RedirectResponse
    {
        $user = User::find($id);

        if (! $user || ! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            return $this->failed();
        }

        if ($user->hasVerifiedEmail()) {
            return redirect()->away($this->frontendUrl('/verify-email?verified=1'));
        }

        $user->markEmailAsVerified();

        AuditLogger::log('auth.email_verified', $user, [], $user);

        return redirect()->away($this->frontendUrl('/verify-email?verified=1'));
    }

    public function invalidSignature(): RedirectResponse
    {
        return $this->failed();
    }

    private function failed(): RedirectResponse
    {
        return redirect()->away($this->frontendUrl('/verify-email?verify_error=1'));
    }

    private function frontendUrl(string $path): string
    {
        return config('app.frontend_url').$path;
    }
}
