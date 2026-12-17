export type LifecycleAction = 'schedule' | 'unschedule' | 'extend' | 'close' | 'publish';
export const actionLabels: Record<LifecycleAction, string> = {
  schedule: 'Lock the ballot and schedule voting',
  unschedule: 'Unlock and return to setup',
  extend: 'Change the closing time',
  close: 'Close voting early',
  publish: 'Publish the official results',
};
