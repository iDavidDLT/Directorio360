<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Account extends Model
{
    protected $primaryKey = 'username';
    public $incrementing = false;
    protected $keyType = 'string';
    public $timestamps = false;
    protected $fillable = ['username', 'name', 'role_id', 'actual_area', 'actual_title', 'enabled', 'area_member', 'member', 'extra'];
    protected $casts = ['enabled' => 'boolean', 'area_member' => 'boolean', 'member' => 'boolean', 'extra' => 'boolean'];

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }
}
