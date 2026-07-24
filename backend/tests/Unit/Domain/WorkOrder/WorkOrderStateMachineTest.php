<?php

namespace Tests\Unit\Domain\WorkOrder;

use App\Domain\WorkOrder\Services\WorkOrderStateMachine;
use PHPUnit\Framework\TestCase;

class WorkOrderStateMachineTest extends TestCase
{
    public function test_core_pipeline_transitions_are_defined(): void
    {
        $map = (new WorkOrderStateMachine)->transitions();

        $this->assertContains('inspection', $map['checked_in']);
        $this->assertContains('awaiting_approval', $map['estimate_pending']);
        $this->assertContains('ready', $map['qc']);
        $this->assertContains('delivered', $map['paid']);
        $this->assertContains('closed', $map['delivered']);
        $this->assertArrayNotHasKey('closed', $map);
    }
}
