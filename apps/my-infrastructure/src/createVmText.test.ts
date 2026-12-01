import { describe, expect, it } from 'vitest';

import {
  approvalRuleText,
  sizeHint,
  waitingForApprovalText,
} from './createVmText';
import { quotaImpact } from './pricing';

const devSandbox = {
  current_usages: { cores: 3, ram: 6144 },
  limits: { cores: 4, ram: 8192 },
};

describe('sizeHint', () => {
  it('says a VM on a quota costs nothing extra, and what it takes', () => {
    expect(
      sizeHint({
        impact: quotaImpact(devSandbox, { cores: 1, ram: 2048 }),
        quotaName: 'Dev Sandbox',
      }),
    ).toBe(
      'No extra charge: billed as part of Dev Sandbox. Dev Sandbox goes from 3 to 4 of 4 vCPU.',
    );
  });

  it('gives a price when the offering has one', () => {
    expect(
      sizeHint({
        impact: quotaImpact(undefined, { cores: 1, ram: 2048 }),
        quotaName: 'Cloud',
        price: { amount: '€12.50', unit: 'month' },
      }),
    ).toBe('€12.50 per month.');
  });

  it('says why a size does not fit', () => {
    expect(
      sizeHint({
        impact: quotaImpact(devSandbox, { cores: 2, ram: 2048 }),
        quotaName: 'Dev Sandbox',
      }),
    ).toBe('Too big for Dev Sandbox: only 1 vCPU left.');
  });
});

describe('approvalRuleText', () => {
  it('names who approves', () => {
    expect(
      approvalRuleText({
        skipsApproval: false,
        approvers: 'Organization Owner',
        projectName: 'Demo Project',
      }),
    ).toBe(
      'Organization Owner approves new VMs in Demo Project; nothing is created until then.',
    );
  });

  it('says when no approval is needed', () => {
    expect(
      approvalRuleText({
        skipsApproval: true,
        approvers: 'Organization Owner',
        projectName: 'Demo Project',
      }),
    ).toBe('It is created right away.');
  });
});

describe('waitingForApprovalText', () => {
  it('tells the person who asked whom to ask', () => {
    expect(
      waitingForApprovalText({
        approvers: 'Organization Owner',
        isRequester: true,
        atApproval: true,
      }),
    ).toBe(
      'Organization Owner can approve it; ask them if it is urgent. Nothing is created or billed until then.',
    );
  });

  it('tells someone who cannot approve that it is not theirs to act on', () => {
    expect(
      waitingForApprovalText({
        approvers: 'Organization Owner',
        isRequester: false,
        atApproval: true,
      }),
    ).toBe(
      'Only Organization Owner can approve it: there is nothing for you to do here. Nothing is created or billed until then.',
    );
  });

  it('tells the person who asked to ask for a decline when they cannot withdraw', () => {
    expect(
      waitingForApprovalText({
        approvers: 'Organization Owner',
        isRequester: true,
        atApproval: true,
        canWithdraw: false,
      }),
    ).toBe(
      'Organization Owner can approve it; ask them if it is urgent, or to decline it if you no longer need it. Nothing is created or billed until then.',
    );
  });
});
