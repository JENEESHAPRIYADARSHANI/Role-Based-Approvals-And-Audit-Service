import { useEffect, useState } from 'react';
import { AdminPage } from './AdminPage';
import { api, session, User } from './api';
import { ApproverPage } from './ApproverPage';
import { Login } from './Login';
import { RequesterPage } from './RequesterPage';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(session.get()));

  const logout = () => { session.clear(); setUser(null); };

  useEffect(() => {
    if (session.get()) api<User>('/auth/me').then(setUser).catch(() => session.clear()).finally(() => setLoading(false));
    window.addEventListener('session-expired', logout);
    return () => window.removeEventListener('session-expired', logout);
  }, []);

  if (loading) return <p className="center">Loading…</p>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <>
      <header>
        <strong className="brand">Approvals</strong>
        <span className="who">{user.name}</span>
        <button className="quiet" onClick={logout}>Log out</button>
      </header>
      <main>
        {user.role === 'REQUESTER' && <RequesterPage />}
        {user.role === 'APPROVER' && <ApproverPage />}
        {user.role === 'ADMIN' && <AdminPage me={user} />}
      </main>
    </>
  );
}
