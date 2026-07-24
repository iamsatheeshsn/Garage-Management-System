<?php

namespace App\Domain\Organization\Models;

use App\Domain\Shared\Models\Concerns\BelongsToBranch;
use App\Domain\Shared\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class NumberSeries extends Model
{
    use BelongsToBranch;
    use BelongsToTenant;

    protected $table = 'number_series';

    protected $fillable = [
        'tenant_id',
        'branch_id',
        'series_type',
        'prefix',
        'next_number',
        'padding',
    ];
}
