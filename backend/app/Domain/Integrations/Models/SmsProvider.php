<?php

namespace App\Domain\Integrations\Models;

use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Crypt;

class SmsProvider extends Model
{
    use HasUuid;
    use SoftDeletes;

    protected $table = 'platform_sms_providers';

    public const DRIVERS = ['twilio', 'vonage', 'messagebird', 'plivo', 'msg91', 'textlocal', 'log'];

    protected $fillable = [
        'uuid',
        'code',
        'name',
        'description',
        'driver',
        'account_sid',
        'api_key',
        'api_secret',
        'sender_id',
        'api_base_url',
        'country_code',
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
            'is_default' => 'boolean',
            'is_active' => 'boolean',
            'last_tested_at' => 'datetime',
        ];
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

    protected function apiSecret(): Attribute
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

    public function hasApiKey(): bool
    {
        return ! empty($this->getRawOriginal('api_key'));
    }

    public function hasApiSecret(): bool
    {
        return ! empty($this->getRawOriginal('api_secret'));
    }
}
