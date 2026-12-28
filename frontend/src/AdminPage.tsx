import { useEffect, useState } from 'react';
import { api, ApprovalRequest, AuditEvent, Page, Role, User } from './api';
import { Badge, ErrorBox, formatTime, Pager, RequestDetail, RequestTable, stateLabel, STATES } from './shared';

const TABS = ['Requests', 'Audit log', 'Users'] as const;

/** Turns { state: 'APPROVED', date: '' } into "state=APPROVED", skipping empty filters. */
const toQuery = (values: Record<string, string | number>) =>
  new URLSearchParams(Object.entries(values).filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)])).toString();

function usePage<T>(path: string, filters: Record<string, string>) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<T>>();
  const [error, setError] = useState('');
  const query = toQuery({ ...filters, page });
  useEffect(() => {
    let current = true; // ignore a slow, older answer
    api<Page<T>>(`${path}?${query}`)
      .then((d) => { if (current) { setData(d); setError(''); } })
      .catch((e) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [path, query]);
  return { data, error, setPage };
}

function StateSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label>State
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>{STATES.map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}
      </select>
    </label>
  );
}

function Requests() {
  const [filters, setFilters] = useState({ category: '', stage: '', state: '', date: '' });
  const [selected, setSelected] = useState<ApprovalRequest>();
  const { data, error, setPage } = usePage<ApprovalRequest>('/requests', filters);
  const change = (key: string, value: string) => { setFilters({ ...filters, [key]: value }); setPage(1); setSelected(undefined); };
  return (
    <>
      <div className="filters">
        <label>Category
          <select value={filters.category} onChange={(e) => change('category', e.target.value)}>
            <option value="">All</option><option value="EXPENSE">Expense</option><option value="ACCESS">Access</option>
          </select>
        </label>
        <label>Stage
          <select value={filters.stage} onChange={(e) => change('stage', e.target.value)}>
            <option value="">All</option><option value="1">1</option><option value="2">2</option>
          </select>
        </label>
        <StateSelect value={filters.state} onChange={(v) => change('state', v)} />
        <label>Date submitted<input type="date" value={filters.date} onChange={(e) => change('date', e.target.value)} /></label>
      </div>
      <ErrorBox text={error} />
      {data && <>
        <RequestTable items={data.items} selected={selected?.id} onSelect={setSelected} empty="No requests match these filters." />
        <Pager {...data} onPage={setPage} />
      </>}
      {selected && <div className="panel"><RequestDetail request={selected} /></div>}
    </>
  );
}

function AuditLog() {
  const [filters, setFilters] = useState({ state: '', date: '' });
  const { data, error, setPage } = usePage<AuditEvent>('/audit', filters);
  const change = (key: string, value: string) => { setFilters({ ...filters, [key]: value }); setPage(1); };
  return (
    <>
      <div className="filters">
        <StateSelect value={filters.state} onChange={(v) => change('state', v)} />
        <label>Date<input type="date" value={filters.date} onChange={(e) => change('date', e.target.value)} /></label>
      </div>
      <ErrorBox text={error} />
      {data && <>
        {data.items.length === 0 ? <p className="empty">No events match these filters.</p> : (
          <div className="scroll">
            <table>
              <thead><tr><th>Event</th><th>Time</th><th>Request</th><th>Actor</th><th>Action</th><th>From</th><th>To</th></tr></thead>
              <tbody>
                {data.items.map((e) => (
                  <tr key={e.id}>
                    <td>{e.id}</td><td>{formatTime(e.timestamp)}</td><td>{e.reference}</td>
                    <td>{e.actorName}</td><td>{e.action[0] + e.action.slice(1).toLowerCase()}</td>
                    <td>{e.previousState ? <Badge state={e.previousState} /> : 'New'}</td><td><Badge state={e.newState} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager {...data} onPage={setPage} />
      </>}
    </>
  );
}

function Users({ me }: { me: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = () => api<User[]>('/users').then(setUsers).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function change(user: User, role: Role) {
    setError('');
    setNotice('');
    try {
      await api(`/users/${user.id}/role`, 'PATCH', { role });
      setNotice(`${user.name} is now ${role.toLowerCase()}.`);
    } catch (e) {
      setError((e as Error).message);
    }
    await load();
  }

  return (
    <>
      <ErrorBox text={error} />
      {notice && <p className="success" role="status">{notice}</p>}
      <div className="scroll">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td><td>{u.email}</td>
                <td>
                  <select aria-label={`Role of ${u.name}`} value={u.role} disabled={u.id === me.id} onChange={(e) => change(u, e.target.value as Role)}>
                    <option value="REQUESTER">Requester</option><option value="APPROVER">Approver</option><option value="ADMIN">Admin</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function AdminPage({ me }: { me: User }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Requests');
  return (
    <section>
      <nav>{TABS.map((t) => <button key={t} className={t === tab ? 'tab active' : 'tab'} aria-current={t === tab} onClick={() => setTab(t)}>{t}</button>)}</nav>
      {tab === 'Requests' && <Requests />}
      {tab === 'Audit log' && <AuditLog />}
      {tab === 'Users' && <Users me={me} />}
    </section>
  );
}
