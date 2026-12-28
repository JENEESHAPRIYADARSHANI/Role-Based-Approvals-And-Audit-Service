import { FormEvent, useState } from 'react';
import { api, session, User } from './api';
import { ErrorBox } from './shared';

const DEMO = [['Requester', 'requester'], ['Approver 1', 'approver1'], ['Approver 2', 'approver2'], ['Admin', 'admin']];

export function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api<{ token: string; user: User }>('/auth/login', 'POST', { email, password });
      session.set(result.token);
      onLogin(result.user);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="panel" onSubmit={submit}>
        <h1>Approvals</h1>
        <label>Email<input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <ErrorBox text={error} />
        <button disabled={busy}>Log in</button>
        <p className="hint">Fill in a demo account:</p>
        <div className="row">
          {DEMO.map(([label, name]) => (
            <button key={name} type="button" className="quiet" onClick={() => { setEmail(`${name}@demo.test`); setPassword('Demo@1234'); }}>{label}</button>
          ))}
        </div>
      </form>
    </div>
  );
}
