<?php

namespace App\Domain\Shared\Models\Concerns;

use App\Domain\Organization\Models\Branch;
use App\Domain\Organization\Services\BranchContext;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @mixin Model
 */
trait BelongsToBranch
{
    protected static function bootBelongsToBranch(): void
    {
        static::creating(function (Model $model): void {
            if (! empty($model->branch_id)) {
                return;
            }

            $branchId = app(BranchContext::class)->id();

            if ($branchId !== null) {
                $model->branch_id = $branchId;
            }
        });
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}
