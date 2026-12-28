import { useEffect, useState } from 'react';
import { api, ApiError, ApprovalRequest } from './api';
import { ErrorBox, RequestDetail, RequestTable } from './shared';

export function ApproverPage() {
  const [items, setItems] = useState<ApprovalRequest[]>([]);
  const [open, setOpen] = useState<ApprovalRequest>(); // a copy: it keeps the version the approver is looking at
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api<ApprovalRequest[]>('/approvals/inbox').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  function select(request?: ApprovalRequest) {
    setOpen(request);
    setReason('');
    setError('');
    setNotice('');
  }

  async function decide(decision: 'APPROVE' | 'REJECT') {
    if (!open) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await api<ApprovalRequest>(`/requests/${open.id}/decisions`, 'POST', {
        decision, reason: reason.trim() || undefined, expectedVersion: open.version,
      });
      select(undefined);
      setNotice(decision === 'REJECT' ? `${saved.reference} was rejected.`
        : saved.state === 'APPROVED' ? `${saved.reference} is fully approved.`
        : `${saved.reference} passed stage 1. A different approver must decide stage 2.`);
      await load();
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError && e.status === 409) { // someone was faster: close the old copy, show the new queue
        setOpen(undefined);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="split">
      <section>
        <div className="title"><h1>Approval inbox</h1><button className="quiet" onClick={() => { select(undefined); load(); }}>Refresh</button></div>
        {!open && <ErrorBox text={error} />}
        {notice && <p className="success" role="status">{notice}</p>}
        <RequestTable items={items} selected={open?.id} onSelect={select} empty="Nothing is waiting for your decision." />
      </section>
      <aside>
        <div className="panel">
          {!open ? <p className="empty">Choose a request to see its details.</p> : (
            <>
              <RequestDetail request={open} />
              <label>Reason (required to reject)
                <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <ErrorBox text={error} />
              <div className="row">
                <button disabled={busy} onClick={() => decide('APPROVE')}>Approve</button>
                <button disabled={busy} className="danger" onClick={() => decide('REJECT')}>Reject</button>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
