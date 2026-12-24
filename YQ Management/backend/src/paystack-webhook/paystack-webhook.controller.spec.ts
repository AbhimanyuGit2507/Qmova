import { PaystackWebhookController } from './paystack-webhook.controller';

it('hands each Paystack notice to the side it belongs to', () => {
  const plans = { handleWebhook: jest.fn() };
  const bookings = { handlePaystackWebhook: jest.fn() };
  const c = new PaystackWebhookController(plans as never, bookings as never);
  const rawBody = Buffer.from('raw');
  const send = (reference?: string) => {
    const body = { event: 'charge.success', data: { reference } };
    c.receive('sig', { rawBody }, body);
    return body;
  };
  send('qmova_sub_1');
  send('qmova_renew_1');
  expect(plans.handleWebhook.mock.calls).toEqual([
    [rawBody, 'sig'],
    [rawBody, 'sig'],
  ]);
  expect(bookings.handlePaystackWebhook).not.toHaveBeenCalled();
  const body = send('BOOK-1');
  send(undefined);
  expect(bookings.handlePaystackWebhook).toHaveBeenCalledTimes(2);
  expect(bookings.handlePaystackWebhook).toHaveBeenCalledWith(
    'sig',
    rawBody,
    body,
  );
});
