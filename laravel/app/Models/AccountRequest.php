<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AccountRequest extends Model
{
    protected $table = 'account_requests';
    public $timestamps = false;
    protected $fillable = ['requested_by', 'username', 'name', 'role_id', 'reason', 'status', 'decision_note', 'created_at'];

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }
}
