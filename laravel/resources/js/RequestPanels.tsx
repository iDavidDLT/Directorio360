import { useState, type FormEvent } from 'react';
import type { AccountRequest, Department, Role } from './types';

export function NewRequest({ departments, roles, onSubmit }: {
  departments: Department[]; roles: Role[]; onSubmit: (values: object) => Promise<void>;
}) {
  const [departmentId, setDepartmentId] = useState('');
  const [roleId, setRoleId] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await onSubmit({ username: form.get('username'), name: form.get('name'), department_id: Number(departmentId),
      role_id: Number(roleId), reason: form.get('reason') });
  }
  return <form className="card p-4" onSubmit={submit}>
    <h2>Solicitar una cuenta</h2><p>El administrador revisará el perfil y el motivo antes de registrarla.</p>
    <div className="row g-3">
      <div className="col-md-6"><label className="form-label">Usuario solicitado<input className="form-control" name="username" required minLength={3} maxLength={32} /></label></div>
      <div className="col-md-6"><label className="form-label">Nombre completo<input className="form-control" name="name" required maxLength={80} /></label></div>
      <div className="col-md-6"><label className="form-label">Departamento<select className="form-select" value={departmentId} onChange={e => { setDepartmentId(e.target.value); setRoleId(''); }} required><option value="">Selecciona</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
      <div className="col-md-6"><label className="form-label">Cargo<select className="form-select" value={roleId} onChange={e => setRoleId(e.target.value)} required><option value="">Selecciona</option>{roles.filter(item => String(item.department_id) === departmentId).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
      <div className="col-12"><label className="form-label">Motivo<textarea className="form-control" name="reason" rows={3} required minLength={10} maxLength={500} /></label></div>
    </div><button className="btn btn-primary mt-3">Enviar solicitud</button>
  </form>;
}

export function RequestList({ items, admin, onApprove, onReject }: {
  items: AccountRequest[]; admin: boolean;
  onApprove?: (id: number) => Promise<void>; onReject?: (id: number, note: string) => Promise<void>;
}) {
  const [notes, setNotes] = useState<Record<number, string>>({});
  return <section className="card p-4"><h2>{admin ? 'Solicitudes recibidas' : 'Mis solicitudes'}</h2>
    <p>{admin ? 'Aprobar crea un registro deshabilitado para verificar datos y permisos.' : 'Aquí puedes consultar la decisión del administrador.'}</p>
    <div className="table-responsive"><table className="table align-middle"><thead><tr><th>Cuenta</th><th>Perfil</th>{admin && <th>Solicitante y motivo</th>}<th>Estado</th>{admin && <th>Decisión</th>}</tr></thead>
      <tbody>{items.map(item => <tr key={item.id}>
        <td><strong>{item.name}</strong><small>{item.username}</small></td>
        <td>{item.role.department?.name} · {item.role.name}</td>
        {admin && <td><strong>{item.requested_by}</strong><small>{item.reason}</small></td>}
        <td><span className={`status status-${item.status}`}>{item.status}</span>{item.decision_note && <small>{item.decision_note}</small>}</td>
        {admin && <td>{item.status === 'pendiente' && <div className="decision">
          <button className="btn btn-sm btn-primary" onClick={() => onApprove?.(item.id)}>Aprobar</button>
          <input className="form-control form-control-sm" aria-label={`Motivo de rechazo de ${item.username}`} placeholder="Motivo del rechazo" value={notes[item.id] ?? ''} onChange={e => setNotes({ ...notes, [item.id]: e.target.value })} minLength={10} maxLength={240} />
          <button className="btn btn-sm btn-outline-danger" onClick={() => onReject?.(item.id, notes[item.id] ?? '')}>Rechazar</button>
        </div>}</td>}
      </tr>)}{!items.length && <tr><td colSpan={admin ? 5 : 3}>Todavía no hay solicitudes.</td></tr>}</tbody>
    </table></div>
  </section>;
}
