import { Decision, RequestState } from '../common/types';

/** Exactly the threshold needs one approval. Anything above it needs two. */
export function requiredStages(amount: number, threshold: number): 1 | 2 {
  return amount > threshold ? 2 : 1;
}

/** The whole state machine: where a pending request goes after a decision. */
export function nextState(decision: Decision, stage: number, requiredStages: number): RequestState {
  if (decision === 'REJECT') return 'REJECTED';
  return stage < requiredStages ? 'PENDING_STAGE_2' : 'APPROVED';
}
