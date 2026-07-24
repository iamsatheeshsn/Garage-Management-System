<?php

namespace App\Domain\Platform\Models;

use App\Domain\Identity\Models\PlatformUser;
use App\Domain\Shared\Models\Concerns\HasUuid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlatformBackupRun extends Model
{
    use HasUuid;

    public const STATUSES = ['pending', 'running', 'completed', 'failed'];

    public const TRIGGERS = ['manual', 'scheduled'];

    protected $fillable = [
        'uuid',
        'status',
        'trigger',
        'size_bytes',
        'path',
        'message',
        'included_database',
        'included_uploads',
        'created_by',
        'started_at',
        'finished_at',
    ];

    protected function casts(): array
    {
        return [
            'size_bytes' => 'integer',
            'included_database' => 'boolean',
            'included_uploads' => 'boolean',
            'started_at' => 'datetime',
            'finished_at' => 'datetime',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(PlatformUser::class, 'created_by');
    }
}
