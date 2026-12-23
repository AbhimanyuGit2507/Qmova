import {
  renderBaseEmailLayout,
  type BaseEmailLayoutOptions,
} from '../templates/email-base.template';

it('links "Powered by" to the live site, not an unregistered domain', () => {
  process.env.FRONTEND_URL = 'https://app.example.test/';
  const html = renderBaseEmailLayout({
    title: 'Hi',
    contentHtml: '<p>Hi</p>',
    brand: { displayName: 'Shop' },
  } as unknown as BaseEmailLayoutOptions);
  expect(html).toContain('href="https://app.example.test"');
  expect(html).not.toContain('${');
  expect(html).not.toContain('qmova.com');
});
