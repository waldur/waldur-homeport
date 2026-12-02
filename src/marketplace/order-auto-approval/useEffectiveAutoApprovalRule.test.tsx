import { waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceCustomerOrderAutoApprovalsList,
  marketplaceProjectOrderAutoApprovalsList,
} from 'waldur-js-client';

import { queryClient } from '@/core/queryClient';
import { renderHookWithProviders } from '@/test/harness';

import { useEffectiveAutoApprovalRule } from './useEffectiveAutoApprovalRule';

const projectRule = (enabled: boolean) => ({
  uuid: 'project-rule',
  enabled,
  monthly_cost_limit: '100.0000000000',
});
const customerRule = (enabled: boolean) => ({
  uuid: 'customer-rule',
  enabled,
  monthly_cost_limit: '500.0000000000',
});

const listing = (rows: object[]) => ({ data: rows }) as any;

const render = () =>
  renderHookWithProviders(
    () => useEffectiveAutoApprovalRule('project-uuid', 'customer-uuid'),
    { queryClient },
  );

const settled = (result: { current: { isLoading: boolean } }) =>
  waitFor(() => expect(result.current.isLoading).toBe(false));

describe('useEffectiveAutoApprovalRule', () => {
  beforeEach(() => {
    vi.mocked(marketplaceProjectOrderAutoApprovalsList).mockReset();
    vi.mocked(marketplaceCustomerOrderAutoApprovalsList).mockReset();
  });

  afterEach(() => {
    queryClient.clear();
  });

  it("uses the project's enabled rule and leaves the organization's unread", async () => {
    vi.mocked(marketplaceProjectOrderAutoApprovalsList).mockResolvedValue(
      listing([projectRule(true)]),
    );
    const { result } = render();
    await settled(result);
    expect(result.current.scope).toBe('project');
    expect(result.current.rule?.uuid).toBe('project-rule');
    expect(marketplaceCustomerOrderAutoApprovalsList).not.toHaveBeenCalled();
  });

  it('turns auto-approval off for a project whose rule is disabled', async () => {
    vi.mocked(marketplaceProjectOrderAutoApprovalsList).mockResolvedValue(
      listing([projectRule(false)]),
    );
    const { result } = render();
    await settled(result);
    expect(result.current.rule).toBeNull();
    expect(result.current.scope).toBeNull();
    expect(marketplaceCustomerOrderAutoApprovalsList).not.toHaveBeenCalled();
  });

  it("falls back to the organization's enabled rule", async () => {
    vi.mocked(marketplaceProjectOrderAutoApprovalsList).mockResolvedValue(
      listing([]),
    );
    vi.mocked(marketplaceCustomerOrderAutoApprovalsList).mockResolvedValue(
      listing([customerRule(true)]),
    );
    const { result } = render();
    await waitFor(() => expect(result.current.scope).toBe('customer'));
    expect(result.current.rule?.uuid).toBe('customer-rule');
    expect(marketplaceCustomerOrderAutoApprovalsList).toHaveBeenCalledWith({
      query: { customer_uuid: 'customer-uuid' },
    });
  });

  it("ignores the organization's disabled rule", async () => {
    vi.mocked(marketplaceProjectOrderAutoApprovalsList).mockResolvedValue(
      listing([]),
    );
    vi.mocked(marketplaceCustomerOrderAutoApprovalsList).mockResolvedValue(
      listing([customerRule(false)]),
    );
    const { result } = render();
    await waitFor(() =>
      expect(marketplaceCustomerOrderAutoApprovalsList).toHaveBeenCalled(),
    );
    await settled(result);
    expect(result.current.rule).toBeNull();
  });

  it('has no rule when neither scope has one', async () => {
    vi.mocked(marketplaceProjectOrderAutoApprovalsList).mockResolvedValue(
      listing([]),
    );
    vi.mocked(marketplaceCustomerOrderAutoApprovalsList).mockResolvedValue(
      listing([]),
    );
    const { result } = render();
    await waitFor(() =>
      expect(marketplaceCustomerOrderAutoApprovalsList).toHaveBeenCalled(),
    );
    await settled(result);
    expect(result.current.rule).toBeNull();
  });
});
