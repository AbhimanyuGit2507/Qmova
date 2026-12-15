import { ForbiddenException } from '@nestjs/common';
import {
  CustomerService,
  customerBranchWhere,
  restrictedLocationIds,
} from '../customer.service';

const north = {
  role: 'MANAGER',
  branchScope: {
    all: false,
    locationIds: ['north'],
    serviceIds: [],
    source: 'membership',
  },
} as any;
const owner = {
  role: 'OWNER',
  branchScope: { all: true, locationIds: [], serviceIds: [], source: 'role' },
} as any;

function svc(visible: boolean, exists: boolean) {
  const findFirst = jest
    .fn()
    .mockResolvedValueOnce(visible ? { id: 'c' } : null)
    .mockResolvedValueOnce(exists ? { id: 'c' } : null);
  return new CustomerService({
    extendedClient: { customer: { findFirst } },
  } as any);
}

describe('customer branch scope', () => {
  it('builds no filter for unrestricted callers', () => {
    expect(customerBranchWhere(undefined)).toEqual({});
    expect(restrictedLocationIds(owner)).toBeUndefined();
    expect(restrictedLocationIds(north)).toEqual(['north']);
  });

  it('keeps customers with no history visible, plus branch matches', () => {
    const w: any = customerBranchWhere(['north']);
    expect(w.OR).toHaveLength(3);
    expect(JSON.stringify(w)).toContain('"none"');
  });

  it('403s a customer seen only at another branch', async () => {
    await expect(
      svc(false, true).assertCustomerInScope(north, 't', 'c'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('passes visible, unknown and unrestricted', async () => {
    await expect(
      svc(true, true).assertCustomerInScope(north, 't', 'c'),
    ).resolves.toBeUndefined();
    await expect(
      svc(false, false).assertCustomerInScope(north, 't', 'c'),
    ).resolves.toBeUndefined();
    await expect(
      svc(false, true).assertCustomerInScope(owner, 't', 'c'),
    ).resolves.toBeUndefined();
  });
});
