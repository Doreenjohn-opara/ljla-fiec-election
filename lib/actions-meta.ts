export type LifecycleAction = 'schedule' | 'unschedule' | 'extend' | 'close' | 'publish' | 'reset_votes' | 'reset_all';
export const actionLabels: Record<LifecycleAction, string> = {
  schedule: 'Lock the ballot and schedule voting',
  unschedule: 'Unlock and return to setup',
  extend: 'Change the closing time',
  close: 'Close voting early',
  publish: 'Publish the official results',
  reset_votes: 'Reset votes and codes (keep ballot and voter roll)',
  reset_all: 'Full reset (clear ballot, voter roll, votes and settings)',
};
