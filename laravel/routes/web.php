<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DirectoryController;
use App\Http\Controllers\RequestController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::get('/', [DirectoryController::class, 'index']);
Route::get('/api/data', [DirectoryController::class, 'data']);
Route::get('/api/cuentas/{username}/evaluacion', [DirectoryController::class, 'evaluation']);
Route::post('/api/login', [AuthController::class, 'login']);
Route::post('/api/setup', [AuthController::class, 'setup']);
Route::post('/api/recover', [AuthController::class, 'recover']);

Route::middleware('auth')->group(function (): void {
    Route::post('/api/logout', [AuthController::class, 'logout']);
    Route::post('/api/credentials', [AuthController::class, 'credentials']);

    Route::middleware('role:lector')->group(function (): void {
        Route::get('/api/requests/mine', [RequestController::class, 'mine']);
        Route::post('/api/requests', [RequestController::class, 'store']);
    });

    Route::middleware('role:admin')->group(function (): void {
        Route::post('/api/admin/accounts', [AccountController::class, 'store']);
        Route::put('/api/admin/accounts/{username}', [AccountController::class, 'update']);
        Route::delete('/api/admin/accounts/{username}', [AccountController::class, 'destroy']);
        Route::get('/api/admin/requests', [RequestController::class, 'all']);
        Route::post('/api/admin/requests/{id}/approve', [RequestController::class, 'approve']);
        Route::post('/api/admin/requests/{id}/reject', [RequestController::class, 'reject']);
        Route::get('/api/admin/users', [UserController::class, 'index']);
        Route::post('/api/admin/users', [UserController::class, 'store']);
        Route::post('/api/admin/users/{username}/reset', [UserController::class, 'reset']);
    });
});
