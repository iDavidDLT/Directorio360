<?php

namespace App\Services;

use App\Models\Account;

class EvaluationService
{
    public function evaluate(Account $account): array
    {
        $department = $account->role->department;
        $checks = [
            ['department', 'Departamento', $department->name, $account->actual_area, 'media', 'El departamento observado no corresponde al perfil.'],
            ['title', 'Cargo', $account->role->name, $account->actual_title, 'media', 'El cargo observado no corresponde al perfil.'],
            ['enabled', 'Cuenta habilitada', 'Sí', $account->enabled ? 'Sí' : 'No', 'alta', 'Una cuenta del directorio está deshabilitada.'],
            ['area-group', $department->group, 'Miembro', $account->area_member ? 'Miembro' : 'No miembro', 'alta', 'Falta el grupo que concede acceso al departamento.'],
            ['access-group', 'GRP_AccesoPortal', 'Miembro', $account->member ? 'Miembro' : 'No miembro', 'media', 'Falta el acceso al portal requerido por el perfil.'],
            ['extra-group', 'GRP_Reportes', 'No miembro', $account->extra ? 'Miembro' : 'No miembro', 'alta', 'Existe un permiso de reportes no autorizado por el perfil.'],
        ];
        $priority = ['sin riesgo' => 0, 'media' => 1, 'alta' => 2, 'crítica' => 3];
        $risk = 'sin riesgo';
        $rows = [];
        foreach ($checks as [$id, $name, $expected, $observed, $severity, $reason]) {
            $matches = $expected === $observed;
            $rows[] = compact('id', 'name', 'expected', 'observed', 'matches') + [
                'severity' => $matches ? null : $severity,
                'reason' => $matches ? null : $reason,
            ];
            if (!$matches && $priority[$severity] > $priority[$risk]) {
                $risk = $severity;
            }
        }
        $alerts = [];
        if (!$account->enabled && ($account->member || $account->area_member || $account->extra)) {
            $risk = 'crítica';
            $alerts[] = ['severity' => 'crítica', 'reason' => 'Cuenta deshabilitada con membresías activas: revisar y retirar accesos residuales.'];
        }
        return ['rows' => $rows, 'alerts' => $alerts, 'risk' => $risk,
            'differences' => count(array_filter($rows, fn (array $row) => !$row['matches']))];
    }

    public function comparison(Account $account): array
    {
        $name = trim($account->name);
        $initials = implode('', array_map(fn (string $part) => mb_substr($part, 0, 1), array_slice(preg_split('/\s+/u', $name), 0, 2)));
        return ['id' => $account->username, 'name' => $name, 'initials' => mb_strtoupper($initials),
            'area' => $account->role->department->name, 'version' => $account->role->department->version,
            'role_id' => $account->role_id, 'department_id' => $account->role->department_id,
            'actual_area' => $account->actual_area, 'actual_title' => $account->actual_title,
            'enabled' => $account->enabled, 'area_member' => $account->area_member,
            'member' => $account->member, 'extra' => $account->extra,
            'evaluation' => $this->evaluate($account)];
    }
}
