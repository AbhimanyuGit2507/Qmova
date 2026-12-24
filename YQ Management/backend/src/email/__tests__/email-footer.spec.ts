import { renderBaseEmailLayout } from '../templates/email-base.template';

it('links "Powered by" to the live site, not an unregistered domain', () => {
  process.env.FRONTEND_URL = 'https://app.example.test/';
  const html = renderBaseEmailLayout({
    title: 'Hi',
    preheader: 'Hi',
    bodyHtml: '<p>Hi</p>',
    brand: { displayName: 'Shop', brandColor: '#1571FF' },
  });
  expect(html).toContain('href="https://app.example.test"');
  expect(html).not.toContain('${');
  expect(html).not.toContain('qmova.com');
});
