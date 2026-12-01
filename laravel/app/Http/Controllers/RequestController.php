<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\AccountRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class RequestController extends Controller
{
    public function mine(Request $request): JsonResponse
    {
        return response()->json(AccountRequest::with('role.department')
            ->where('requested_by', $request->user()->username)->latest('id')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $request->merge(['username' => strtolower(trim((string) $request->input('username', '')))]);
        $data = $request->validate([
            'username' => ['required', 'regex:/\A[a-z][a-z0-9._-]{2,31}\z/', Rule::unique('accounts', 'username')],
            'name' => ['required', 'string', 'max:80'],
            'department_id' => ['required', 'integer', 'exists:departments,id'],
            'role_id' => ['required', 'integer', Rule::exists('roles', 'id')->where('department_id', $request->input('department_id'))],
            'reason' => ['required', 'string', 'min:10', 'max:500'],
        ]);
        if (AccountRequest::where('username', $data['username'])->where('status', 'pendiente')->exists()) {
            return response()->json(['message' => 'Ya hay una solicitud pendiente para esa cuenta.'], 422);
        }
        $item = AccountRequest::create([
            'requested_by' => $request->user()->username,
            'username' => $data['username'], 'name' => $data['name'], 'role_id' => $data['role_id'],
            'reason' => $data['reason'], 'status' => 'pendiente', 'decision_note' => '', 'created_at' => now(),
        ]);

        return response()->json(['message' => 'Solicitud enviada.', 'id' => $item->id], 201);
    }

    public function all(): JsonResponse
    {
        return response()->json(AccountRequest::with('role.department')->latest('id')->get());
    }

    public function approve(int $id): JsonResponse
    {
        DB::transaction(function () use ($id): void {
            $item = AccountRequest::lockForUpdate()->findOrFail($id);
            abort_unless($item->status === 'pendiente', 409);
            abort_if(Account::find($item->username), 409, 'La cuenta ya existe.');
            Account::create([
                'username' => $item->username, 'name' => $item->name, 'role_id' => $item->role_id,
                'actual_area' => 'Pendiente de verificación', 'actual_title' => 'Pendiente de verificación',
                'enabled' => false, 'area_member' => false, 'member' => false, 'extra' => false,
            ]);
            $item->status = 'aprobada';
            $item->decision_note = 'Registro creado; faltan verificar datos y permisos observados.';
            $item->save();
        });

        return response()->json(['message' => 'Solicitud aprobada.']);
    }

    public function reject(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['decision_note' => ['required', 'string', 'min:10', 'max:240']]);
        $item = AccountRequest::findOrFail($id);
        abort_unless($item->status === 'pendiente', 409);
        $item->update(['status' => 'rechazada', 'decision_note' => $data['decision_note']]);

        return response()->json(['message' => 'Solicitud rechazada.']);
    }
}
