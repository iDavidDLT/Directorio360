import { useState, type FormEvent } from 'react';
import type { Account, Department, Role } from './types';

export function AccountForm({ account, departments, roles, onSave, onCancel }: {
  account: Account | null; departments: Department[]; roles: Role[];
  onSave: (values: object, username?: string) => Promise<void>; onCancel: () => void;
}) {
  const [username, setUsername] = useState(account?.id ?? '');
  const [name, setName] = useState(account?.name ?? '');
  const [departmentId, setDepartmentId] = useState(String(account?.department_id ?? ''));
  const [roleId, setRoleId] = useState(String(account?.role_id ?? ''));
  const [actualArea, setActualArea] = useState(account?.actual_area ?? '');
  const [actualTitle, setActualTitle] = useState(account?.actual_title ?? '');
  const [enabled, setEnabled] = useState(account?.enabled ?? false);
  const [areaMember, setAreaMember] = useState(account?.area_member ?? false);
  const [member, setMember] = useState(account?.member ?? false);
  const [extra, setExtra] = useState(account?.extra ?? false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    await onSave({ username, name, department_id: Number(departmentId), role_id: Number(roleId),
      actual_area: actualArea, actual_title: actualTitle, enabled, area_member: areaMember, member, extra }, account?.id);
  }
  return <form className="card p-4 mt-4" onSubmit={submit}>
    <h2>{account ? `Editar ${account.id}` : 'Nueva cuenta'}</h2>
    <p>El departamento y cargo definen el perfil esperado. Registra aparte lo que se observa en el directorio.</p>
    <div className="row g-3">
      <div className="col-md-6"><label className="form-label">Usuario<input className="form-control" value={username} onChange={e => setUsername(e.target.value)} readOnly={!!account} required minLength={3} maxLength={32} /></label></div>
      <div className="col-md-6"><label className="form-label">Nombre completo<input className="form-control" value={name} onChange={e => setName(e.target.value)} required maxLength={80} /></label></div>
      <div className="col-md-6"><label className="form-label">Departamento<select className="form-select" value={departmentId} onChange={e => { setDepartmentId(e.target.value); setRoleId(''); }} required><option value="">Selecciona</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
      <div className="col-md-6"><label className="form-label">Cargo<select className="form-select" value={roleId} onChange={e => setRoleId(e.target.value)} required><option value="">Selecciona</option>{roles.filter(item => String(item.department_id) === departmentId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
      <div className="col-md-6"><label className="form-label">Departamento observado<input className="form-control" value={actualArea} onChange={e => setActualArea(e.target.value)} required maxLength={80} /></label></div>
      <div className="col-md-6"><label className="form-label">Cargo observado<input className="form-control" value={actualTitle} onChange={e => setActualTitle(e.target.value)} required maxLength={80} /></label></div>
    </div>
    <div className="row g-2 my-3">{[
      ['Cuenta habilitada', enabled, setEnabled], ['Grupo del departamento', areaMember, setAreaMember],
      ['Acceso al portal', member, setMember], ['Permiso extra de reportes', extra, setExtra]
    ].map(([label, value, setter]) => <div className="col-md-6" key={label as string}><label className="form-check"><input className="form-check-input" type="checkbox" checked={value as boolean} onChange={e => (setter as (value: boolean) => void)(e.target.checked)} />{label as string}</label></div>)}</div>
    <div className="d-flex gap-2"><button className="btn btn-primary">Guardar cuenta</button><button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancelar</button></div>
  </form>;
}
