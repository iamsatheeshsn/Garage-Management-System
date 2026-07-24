<?php

namespace App\Domain\Catalog\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ServicePackageItem extends Model
{
    protected $fillable = [
        'tenant_id', 'service_package_id', 'service_id', 'qty',
    ];

    public function service(): BelongsTo
    {
        return $this->belongsTo(ServiceItem::class, 'service_id');
    }
}
