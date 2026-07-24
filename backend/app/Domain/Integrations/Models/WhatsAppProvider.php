<?php

namespace App\Domain\Integrations\Models;

use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Crypt;

class WhatsAppProvider extends Model
{
    use HasUuid;
    use SoftDeletes;

    protected $table = 'platform_whatsapp_providers';

    public const DRIVERS = ['meta', 'twilio', 'messagebird', 'gupshup', 'dialog360', 'log'];

    protected $fillable = [
        'uuid',
        'code',
        'name',
        'description',
        'driver',
        'phone_number_id',
        'business_account_id',
        'api_token',
        'api_secret',
        'display_phone',
        'api_base_url',
        'webhook_verify_token',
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

    protected function apiToken(): Attribute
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

    public function hasApiToken(): bool
    {
        return ! empty($this->getRawOriginal('api_token'));
    }

    public function hasApiSecret(): bool
    {
        return ! empty($this->getRawOriginal('api_secret'));
    }
}
