<?php

namespace App\Http\Controllers;

use App\Models\Account;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class AccountController extends Controller
{
    private function fields(Request $request, ?string $existing = null): array
    {
        $request->merge(['username' => strtolower(trim((string) $request->input('username', '')))]);
        $rules = [
            'name' => ['required', 'string', 'max:80'],
            'department_id' => ['required', 'integer', 'exists:departments,id'],
            'role_id' => ['required', 'integer', Rule::exists('roles', 'id')->where('department_id', $request->input('department_id'))],
            'actual_area' => ['required', 'string', 'max:80'],
            'actual_title' => ['required', 'string', 'max:80'],
            'enabled' => ['required', 'boolean'],
            'area_member' => ['required', 'boolean'],
            'member' => ['required', 'boolean'],
            'extra' => ['required', 'boolean'],
        ];
        if ($existing === null) {
            $rules['username'] = ['required', 'regex:/\A[a-z][a-z0-9._-]{2,31}\z/', Rule::unique('accounts', 'username')];
        }

        return Validator::make($request->all(), $rules)->validate();
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->fields($request);
        unset($data['department_id']);
        $account = Account::create($data);

        return response()->json(['message' => 'Cuenta creada.', 'username' => $account->username], 201);
    }

    public function update(Request $request, string $username): JsonResponse
    {
        $account = Account::findOrFail($username);
        $data = $this->fields($request, $username);
        unset($data['department_id']);
        $account->update($data);

        return response()->json(['message' => 'Cuenta actualizada.']);
    }

    public function destroy(string $username): JsonResponse
    {
        Account::findOrFail($username)->delete();

        return response()->json(['message' => 'Cuenta eliminada.']);
    }
}
