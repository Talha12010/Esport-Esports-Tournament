<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AuthenticateOptional
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()) {
            $request->setUserResolver(fn () => Auth::guard('sanctum')->user());
        }

        return $next($request);
    }
}
