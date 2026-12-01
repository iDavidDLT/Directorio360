<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Department extends Model
{
    public $timestamps = false;
    protected $fillable = ['name', 'group', 'version'];

    public function roles(): HasMany
    {
        return $this->hasMany(Role::class);
    }
}
