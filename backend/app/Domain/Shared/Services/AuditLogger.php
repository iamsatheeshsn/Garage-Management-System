<?php

namespace App\Domain\Shared\Services;

use App\Domain\Shared\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class AuditLogger
{
    public function log(
        string $action,
        ?int $tenantId = null,
        ?string $actorType = null,
        ?int $actorId = null,
        ?Model $entity = null,
        ?array $before = null,
        ?array $after = null,
        ?Request $request = null
    ): void {
        AuditLog::query()->create([
            'tenant_id' => $tenantId,
            'actor_type' => $actorType ?? 'system',
            'actor_id' => $actorId,
            'action' => $action,
            'entity_type' => $entity ? $entity->getMorphClass() : null,
            'entity_id' => $entity?->getKey(),
            'before_json' => $before,
            'after_json' => $after,
            'ip_address' => $request?->ip(),
            'user_agent' => $request ? substr((string) $request->userAgent(), 0, 255) : null,
            'created_at' => now(),
        ]);
    }
}
