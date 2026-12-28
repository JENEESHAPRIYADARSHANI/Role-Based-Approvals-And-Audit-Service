import { nextState, requiredStages } from '../src/requests/approval-rules';
import { isMeaningfulText } from '../src/common/validation';

describe('Approval rules (unit)', () => {
  it.each([[0.01, 1], [9999, 1], [10000, 1], [10000.01, 2], [10001, 2]])('U-01 amount %p needs %p approval(s)', (amount, stages) => {
    expect(requiredStages(amount, 10000)).toBe(stages);
  });

  it.each([
    ['APPROVE', 1, 1, 'APPROVED'],
    ['APPROVE', 1, 2, 'PENDING_STAGE_2'],
    ['APPROVE', 2, 2, 'APPROVED'],
    ['REJECT', 1, 2, 'REJECTED'],
    ['REJECT', 2, 2, 'REJECTED'],
  ] as const)('U-02 %s at stage %p of %p gives %s', (decision, stage, stages, expected) => {
    expect(nextState(decision, stage, stages)).toBe(expected);
  });

  it.each([['', false], ['              ', false], ['too short', false], ['aaaaaaaaaaaaaaa', false], ['1234567890 !!!', false], ['New office chairs', true]])(
    'U-03 reason %p is meaningful: %p', (text, expected) => {
      expect(isMeaningfulText(text)).toBe(expected);
    });
});
