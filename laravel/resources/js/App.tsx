import { useEffect, useState, type FormEvent } from 'react';
import { AccountForm } from './AccountForm';
import { AdminApi, DirectoryApi } from './api';
import { AuthCard, type AuthMode } from './AuthCard';
import { Comparison } from './Comparison';
import { NewRequest, RequestList } from './RequestPanels';
import type { Account, AccountRequest, DirectoryData, User } from './types';

const directoryApi = new DirectoryApi();
const adminApi = new AdminApi();
type Page = 'overview' | 'access' | 'accounts' | 'requests' | 'new-request' | 'users' | 'credentials';

export function App() {
  const [data, setData] = useState<DirectoryData | null>(null);
  const [requests, setRequests] = useState<AccountRequest[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [page, setPage] = useState<Page>('overview');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [editing, setEditing] = useState<Account | null>(null);
  const [newAccount, setNewAccount] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [resetPasswords, setResetPasswords] = useState<Record<string, string>>({});

  const [sync, setSync] = useState('Actualización cada 10 s');
  useEffect(() => {
    if (page !== 'overview' || !data) return;
    let stopped = false;
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const next = await directoryApi.data();
        if (!stopped) {
          setData(next);
          setSync('Cada 10 s · Última consulta ' + new Date().toLocaleTimeString());
        }
      } catch {
        if (!stopped) setSync('Sin conexión · Se muestran los últimos datos disponibles');
      } finally { pending = false; }
    }
    const timer = window.setInterval(refresh, 10000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [page, !!data]);

  async function reload() {
    const current = await directoryApi.data();
    setData(current);
    if (current.setup_required) { setPage('access'); setAuthMode('setup'); }
    if (current.user?.role === 'admin') {
      setRequests(await adminApi.requests());
      setUsers(await adminApi.users());
    } else if (current.user?.role === 'lector') {
      setRequests(await directoryApi.mine());
    } else { setRequests([]); setUsers([]); }
  }
  useEffect(() => { void reload().catch(e => setError(e.message)); }, []);

  async function act(work: () => Promise<unknown>, message: string, next?: Page) {
    setError(''); setNotice('');
    try { await work(); await reload(); setNotice(message); if (next) setPage(next); return true; }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la operación.'); return false; }
  }
  const user = data?.user;
  const admin = user?.role === 'admin';
  const reader = user?.role === 'lector';

  function nav(label: string, target: Page) {
    return <button className={`nav-link ${page === target ? 'active' : ''}`} onClick={() => { setPage(target); setError(''); setNotice(''); }}>{label}</button>;
  }

  return <>
    <header className="site-header"><div className="container d-flex align-items-center justify-content-between gap-3 flex-wrap py-3">
      <button className="brand" onClick={() => setPage('overview')}><span className="brand-mark">D</span>directorio<strong>360</strong></button>
      <nav className="d-flex align-items-center gap-1 flex-wrap" aria-label="Principal">
        {nav('Comparador', 'overview')}
        {admin && <>{nav('Cuentas', 'accounts')}{nav('Solicitudes', 'requests')}{nav('Lectores', 'users')}{nav('Contraseña', 'credentials')}</>}
        {reader && <>{nav('Mis solicitudes', 'requests')}{nav('Nueva solicitud', 'new-request')}{nav('Contraseña', 'credentials')}</>}
        {user ? <button className="btn btn-outline-secondary btn-sm ms-2" onClick={() => void act(async () => { await directoryApi.logout(); window.location.reload(); }, 'Sesión cerrada.')}>Salir · {user.username}</button>
          : <button className="btn btn-primary btn-sm ms-2" onClick={() => { setPage('access'); setAuthMode('login'); }}>Entrar</button>}
      </nav>
    </div></header>

    {(error || notice) && <div className="container mt-3">{error && <div role="alert" className="alert alert-danger">{error}</div>}{notice && <div role="status" className="alert alert-success">{notice}</div>}</div>}
    {!data ? <main className="container py-5">Cargando Directorio360…</main> : <main>
      {page === 'overview' && <Comparison sync={sync} accounts={data.accounts} canEdit={admin} onEdit={account => { setEditing(account); setNewAccount(false); setPage('accounts'); requestAnimationFrame(() => document.querySelector('main form')?.scrollIntoView()); }} />}
      {page === 'access' && <AuthCard mode={authMode} onMode={setAuthMode}
        onLogin={async (username, password) => { await act(() => directoryApi.login(username, password), 'Sesión iniciada.', 'overview'); }}
        onSetup={async (username, password, token) => { await act(() => directoryApi.setup(username, password, token), 'Administrador creado.', 'overview'); }}
        onRecover={async (token, password) => { if (await act(() => directoryApi.recover(token, password), 'Contraseña actualizada. Entra con la nueva.', 'access')) setAuthMode('login'); }} />}

      {page === 'accounts' && admin && <div className="container workspace"><div className="section-title"><div><span className="eyebrow dark">ADMINISTRACIÓN</span><h1>Cuentas del directorio</h1></div><button className="btn btn-primary" onClick={() => { setEditing(null); setNewAccount(true); }}>Nueva cuenta</button></div>
        <div className="card p-3 table-responsive"><table className="table align-middle mb-0"><thead><tr><th>Cuenta</th><th>Área</th><th>Riesgo</th><th>Acciones</th></tr></thead><tbody>{data.accounts.map(account => <tr key={account.id}><td><strong>{account.name}</strong><small>{account.id}</small></td><td>{account.area}</td><td className="text-capitalize">{account.evaluation.risk}</td><td><button className="btn btn-sm btn-outline-primary me-2" onClick={() => { setEditing(account); setNewAccount(false); }}>Editar</button><button className="btn btn-sm btn-outline-danger" onClick={() => { if (window.confirm(`¿Eliminar ${account.id}?`)) void act(() => adminApi.deleteAccount(account.id), 'Cuenta eliminada.'); }}>Eliminar</button></td></tr>)}</tbody></table></div>
        {(editing || newAccount) && <AccountForm key={editing?.id ?? 'new'} account={editing} departments={data.departments} roles={data.roles}
          onSave={async (values, username) => { if (await act(() => adminApi.saveAccount(values, username), 'Cuenta guardada. Diagnóstico actualizado.', 'overview')) { setEditing(null); setNewAccount(false); } }}
          onCancel={() => { setEditing(null); setNewAccount(false); }} />}
      </div>}

      {page === 'requests' && (admin || reader) && <div className="container workspace"><RequestList items={requests} admin={admin}
        onApprove={async id => { await act(() => adminApi.approve(id), 'Solicitud aprobada.'); }}
        onReject={async (id, note) => { await act(() => adminApi.reject(id, note), 'Solicitud rechazada.'); }} /></div>}
      {page === 'new-request' && reader && <div className="container workspace"><NewRequest departments={data.departments} roles={data.roles}
        onSubmit={async values => { await act(() => directoryApi.request(values), 'Solicitud enviada.', 'requests'); }} /></div>}

      {page === 'users' && admin && <div className="container workspace"><div className="section-title"><div><span className="eyebrow dark">ACCESOS</span><h1>Usuarios lectores</h1></div></div>
        <form className="card p-4 mb-4" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const element = event.currentTarget; const form = new FormData(element); void act(() => adminApi.createUser(String(form.get('username')), String(form.get('password'))), 'Lector creado.').then(ok => { if (ok) element.reset(); }); }}>
          <h2>Crear lector</h2><div className="row g-3"><div className="col-md-6"><label className="form-label">Usuario<input className="form-control" name="username" required minLength={3} maxLength={32} /></label></div><div className="col-md-6"><label className="form-label">Contraseña inicial<input className="form-control" type="password" name="password" required minLength={12} /></label></div></div><button className="btn btn-primary mt-3">Crear lector</button>
        </form><div className="card p-4"><h2>Lectores registrados</h2>{users.length ? users.map(item => <div key={item.username} className="reader-row"><strong>{item.username}</strong><input className="form-control" type="password" placeholder="Nueva contraseña (mínimo 12)" aria-label={`Nueva contraseña de ${item.username}`} value={resetPasswords[item.username] ?? ''} onChange={e => setResetPasswords({ ...resetPasswords, [item.username]: e.target.value })} /><button className="btn btn-sm btn-outline-primary" onClick={() => void act(() => adminApi.resetUser(item.username, resetPasswords[item.username] ?? ''), 'Contraseña del lector actualizada.')}>Restablecer</button></div>) : <p>No hay lectores todavía.</p>}</div>
      </div>}

      {page === 'credentials' && user && <div className="container workspace"><form className="card p-4 auth-card" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); void act(async () => { await directoryApi.credentials(String(form.get('current')), String(form.get('password'))); window.location.reload(); }, 'Contraseña actualizada.'); }}>
        <h1>Mis credenciales</h1><p>Usuario: <strong>{user.username}</strong></p><label className="form-label">Contraseña actual<input className="form-control" type="password" name="current" required /></label><label className="form-label">Nueva contraseña<input className="form-control" type="password" name="password" required minLength={12} /></label><button className="btn btn-primary mt-2">Cambiar contraseña</button>
      </form></div>}
    </main>}
    <footer className="footer"><div className="container">Directorio360 · Perfiles claros, accesos responsables.</div></footer>
  </>;
}
