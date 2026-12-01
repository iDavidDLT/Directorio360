<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // Las comprobaciones conservan las tablas creadas por la versión anterior.
        if (!Schema::hasTable('departments')) {
            Schema::create('departments', function (Blueprint $table): void {
                $table->id();
                $table->string('name', 80)->unique();
                $table->string('group', 80);
                $table->integer('version');
            });
        }
        if (!Schema::hasTable('roles')) {
            Schema::create('roles', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('department_id')->constrained('departments');
                $table->string('name', 80);
            });
        }
        if (!Schema::hasTable('accounts')) {
            Schema::create('accounts', function (Blueprint $table): void {
                $table->string('username', 32)->primary();
                $table->string('name', 80);
                $table->foreignId('role_id')->constrained('roles');
                $table->string('actual_area', 80);
                $table->string('actual_title', 80);
                $table->boolean('enabled');
                $table->boolean('area_member')->default(true);
                $table->boolean('member');
                $table->boolean('extra');
            });
        }
        if (!Schema::hasTable('app_users')) {
            Schema::create('app_users', function (Blueprint $table): void {
                $table->string('username', 32)->primary();
                $table->string('password_hash', 255);
                $table->string('role', 12);
                $table->integer('session_version')->default(1);
            });
        }
        if (!Schema::hasTable('account_requests')) {
            Schema::create('account_requests', function (Blueprint $table): void {
                $table->id();
                $table->string('requested_by', 32);
                $table->string('username', 32);
                $table->string('name', 80);
                $table->foreignId('role_id')->constrained('roles');
                $table->string('reason', 500);
                $table->string('status', 16)->default('pendiente');
                $table->string('decision_note', 240)->default('');
                $table->dateTimeTz('created_at');
            });
        }
        if (!Schema::hasTable('used_recovery_tokens')) {
            Schema::create('used_recovery_tokens', fn (Blueprint $table) => $table->string('fingerprint', 64)->primary());
        }
    }

    public function down(): void
    {
        // La migración incorpora datos anteriores: nunca los borra al revertir.
    }
};
