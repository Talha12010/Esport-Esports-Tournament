<?php

namespace App\Enums;

enum DisputeStatus: string
{
    case Submitted = 'submitted';
    case UnderReview = 'under_review';
    case WaitingForEvidence = 'waiting_for_evidence';
    case Resolved = 'resolved';
    case Rejected = 'rejected';
    case Escalated = 'escalated';
}
