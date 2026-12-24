import { EmailService } from '../email.service';

/** What Qmova writes to the people who use it. */
describe('emails about a Qmova account', () => {
  const sent: {
    to: string | string[];
    subject: string;
    htmlContent: string;
    textContent?: string;
  }[] = [];
  const service = new EmailService();
  beforeEach(() => {
    sent.length = 0;
    jest.spyOn(service, 'sendViaSes').mockImplementation((mail: never) => {
      sent.push(mail);
      return Promise.resolve({ success: true } as never);
    });
  });

  it('sends the owner of a trial to the page where they choose a plan', async () => {
    await service.sendTrialExpiringEmail('o@x.test', 1, 'Zanele & Co');
    expect(sent[0].subject).toBe('Your free trial ends tomorrow');
    expect(sent[0].htmlContent).toContain('/dashboard/settings/billing"');
    expect(sent[0].htmlContent).toContain('Zanele &amp; Co');
    expect(sent[0].textContent).toContain('/dashboard/settings/billing');
  });

  it('never leaves a placeholder or raw HTML from what people typed', async () => {
    const name = '<img src=x>';
    await service.sendTeamInviteEmail('a@x.test', 'C1', name, name, 'STAFF');
    await service.sendStaffInvitation(
      'a@x.test',
      name,
      'MANAGER',
      'https://q.test/join',
      'C2',
    );
    await service.sendWelcomeEmail('a@x.test', name);
    await service.sendInvitationExpiredNotification(
      'a@x.test',
      'b@x.test',
      name,
    );
    expect(sent).toHaveLength(4);
    for (const mail of sent) {
      expect(mail.htmlContent).not.toContain('<img src=x>');
      expect(mail.htmlContent + mail.textContent).not.toMatch(/\{\{|undefined/);
    }
    expect(sent[1].htmlContent).toContain('href="https://q.test/join"');
  });

  it('says when a cancelled plan really stops', async () => {
    await service.sendSubscriptionCancelledEmail('o@x.test', 'Pro', {
      until: new Date('2027-01-15T10:00:00Z'),
    });
    await service.sendSubscriptionCancelledEmail('o@x.test', 'Pro');
    expect(sent[0].textContent).toContain('until 15 January 2027');
    expect(sent[1].textContent).toContain('It has ended today');
  });

  it('gives the time of a sign-in at the branch', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-24T18:30:00Z') });
    await service.sendLoginNotification('o@x.test', 'Africa/Johannesburg');
    await service.sendLoginNotification('o@x.test');
    jest.useRealTimers();
    expect(sent[0].textContent).toContain('20:30');
    expect(sent[1].textContent).toContain('18:30 (UTC)');
  });
});
