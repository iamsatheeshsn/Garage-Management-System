<?php

namespace App\Domain\Integrations\Models;

use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Crypt;

class EmailProvider extends Model
{
    use HasUuid;
    use SoftDeletes;

    protected $table = 'platform_email_providers';

    public const DRIVERS = ['smtp', 'sendgrid', 'mailgun', 'ses', 'postmark', 'resend', 'log'];

    protected $fillable = [
        'uuid',
        'code',
        'name',
        'description',
        'driver',
        'host',
        'port',
        'encryption',
        'username',
        'password',
        'api_key',
        'api_domain',
        'from_email',
        'from_name',
        'reply_to',
        'is_default',
        'is_active',
        'last_test_status',
        'last_test_message',
        'last_tested_at',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'port' => 'integer',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
            'last_tested_at' => 'datetime',
        ];
    }

    protected function password(): Attribute
    {
        return Attribute::make(
            get: fn (?string $value) => $value ? Crypt::decryptString($value) : null,
            set: fn (?string $value) => $value !== null && $value !== ''
                ? Crypt::encryptString($value)
                : null,
        );
    }

    protected function apiKey(): Attribute
    {
        return Attribute::make(
            get: fn (?string $value) => $value ? Crypt::decryptString($value) : null,
            set: fn (?string $value) => $value !== null && $value !== ''
                ? Crypt::encryptString($value)
                : null,
        );
    }

    public function effectiveStatus(): string
    {
        return $this->is_active ? 'active' : 'inactive';
    }

    public function hasPassword(): bool
    {
        return ! empty($this->getRawOriginal('password'));
    }

    public function hasApiKey(): bool
    {
        return ! empty($this->getRawOriginal('api_key'));
    }
}
