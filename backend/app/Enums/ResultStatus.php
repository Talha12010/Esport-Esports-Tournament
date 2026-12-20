<?php

namespace App\Enums;

enum ResultStatus: string
{
    case Submitted = 'submitted';
    case Accepted = 'accepted';
    case Disputed = 'disputed';
    case Verified = 'verified';
    case Rejected = 'rejected';
    case Reopened = 'reopened';
}
