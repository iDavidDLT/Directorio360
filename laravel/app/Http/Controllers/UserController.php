<?php

namespace App\Http\Controllers;

use App\Models\AppUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(AppUser::where('role', 'lector')->orderBy('username')->get(['username', 'role']));
    }

    public function store(Request $request): JsonResponse
    {
        $request->merge(['username' => strtolower(trim((string) $request->input('username', '')))]);
        $data = $request->validate([
            'username' => ['required', 'regex:/\A[a-z][a-z0-9._-]{2,31}\z/', Rule::unique('app_users', 'username')],
            'password' => ['required', 'string', 'min:12', 'max:128'],
        ]);
        AppUser::create(['username' => $data['username'], 'password_hash' => Hash::make($data['password']),
            'role' => 'lector', 'session_version' => 1]);

        return response()->json(['message' => 'Lector creado.'], 201);
    }

    public function reset(Request $request, string $username): JsonResponse
    {
        $data = $request->validate(['password' => ['required', 'string', 'min:12', 'max:128']]);
        $reader = AppUser::where('role', 'lector')->findOrFail($username);
        $reader->password_hash = Hash::make($data['password']);
        $reader->session_version++;
        $reader->save();

        return response()->json(['message' => 'Contraseña del lector actualizada.']);
    }
}
