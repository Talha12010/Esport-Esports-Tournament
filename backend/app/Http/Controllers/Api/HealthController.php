<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;

class HealthController extends Controller
{
    public function __invoke()
    {
        $database = true;

        try {
            DB::select('select 1');
        } catch (\Throwable) {
            $database = false;
        }

        return response()->json([
            'success' => true,
            'data' => [
                'status' => $database ? 'ok' : 'degraded',
                'app' => config('app.name'),
                'environment' => app()->environment(),
                'database' => $database,
                'time' => now()->toIso8601String(),
            ],
        ], $database ? 200 : 503);
    }
}
