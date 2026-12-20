<?php

namespace App\Services;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use InvalidArgumentException;

class TwoFactorAuthenticationService
{
    /**
     * RFC 4648 base32 alphabet (no padding characters).
     */
    private const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    /**
     * Unambiguous alphabet for human-typed recovery codes.
     */
    private const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

    private const STEP_SECONDS = 30;

    private const DIGITS = 6;

    /**
     * Create a fresh base32 TOTP secret.
     */
    public function generateSecret(int $bytes = 20): string
    {
        $random = random_bytes($bytes);
        $secret = '';

        for ($i = 0; $i < $bytes; $i++) {
            $secret .= self::ALPHABET[ord($random[$i]) & 31];
        }

        return $secret;
    }

    /**
     * Build the otpauth:// URI that authenticator apps can scan or paste.
     */
    public function otpauthUri(string $secret, string $account, string $issuer = 'ARENA X'): string
    {
        $label = rawurlencode($issuer).':'.rawurlencode($account);

        $query = http_build_query([
            'secret' => $secret,
            'issuer' => $issuer,
            'algorithm' => 'SHA1',
            'digits' => self::DIGITS,
            'period' => self::STEP_SECONDS,
        ]);

        return 'otpauth://totp/'.$label.'?'.$query;
    }

    /**
     * Verify a six-digit code against the secret, allowing a small clock window.
     */
    public function verifyCode(string $secret, ?string $code, int $window = 1, ?int $timestamp = null): bool
    {
        if ($code === null || ! preg_match('/^\d{6}$/', $code)) {
            return false;
        }

        $counter = intdiv($timestamp ?? time(), self::STEP_SECONDS);

        for ($offset = -$window; $offset <= $window; $offset++) {
            if (hash_equals($this->codeAt($secret, $counter + $offset), $code)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Compute the six-digit TOTP value for a specific counter step.
     */
    public function codeAt(string $secret, int $counter): string
    {
        $key = $this->decodeSecret($secret);
        $hash = hash_hmac('sha1', pack('J', $counter), $key, true);

        $offset = ord($hash[19]) & 0x0F;
        $value = ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF);

        return str_pad((string) ($value % 1_000_000), self::DIGITS, '0', STR_PAD_LEFT);
    }

    /**
     * The code valid right now — used by tests and diagnostic tooling.
     */
    public function currentCode(string $secret, ?int $timestamp = null): string
    {
        return $this->codeAt($secret, intdiv($timestamp ?? time(), self::STEP_SECONDS));
    }

    /**
     * Generate plain-text recovery codes (shown to the user exactly once).
     *
     * @return list<string>
     */
    public function generateRecoveryCodes(int $count = 8): array
    {
        $codes = [];

        for ($i = 0; $i < $count; $i++) {
            $codes[] = $this->randomRecoverySegment().'-'.$this->randomRecoverySegment();
        }

        return $codes;
    }

    /**
     * Hash recovery codes for at-rest storage.
     *
     * @param  list<string>  $codes
     */
    public function hashRecoveryCodes(array $codes): string
    {
        $hashed = array_map(
            fn (string $code): string => Hash::make($this->normalizeRecoveryCode($code)),
            $codes,
        );

        return json_encode($hashed);
    }

    /**
     * Consume a recovery code. Returns the updated stored hash payload, or null
     * when the code does not match any remaining code.
     */
    public function consumeRecoveryCode(?string $storedHashes, string $code): ?string
    {
        if (! $storedHashes) {
            return null;
        }

        $hashes = json_decode($storedHashes, true);

        if (! is_array($hashes)) {
            return null;
        }

        $normalized = $this->normalizeRecoveryCode($code);

        foreach ($hashes as $index => $hash) {
            if (is_string($hash) && Hash::check($normalized, $hash)) {
                unset($hashes[$index]);

                return json_encode(array_values($hashes));
            }
        }

        return null;
    }

    /**
     * Seal a login challenge that exchanges a password login for an API token.
     *
     * @param  array<string, mixed>  $payload
     */
    public function sealChallenge(array $payload): string
    {
        return Crypt::encryptString(json_encode($payload));
    }

    /**
     * Open a sealed challenge payload, returning null when it is invalid or expired.
     *
     * @return array<string, mixed>|null
     */
    public function openChallenge(string $sealed): ?array
    {
        try {
            $payload = json_decode(Crypt::decryptString($sealed), true);
        } catch (\Throwable) {
            return null;
        }

        if (! is_array($payload) || ! isset($payload['user_id'], $payload['expires_at'])) {
            return null;
        }

        if (! is_int($payload['user_id']) || ! is_int($payload['expires_at'])) {
            return null;
        }

        if ($payload['expires_at'] < time()) {
            return null;
        }

        return $payload;
    }

    private function randomRecoverySegment(): string
    {
        $segment = '';

        for ($i = 0; $i < 5; $i++) {
            $segment .= self::RECOVERY_ALPHABET[random_int(0, strlen(self::RECOVERY_ALPHABET) - 1)];
        }

        return $segment;
    }

    private function normalizeRecoveryCode(string $code): string
    {
        return strtoupper(preg_replace('/[\s-]+/', '', $code) ?? '');
    }

    /**
     * Decode an RFC 4648 base32 secret into raw key bytes.
     *
     * @throws InvalidArgumentException when the secret contains invalid characters
     */
    private function decodeSecret(string $secret): string
    {
        $secret = strtoupper(rtrim($secret, '='));
        $buffer = 0;
        $bits = 0;
        $output = '';

        for ($i = 0, $length = strlen($secret); $i < $length; $i++) {
            $index = strpos(self::ALPHABET, $secret[$i]);

            if ($index === false) {
                throw new InvalidArgumentException('The two-factor secret is not valid base32.');
            }

            $buffer = ($buffer << 5) | $index;
            $bits += 5;

            if ($bits >= 8) {
                $bits -= 8;
                $output .= chr(($buffer >> $bits) & 0xFF);
            }
        }

        return $output;
    }
}
