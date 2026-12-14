import { Review, Pair } from './Review';
import { useState } from 'react';
import type { Account } from './types';

export function Comparison({ accounts, canEdit, onEdit, sync }: {
  sync: string; accounts: Account[]; canEdit: boolean; onEdit: (account: Account) => void;
}) {
  const [selectedId, setSelectedId] = useState('');
  const [query, setQuery] = useState('');
  const account = accounts.find(item => item.id === selectedId) ?? accounts[0];
  const filtered = accounts.filter(item => `${item.name} ${item.id}`.toLowerCase().includes(query.toLowerCase()));
  const reviewed = accounts.filter(item => item.evaluation.differences > 0).length;
  const matching = accounts.reduce((total, item) => total + 6 - item.evaluation.differences, 0);
  const percentage = accounts.length ? Math.round(matching / (accounts.length * 6) * 100) : 0;

  return <>
    <section className="hero mb-4">
      <div className="container py-5"><span className="eyebrow">CONTROL DE IDENTIDADES</span>
        <h1>Cada acceso, <em>bajo control.</em></h1>
        <p>Compara el perfil esperado con lo observado en el directorio y prioriza las diferencias.</p>
      </div>
    </section>
    <div className="container pb-5">
      <div className="row g-3 mb-4">
        <div className="col-md-4"><div className="card metric"><small>CUENTAS EVALUADAS</small><strong>{accounts.length}</strong><span>Identidades del directorio</span></div></div>
        <div className="col-md-4"><div className="card metric"><small>REQUIEREN REVISIÓN</small><strong>{reviewed}</strong><span>Con al menos una diferencia</span></div></div>
        <div className="col-md-4"><div className="card metric metric-green"><small>CRITERIOS COINCIDENTES</small><strong>{percentage}%</strong><span>De {accounts.length * 6} comprobaciones</span></div></div>
      </div>
      <Review accounts={accounts} canEdit={canEdit} onEdit={onEdit} sync={sync}/>
      <Pair accounts={accounts}/>
      {account ? <div className="row g-3">
        <div className="col-lg-8"><section className="card p-4 h-100">
          <div className="d-flex justify-content-between gap-3 flex-wrap align-items-start mb-4">
            <div><span className="eyebrow dark">ANÁLISIS DE PERFIL</span><h2>Comparación de cuenta</h2></div>
            <span className={`risk risk-${account.evaluation.risk.replace('í', 'i').replace(' ', '-')}`}>{account.evaluation.risk}</span>
          </div>
          <div className="person mb-4"><span className="avatar">{account.initials}</span><div><strong>{account.name}</strong><small>{account.id} · {account.area}</small></div></div>
          <div className="table-responsive"><table className="table align-middle comparison-table">
            <thead><tr><th>Criterio</th><th>Esperado</th><th>Observado</th><th>Diagnóstico</th></tr></thead>
            <tbody>{account.evaluation.rows.map(row => <tr key={row.id} className={row.matches ? '' : 'difference'}>
              <td className="fw-semibold">{row.name}</td><td>{row.expected}</td><td>{row.observed}</td>
              <td>{row.matches ? <span className="text-success">Coincide</span> : <><strong>{row.severity}</strong><small>{row.reason}</small></>}</td>
            </tr>)}</tbody>
          </table></div>
        </section></div>
        <div className="col-lg-4"><section className="card p-4 mb-3 diagnosis">
          <span className="eyebrow">PRIORIDAD DE REVISIÓN</span><h2 className="text-capitalize">{account.evaluation.risk}</h2>
          <p>{account.evaluation.differences} de 6 criterios presentan diferencias.</p>
          {account.evaluation.alerts.map((alert, i) => <div className="alert alert-warning" key={i}>{alert.reason}</div>)}
          {canEdit && <button className="btn btn-light" onClick={() => onEdit(account)}>Editar cuenta</button>}
        </section><section className="card p-4"><span className="eyebrow dark">API DEL CORE</span><p>Laravel calcula el diagnóstico y también lo publica como JSON.</p><a href={`/api/cuentas/${encodeURIComponent(account.id)}/evaluacion`} target="_blank" rel="noreferrer">Ver evaluación JSON ↗</a></section></div>
      </div> : <div className="card p-4">Todavía no hay cuentas para evaluar.</div>}
      <section className="card p-4 mt-4"><div className="d-flex justify-content-between flex-wrap gap-3 align-items-center mb-3"><div><span className="eyebrow dark">DIRECTORIO</span><h2>Cuentas y perfiles</h2></div><input className="form-control search" placeholder="Buscar nombre o usuario" aria-label="Buscar cuentas" value={query} onChange={event => setQuery(event.target.value)} /></div>
        <div className="directory-list">{filtered.map(item => <button key={item.id} className={`directory-item ${account?.id === item.id ? 'selected' : ''}`} onClick={() => setSelectedId(item.id)}><span className="avatar small">{item.initials}</span><span><strong>{item.name}</strong><small>{item.id} · {item.area}</small></span><span className="ms-auto">{item.evaluation.differences ? `${item.evaluation.differences} diferencias` : 'Sin diferencias'}</span></button>)}</div>
      </section>
    </div>
  </>;
}
