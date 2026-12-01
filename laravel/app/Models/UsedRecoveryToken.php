<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UsedRecoveryToken extends Model
{
    protected $table = 'used_recovery_tokens';
    protected $primaryKey = 'fingerprint';
    public $incrementing = false;
    protected $keyType = 'string';
    public $timestamps = false;
    protected $fillable = ['fingerprint'];
}
