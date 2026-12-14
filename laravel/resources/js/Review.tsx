import { useEffect, useRef, useState } from 'react';
import type { Account, Check } from './types';

const order = ['crítica','alta','media','sin riesgo'];
function advice(a: Account, row: Check) {
  if (row.matches) return 'Cumple';
  if (row.id === 'enabled') return 'Confirmar vigencia con el responsable antes de habilitar.';
  if (row.id === 'extra-group') return 'Revisar excepciones y retirar el permiso si no está autorizado.';
  if (row.id.endsWith('group')) return a.enabled
    ? 'Verificar autorización para incorporar a ' + row.name + '.'
    : 'Mantener el acceso suspendido hasta validar la cuenta.';
  return 'Validar con RR. HH. y corregir a «' + row.expected + '».';
}

function Policy({a}: {a: Account}) {
  return <>
    <h3 className="h6 mt-3">Plantilla · {a.area} · {a.evaluation.rows.find(r=>r.id==='title')?.expected} · v{a.version}</h3>
    {a.evaluation.alerts.map(x=><div className="alert alert-danger" key={x.reason}>{x.reason}</div>)}
    <div className="table-responsive"><table className="table comparison-table align-middle">
      <thead><tr><th>Criterio</th><th>Actual</th><th>Esperado</th><th>Sugerencia</th></tr></thead>
      <tbody>{a.evaluation.rows.map(r=><tr key={r.id} className={r.matches?'':'difference'}>
        <th>{r.name}</th><td>{r.observed}</td><td>{r.expected}</td>
        <td>{!r.matches && <small>{r.reason}</small>}{advice(a,r)}</td>
      </tr>)}</tbody>
    </table></div>
  </>;
}

export function Review({accounts, canEdit, onEdit, sync}: {
  accounts: Account[]; canEdit: boolean; onEdit:(a:Account)=>void; sync:string
}) {
  const [id,setId] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const active = accounts.find(a=>a.id===id);
  useEffect(()=>{
    const el=dialog.current;
    if(active && !el?.open) el?.showModal();
    if(!active) el?.close();
  },[active]);
  const issues = accounts.filter(a=>a.evaluation.differences || a.evaluation.alerts.length)
    .sort((a,b)=>order.indexOf(a.evaluation.risk)-order.indexOf(b.evaluation.risk)
      || b.evaluation.differences-a.evaluation.differences);
  return <section className="card p-4 mb-4">
    <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
      <div><span className="eyebrow dark">PRIORIDAD DE REVISIÓN</span><h2>Cuentas con incidencias</h2></div>
      <span className="small text-secondary">{sync}</span>
    </div>
    {issues.length ? <div className="table-responsive"><table className="table align-middle">
      <thead><tr><th>Cuenta</th><th>Plantilla</th><th>Riesgo</th><th>Diferencias</th><th>Acción</th></tr></thead>
      <tbody>{issues.map(a=><tr key={a.id}>
        <td><strong>{a.name}</strong><small>{a.id}</small></td><td>{a.area} · v{a.version}</td>
        <td><span className={'risk risk-'+a.evaluation.risk.replace('í','i')}>{a.evaluation.risk}</span></td>
        <td>{a.evaluation.rows.filter(r=>!r.matches).map(r=>r.name).join(' · ')}</td>
        <td><button className="btn btn-sm btn-primary" onClick={()=>setId(a.id)}>Revisar</button></td>
      </tr>)}</tbody>
    </table></div> : <p className="mt-3 mb-0">{accounts.length?'Todas las cuentas cumplen su plantilla.':'Sin datos para evaluar.'}</p>}
    <dialog ref={dialog} aria-labelledby="review-title" onClose={()=>setId('')}>
      {active && <>
        <div className="d-flex justify-content-between"><h2 id="review-title">{active.name} · {active.id}</h2>
        <button className="btn-close" aria-label="Cerrar" onClick={()=>dialog.current?.close()}/></div>
        <Policy a={active}/>
        {canEdit ? <button className="btn btn-primary" onClick={()=>{dialog.current?.close();onEdit(active)}}>Editar cuenta</button>
          : <p>Entra como administrador para editar.</p>}
      </>}
    </dialog>
  </section>;
}

export function Pair({accounts}:{accounts:Account[]}) {
  const [left,L]=useState('');
  const [right,R]=useState('');
  if(accounts.length<2) return null;
  const a=accounts.find(x=>x.id===left) ?? accounts[0];
  const others=accounts.filter(x=>x.id!==a.id);
  const b=others.find(x=>x.id===right) ?? others[0];
  function select(label:string,list:Account[],item:Account,set:(id:string)=>void) {
    return <label className="col-md-6">{label}<select className="form-select" value={item.id} onChange={e=>set(e.target.value)}>
      {list.map(x=><option key={x.id} value={x.id}>{x.name} · {x.id}</option>)}</select></label>
  }
  return <section className="card p-4 mb-4"><h2>Comparar dos cuentas</h2>
    <p>Cada cuenta se evalúa con su propia plantilla. Una diferencia entre cargos puede ser legítima.</p>
    <div className="row g-2 mb-3">{select('Cuenta A',accounts,a,L)}{select('Cuenta B',others,b,R)}</div>
    <div className="table-responsive"><table className="table align-middle">
      <thead><tr><th>Criterio</th>{[a,b].map(x=><th key={x.id}>{x.id} · {x.area} · v{x.version}<small>Actual → esperado</small></th>)}</tr></thead>
      <tbody>{a.evaluation.rows.map(r=><tr key={r.id}><th>{r.id==='area-group'?'Grupo del área':r.name}</th>
        {[a,b].map(x=>{
          const c=x.evaluation.rows.find(y=>y.id===r.id);
          return <td key={x.id}>{c && <>{r.id==='area-group' && <small>{c.name}</small>}{c.observed} → {c.expected}
            <small className={c.matches?'text-success':'text-danger'}>{advice(x,c)}</small></>}</td>
        })}</tr>)}</tbody>
    </table></div>
  </section>;
}
