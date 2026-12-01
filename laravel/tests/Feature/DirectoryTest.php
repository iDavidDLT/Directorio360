<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\AppUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class DirectoryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_public_core_compares_six_rules_and_exposes_json(): void
    {
        $this->get('/api/data')->assertOk()->assertJsonCount(6, 'accounts');
        $result = $this->get('/api/cuentas/mlopez/evaluacion')->assertOk()->json();
        $this->assertCount(6, $result['rows']);
        $this->assertSame('crítica', $result['risk']);
        $this->assertNotEmpty($result['alerts']);
    }

    public function test_reader_cannot_write_and_admin_validation_rejects_wrong_role(): void
    {
        $reader = AppUser::create(['username' => 'lector', 'password_hash' => Hash::make('clave-lector-1234'), 'role' => 'lector', 'session_version' => 1]);
        $admin = AppUser::create(['username' => 'admin', 'password_hash' => Hash::make('clave-admin-1234'), 'role' => 'admin', 'session_version' => 1]);
        $payload = ['username' => 'nueva', 'name' => 'Persona Nueva', 'department_id' => 1, 'role_id' => 1,
            'actual_area' => 'Ventas', 'actual_title' => 'Asesora comercial',
            'enabled' => true, 'area_member' => true, 'member' => true, 'extra' => false];
        $this->actingAs($reader)->withSession(['session_version' => 1])->postJson('/api/admin/accounts', $payload)->assertForbidden();
        $this->actingAs($admin)->withSession(['session_version' => 1])
            ->postJson('/api/admin/accounts', [...$payload, 'department_id' => 999])->assertUnprocessable();
        $this->assertNull(Account::find('nueva'));
        $this->postJson('/api/admin/accounts', $payload)->assertCreated();
        $this->assertNotNull(Account::find('nueva'));
        $this->postJson('/api/admin/accounts', $payload)->assertUnprocessable();
    }

    public function test_reader_request_needs_admin_approval_and_creates_disabled_record(): void
    {
        $reader = AppUser::create(['username' => 'lector', 'password_hash' => Hash::make('clave-lector-1234'), 'role' => 'lector', 'session_version' => 1]);
        $admin = AppUser::create(['username' => 'admin', 'password_hash' => Hash::make('clave-admin-1234'), 'role' => 'admin', 'session_version' => 1]);
        $payload = ['username' => 'solicitada', 'name' => 'Persona Solicitada', 'department_id' => 1,
            'role_id' => 1, 'reason' => 'Necesita acceso para trabajar.'];
        $this->actingAs($reader)->withSession(['session_version' => 1])->postJson('/api/requests', $payload)->assertCreated();
        $this->assertNull(Account::find('solicitada'));
        $this->actingAs($admin)->withSession(['session_version' => 1])->postJson('/api/admin/requests/1/approve')->assertOk();
        $account = Account::find('solicitada');
        $this->assertNotNull($account);
        $this->assertFalse($account->enabled);
        $this->assertFalse($account->member);
    }

    public function test_setup_login_and_one_time_recovery(): void
    {
        $this->postJson('/api/setup', ['username' => 'Admin', 'password' => 'clave-inicial-1234',
            'password_confirmation' => 'clave-inicial-1234'])->assertCreated();
        $this->assertNotNull(AppUser::find('admin'));
        $this->postJson('/api/setup', ['username' => 'otro', 'password' => 'otra-clave-1234',
            'password_confirmation' => 'otra-clave-1234'])->assertNotFound();
        $this->postJson('/api/logout')->assertOk();
        $this->postJson('/api/login', ['username' => 'admin', 'password' => 'incorrecta'])->assertUnauthorized();
        $this->postJson('/api/login', ['username' => 'admin', 'password' => 'clave-inicial-1234'])
            ->assertOk()->assertJsonStructure(['user', 'csrf_token']);

        config()->set('directory.recovery_token', 'token-de-prueba-largo');
        try {
            $payload = ['recovery_token' => 'token-de-prueba-largo', 'password' => 'clave-recuperada-1234',
                'password_confirmation' => 'clave-recuperada-1234'];
            $this->postJson('/api/recover', $payload)->assertOk();
            $this->postJson('/api/recover', $payload)->assertUnprocessable();
        } finally {
            config()->set('directory.recovery_token', '');
        }
    }
}
