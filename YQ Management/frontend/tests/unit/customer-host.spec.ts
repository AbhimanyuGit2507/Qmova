import { test, expect } from '@playwright/test';
import { customerRobotsTxt } from '../../src/config/site-routes';
import { isCustomerHost, isOwnAddress, visitedHost } from '../../src/lib/customer-host';

test('an address a business owns is told apart from ours', () => {
  for (const host of ['book.clinic.example', 'clinic.co.za', 'notqmova.com']) {
    expect(isOwnAddress(host), host).toBe(true);
    expect(isCustomerHost(host), host).toBe(true);
  }
  // Our own servers reach the app by name or number: never treat those as a business.
  for (const host of ['qmova.yqbuddy.com', 'acme.qmova.yqbuddy.com', 'localhost', 'acme.localhost', 'frontend', '10.0.0.4', 'x.vercel.app', '']) {
    expect(isOwnAddress(host), host).toBe(false);
  }
});

test('customer pages also live on the name of a business in front of ours', () => {
  expect(isCustomerHost('acme.qmova.yqbuddy.com')).toBe(true);
  for (const host of ['qmova.yqbuddy.com', 'www.qmova.yqbuddy.com', 'api.qmova.yqbuddy.com', 'localhost']) {
    expect(isCustomerHost(host), host).toBe(false);
  }
});

test('the visited host comes from the first proxy', () => {
  expect(visitedHost({ forwarded: 'Book.Clinic.example:443, inner', host: 'frontend:3001' })).toBe('book.clinic.example');
  expect(visitedHost({ host: 'localhost:3001' })).toBe('localhost');
});

test('search engines find nothing of ours on the address of a business', () => {
  expect(customerRobotsTxt).not.toMatch(/qmova|sitemap/i);
  expect(customerRobotsTxt).toContain('Disallow: /status/');
});
