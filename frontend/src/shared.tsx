import { useEffect, useState } from 'react';
import { api, ApprovalRequest, AuditEvent, State } from './api';

const LABEL: Record<State, string> = {
  PENDING_STAGE_1: 'Waiting for stage 1', PENDING_STAGE_2: 'Waiting for stage 2', APPROVED: 'Approved', REJECTED: 'Rejected',
};
export const STATES = Object.keys(LABEL) as State[];
export const stateLabel = (state: State) => LABEL[state];
export const categoryLabel = (c: string) => (c === 'EXPENSE' ? 'Expense' : 'Access');
export const formatAmount = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Same time zone as the date filters on the server.
export const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Colombo' });

export const Badge = ({ state }: { state: State }) => <span className={`badge ${state.toLowerCase()}`}>{LABEL[state]}</span>;
export const ErrorBox = ({ text }: { text: string }) => (text ? <p className="error" role="alert">{text}</p> : null);

export function RequestDetail({ request: r }: { request: ApprovalRequest }) {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    api<AuditEvent[]>(`/requests/${r.id}/history`)
      .then((e) => current && setEvents(e))
      .catch((e) => current && setError(e.message));
    return () => { current = false; };
  }, [r.id, r.version]);

  return (
    <>
      <div className="title"><h2>{r.reference}</h2><Badge state={r.state} /></div>
      <dl>
        <dt>Requested by</dt><dd>{r.requesterName}</dd>
        <dt>Category</dt><dd>{categoryLabel(r.category)}</dd>
        <dt>Amount</dt><dd>{formatAmount(r.amount)} units</dd>
        <dt>Reason</dt><dd>{r.reason}</dd>
        <dt>Stage</dt><dd>{r.currentStage} of {r.requiredStages}</dd>
        {r.assignedApprovers.length > 0 && <><dt>Assigned to</dt><dd>{r.assignedApprovers.join(' or ')}</dd></>}
        {r.rejectionReason && <><dt>Why it was rejected</dt><dd className="rejected-text">{r.rejectionReason}</dd></>}
      </dl>
      <h3>History</h3>
      <ErrorBox text={error} />
      <ol className="timeline">
        {events.map((e) => (
          <li key={e.id}>
            <b>{e.actorName}</b> {e.action.toLowerCase()} this request
            <small>{formatTime(e.timestamp)} · now {LABEL[e.newState].toLowerCase()}</small>
          </li>
        ))}
      </ol>
    </>
  );
}

export function RequestTable({ items, selected, onSelect, empty }: {
  items: ApprovalRequest[]; selected?: number; onSelect: (r: ApprovalRequest) => void; empty: string;
}) {
  if (!items.length) return <p className="empty">{empty}</p>;
  return (
    <div className="scroll">
      <table>
        <thead><tr><th>Reference</th><th>Category</th><th className="num">Amount</th><th>Stage</th><th>State</th><th>Submitted</th></tr></thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id} className={r.id === selected ? 'selected' : ''}>
              <td><button className="link" onClick={() => onSelect(r)}>{r.reference}</button></td>
              <td>{categoryLabel(r.category)}</td>
              <td className="num">{formatAmount(r.amount)}</td>
              <td>{r.currentStage} of {r.requiredStages}</td>
              <td><Badge state={r.state} /></td>
              <td>{formatTime(r.submittedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="pager">
      <span>{total} {total === 1 ? 'result' : 'results'}, page {page} of {last}</span>
      <button className="quiet" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <button className="quiet" disabled={page >= last} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}
