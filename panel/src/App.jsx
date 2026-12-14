import * as m from 'motion/react-m';
import { useLedger } from './hooks/useLedger.js';
import { Dashboard } from './components/Dashboard.jsx';

export function Brand() {
  return <div className="brand"><span aria-hidden="true">♠</span>Tebanco</div>;
}

export function App() {
  const app = useLedger();
  return <>
    <header className="topbar">
      <div className="topbar-inner">
        <Brand />
        {app.view === 'dashboard' && <button className="quiet" disabled={app.busy} onClick={() => app.logout()}>Salir</button>}
      </div>
    </header>
    {app.view === 'dashboard' ? <Dashboard {...app} ledger={app.data.ledger} /> : (
      <main className="access">
        <m.section className="surface access-card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <h1>Tu banca, en un solo lugar</h1>
          {app.view === 'login' && <form onSubmit={event => {
            event.preventDefault();
            void app.login(new FormData(event.currentTarget).get('password'));
          }}>
            <label>Contraseña<input type="password" name="password" autoComplete="current-password" required maxLength={256}/></label>
            <button className="primary" disabled={app.busy}>{app.busy ? 'Ingresando…' : 'Ingresar'}</button>
          </form>}
          {app.view === 'loading' && <p role="status">Cargando la banca…</p>}
          {app.error && <p className="error" role="alert">{app.error}</p>}
          {app.view === 'retry' && <button onClick={app.refresh}>Reintentar</button>}
        </m.section>
      </main>
    )}
  </>;
}
