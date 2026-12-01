<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\AppUser;
use App\Models\Department;
use App\Models\Role;
use App\Services\EvaluationService;
use Illuminate\Http\JsonResponse;
use Illuminate\View\View;

class DirectoryController extends Controller
{
    public function index(): View
    {
        return view('directory');
    }

    public function data(EvaluationService $evaluation): JsonResponse
    {
        $accounts = Account::with('role.department')->orderBy('username')->get()
            ->map(fn (Account $account) => $evaluation->comparison($account));

        return response()->json([
            'accounts' => $accounts,
            'departments' => Department::orderBy('name')->get(['id', 'name']),
            'roles' => Role::orderBy('name')->get(['id', 'department_id', 'name']),
            'user' => auth()->user()?->only(['username', 'role']),
            'setup_required' => !AppUser::exists(),
        ]);
    }

    public function evaluation(string $username, EvaluationService $evaluation): JsonResponse
    {
        $account = Account::with('role.department')->findOrFail(strtolower($username));

        return response()->json($evaluation->evaluate($account));
    }
}
