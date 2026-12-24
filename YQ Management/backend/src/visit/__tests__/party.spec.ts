import { companions, pricedPeople } from '../party';
import { billItems } from '../../invoice/visit-bill';
import {
  startingStages,
  startsWithPartySize,
} from '../../service-flow/business-catalog';

describe('how many people a ticket is for', () => {
  it.each([
    [undefined, 0],
    [-5, 0],
    ['abc', 0],
    [2.9, 2],
    ['3', 3],
    [1e9, 99],
  ])('reads %p as %p companions', (raw, n) => expect(companions(raw)).toBe(n));

  it('counts the price for each person only where the service asks', () => {
    expect(pricedPeople({ asksPartySize: true }, 3)).toBe(4);
    expect(pricedPeople({ asksPartySize: false }, 3)).toBe(1);
    expect(pricedPeople(null, 3)).toBe(1);
  });

  it('bills a patient who brought family once, and a table for four four times', () => {
    const service = { name: 'X', basePrice: 5000 };
    const visit = { accompanyingGuests: 3, service };
    expect(billItems(visit)[0].quantity).toBe(1);
    expect(
      billItems({ ...visit, service: { ...service, asksPartySize: true } })[0]
        .quantity,
    ).toBe(4);
  });

  it('turns the question on for tables and guest lists at sign-up', () => {
    expect(startsWithPartySize('dine_in_restaurant', 'Table for lunch')).toBe(
      true,
    );
    expect(startsWithPartySize('private_event', 'Guest Check-in')).toBe(true);
    expect(startsWithPartySize('qsr_takeaway', 'Order Pickup')).toBe(false);
    expect(startsWithPartySize('hotel_resort', 'Guest Check-in')).toBe(false);
    expect(startsWithPartySize('dental_clinic', 'Lunch check-up')).toBe(false);
  });

  it('keeps ready-made stages under the new South African names', () => {
    expect(
      startingStages('licensing_center', 'Driving Licence Renewal')?.stages,
    ).toHaveLength(3);
  });
});
