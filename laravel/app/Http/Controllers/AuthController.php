<?php

namespace App\Http\Controllers;

use App\Models\AppUser;
use App\Models\UsedRecoveryToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate(['username' => ['required', 'string'], 'password' => ['required', 'string']]);
        $user = AppUser::find(strtolower(trim($data['username'])));
        if (!$user || !password_verify($data['password'], $user->password_hash)) {
            return response()->json(['message' => 'Usuario o contraseña incorrectos. Si la clave viene de la versión anterior, restablécela.'], 401);
        }
        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('session_version', $user->session_version);

        return response()->json(['user' => $user->only(['username', 'role']), 'csrf_token' => csrf_token()]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['message' => 'Sesión cerrada.']);
    }

    public function setup(Request $request): JsonResponse
    {
        abort_if(AppUser::exists(), 404);
        $request->merge(['username' => strtolower(trim((string) $request->input('username', '')))]);
        $data = $request->validate([
            'username' => ['required', 'regex:/\A[a-z][a-z0-9._-]{2,31}\z/'],
            'password' => ['required', 'string', 'min:12', 'max:128', 'confirmed'],
            'setup_token' => ['nullable', 'string'],
        ]);
        $setupToken = (string) config('directory.setup_token');
        if (app()->isProduction() && ($setupToken === '' || !hash_equals($setupToken, $data['setup_token'] ?? ''))) {
            return response()->json(['message' => 'Token de instalación incorrecto.'], 422);
        }
        $user = AppUser::create(['username' => $data['username'], 'password_hash' => Hash::make($data['password']),
            'role' => 'admin', 'session_version' => 1]);
        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('session_version', 1);

        return response()->json(['user' => $user->only(['username', 'role']), 'csrf_token' => csrf_token()], 201);
    }

    public function recover(Request $request): JsonResponse
    {
        $token = (string) config('directory.recovery_token');
        abort_if($token === '', 404);
        $data = $request->validate([
            'recovery_token' => ['required', 'string'],
            'password' => ['required', 'string', 'min:12', 'max:128', 'confirmed'],
        ]);
        if (!hash_equals($token, $data['recovery_token'])) {
            return response()->json(['message' => 'El token no coincide con el valor actual de Render.'], 422);
        }
        $fingerprint = hash('sha256', $token);
        if (UsedRecoveryToken::find($fingerprint)) {
            return response()->json(['message' => 'Este token ya se utilizó. Crea uno nuevo en Render.'], 422);
        }
        $admins = AppUser::where('role', 'admin')->get();
        if ($admins->count() !== 1) {
            return response()->json(['message' => 'No se encontró un único administrador.'], 422);
        }
        DB::transaction(function () use ($admins, $data, $fingerprint): void {
            $admin = $admins->first();
            $admin->password_hash = Hash::make($data['password']);
            $admin->session_version++;
            $admin->save();
            UsedRecoveryToken::create(['fingerprint' => $fingerprint]);
        });

        return response()->json(['message' => 'Contraseña actualizada. Entra con la nueva.']);
    }

    public function credentials(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:12', 'max:128', 'confirmed'],
        ]);
        /** @var AppUser $user */
        $user = Auth::user();
        if (!password_verify($data['current_password'], $user->password_hash)) {
            return response()->json(['message' => 'La contraseña actual no es correcta.'], 422);
        }
        $user->password_hash = Hash::make($data['password']);
        $user->session_version++;
        $user->save();
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['message' => 'Contraseña cambiada. Entra de nuevo.']);
    }
}
