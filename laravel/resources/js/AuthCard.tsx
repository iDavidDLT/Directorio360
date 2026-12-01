import { useState, type FormEvent } from 'react';

export type AuthMode = 'login' | 'setup' | 'recover';

export function AuthCard({ mode, onMode, onLogin, onSetup, onRecover }: {
  mode: AuthMode; onMode: (mode: AuthMode) => void;
  onLogin: (username: string, password: string) => Promise<void>;
  onSetup: (username: string, password: string, token: string) => Promise<void>;
  onRecover: (token: string, password: string) => Promise<void>;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (mode === 'login') await onLogin(username, password);
    if (mode === 'setup') await onSetup(username, password, token);
    if (mode === 'recover') await onRecover(token, password);
  }
  return <div className="container auth-wrap"><form className="card p-4 p-md-5" onSubmit={submit}>
    <span className="eyebrow dark">ACCESO SEGURO</span>
    <h1>{mode === 'login' ? 'Entrar a Directorio360' : mode === 'setup' ? 'Crear administrador' : 'Restablecer contraseña'}</h1>
    <p>{mode === 'recover' ? 'Usa ADMIN_RECOVERY_TOKEN desde Render. El token funciona una vez; ADMIN_PASSWORD no cambia la clave.' : 'El administrador y el lector tienen permisos distintos.'}</p>
    {mode !== 'recover' && <label className="form-label">Usuario<input className="form-control" value={username} onChange={e => setUsername(e.target.value)} required autoComplete="username" /></label>}
    <label className="form-label">{mode === 'login' ? 'Contraseña' : 'Nueva contraseña'}<input className="form-control" type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={mode === 'login' ? undefined : 12} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
    {mode !== 'login' && <label className="form-label">{mode === 'setup' ? 'Token de instalación (solo en la nube)' : 'Token de recuperación'}<input className="form-control" type="password" value={token} onChange={e => setToken(e.target.value)} required={mode === 'recover'} autoComplete="off" /></label>}
    <button className="btn btn-primary w-100 mt-2">{mode === 'login' ? 'Entrar' : mode === 'setup' ? 'Crear administrador' : 'Cambiar contraseña'}</button>
    <div className="auth-links">{mode !== 'login' && <button type="button" onClick={() => onMode('login')}>Volver al acceso</button>}{mode === 'login' && <button type="button" onClick={() => onMode('recover')}>Olvidé la contraseña de administrador</button>}</div>
  </form></div>;
}
