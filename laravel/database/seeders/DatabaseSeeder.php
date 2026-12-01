<?php

namespace Database\Seeders;

use App\Models\Account;
use App\Models\Department;
use App\Models\Role;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        if (Department::exists()) {
            return;
        }
        $rows = json_decode(file_get_contents(database_path('seed.json')), true, flags: JSON_THROW_ON_ERROR);
        foreach ($rows as $row) {
            $department = Department::firstOrCreate(['name' => $row['area']],
                ['group' => $row['group'], 'version' => $row['version']]);
            $role = Role::firstOrCreate(['department_id' => $department->id, 'name' => $row['title']]);
            Account::create([
                'username' => $row['id'], 'name' => $row['name'], 'role_id' => $role->id,
                'actual_area' => $row['actualArea'], 'actual_title' => $row['title'],
                'enabled' => $row['enabled'], 'area_member' => true,
                'member' => $row['member'], 'extra' => $row['extra'],
            ]);
        }
    }
}
