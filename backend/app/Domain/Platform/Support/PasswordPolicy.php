<?php

namespace App\Domain\Platform\Support;

use App\Domain\Platform\Services\PlatformSettingsService;
use Illuminate\Validation\ValidationException;

class PasswordPolicy
{
    /**
     * @return list<string>
     */
    public function validate(string $password): array
    {
        $settings = app(PlatformSettingsService::class)->resolvedForGroups([PlatformSettingsService::SECURITY_GROUP]);
        $min = max(6, (int) ($settings['security.password_min_length'] ?? 8));
        $errors = [];

        if (strlen($password) < $min) {
            $errors[] = "Password must be at least {$min} characters.";
        }
        if (($settings['security.require_uppercase'] ?? true) && ! preg_match('/[A-Z]/', $password)) {
            $errors[] = 'Password must include at least one uppercase letter.';
        }
        if (($settings['security.require_number'] ?? true) && ! preg_match('/[0-9]/', $password)) {
            $errors[] = 'Password must include at least one number.';
        }
        if (($settings['security.require_special'] ?? false) && ! preg_match('/[^A-Za-z0-9]/', $password)) {
            $errors[] = 'Password must include at least one special character.';
        }

        return $errors;
    }

    public function assertValid(string $password, string $field = 'password'): void
    {
        $errors = $this->validate($password);
        if ($errors !== []) {
            throw ValidationException::withMessages([
                $field => $errors,
            ]);
        }
    }

    /**
     * @return array{min_length: int, require_uppercase: bool, require_number: bool, require_special: bool}
     */
    public function rules(): array
    {
        $settings = app(PlatformSettingsService::class)->resolvedForGroups([PlatformSettingsService::SECURITY_GROUP]);

        return [
            'min_length' => max(6, (int) ($settings['security.password_min_length'] ?? 8)),
            'require_uppercase' => (bool) ($settings['security.require_uppercase'] ?? true),
            'require_number' => (bool) ($settings['security.require_number'] ?? true),
            'require_special' => (bool) ($settings['security.require_special'] ?? false),
        ];
    }
}
