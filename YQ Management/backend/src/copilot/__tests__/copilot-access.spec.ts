import { authorizeCopilotTool, copilotCaller } from '../copilot-access';

const caller = (role: string, allowedLocationIds: string[] = []) =>
  copilotCaller({ role, allowedLocationIds });

describe('authorizeCopilotTool', () => {
  it.each([
    'query_audit_logs',
    'query_payments_and_invoices',
    'search_customer_records',
    'query_delivery_logs',
    'get_kpi_overview',
    'some_future_tool',
  ])('refuses %s to staff', (tool) => {
    expect(authorizeCopilotTool(caller('STAFF'), tool, {})).toHaveProperty(
      'error',
    );
  });

  it('refuses the activity log to managers but not owners', () => {
    expect(
      authorizeCopilotTool(caller('MANAGER'), 'query_audit_logs', {}),
    ).toHaveProperty('error');
    expect(
      authorizeCopilotTool(caller('OWNER'), 'query_audit_logs', {}),
    ).toEqual({ args: {} });
  });

  it('limits a branch person to their own branch', () => {
    const one = caller('STAFF', ['a']);
    expect(authorizeCopilotTool(one, 'query_live_queue', {})).toEqual({
      args: { locationId: 'a' },
    });
    expect(
      authorizeCopilotTool(one, 'query_live_queue', { locationId: 'b' }),
    ).toHaveProperty('error');
  });

  it('refuses whole-business figures to a branch manager', () => {
    expect(
      authorizeCopilotTool(caller('MANAGER', ['a']), 'get_kpi_overview', {}),
    ).toHaveProperty('error');
  });
});
