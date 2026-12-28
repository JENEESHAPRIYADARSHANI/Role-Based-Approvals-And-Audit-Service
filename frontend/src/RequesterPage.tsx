import { FormEvent, useEffect, useState } from 'react';
import { api, ApprovalRequest } from './api';
import { ErrorBox, RequestDetail, RequestTable } from './shared';

export function RequesterPage() {
  const [items, setItems] = useState<ApprovalRequest[]>([]);
  const [selectedId, setSelectedId] = useState<number>();
  const [form, setForm] = useState({ category: 'EXPENSE', amount: '', reason: '' });
  const [error, setError] = useState('');
  const [listError, setListError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api<ApprovalRequest[]>('/requests/mine').then((r) => { setItems(r); setListError(''); }).catch((e) => setListError(e.message));
  useEffect(() => { load(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await api<ApprovalRequest>('/requests', 'POST', { ...form, amount: Number(form.amount) });
      setForm({ category: form.category, amount: '', reason: '' });
      setNotice(`${created.reference} was submitted. It needs ${created.requiredStages === 1 ? 'one approval' : 'two approvals'}.`);
      setSelectedId(created.id);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const selected = items.find((r) => r.id === selectedId);
  return (
    <div className="split">
      <section>
        <div className="title"><h1>My requests</h1><button className="quiet" onClick={load}>Refresh</button></div>
        <ErrorBox text={listError} />
        <RequestTable items={items} selected={selectedId} onSelect={(r) => setSelectedId(r.id)} empty="You have not submitted a request yet." />
        {selected && <div className="panel"><RequestDetail request={selected} /></div>}
      </section>
      <aside>
        <form className="panel" onSubmit={submit}>
          <h2>New request</h2>
          <label>Category
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="EXPENSE">Expense</option><option value="ACCESS">Access</option>
            </select>
          </label>
          <label>Amount (units)
            <input type="number" min="0.01" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </label>
          <label>Reason
            <textarea rows={4} required maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            <span className="hint">At least 10 characters and two words.</span>
          </label>
          <ErrorBox text={error} />
          {notice && <p className="success" role="status">{notice}</p>}
          <button disabled={busy}>Submit request</button>
        </form>
      </aside>
    </div>
  );
}
