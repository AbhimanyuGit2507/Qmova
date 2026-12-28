# Email: alerts to teams, and news to customers

Two features that share a mail provider and nothing else. A problem with one must never stop the other, and neither may ever stop codes, tickets and reminders.

| | Alerts and reports | Email news |
|---|---|---|
| Who gets it | People who work for a business | Customers who asked for it |
| Code | `backend/src/team-alerts`, `shared/alerts.ts` | `backend/src/email-news`, `shared/marketing.ts` |
| Screens | Settings, Alerts and reports | Customers, Email news; super admin, Email |
| Sent through | The normal mail path (Amazon SES, or Brevo) | Amazon SES only, its own configuration set |
| Consent | On by role, each person changes it, a stop link per kind | Opt-in, with proof kept, one-click stop |

## Set up Amazon SES for news

News stays closed until every line under **Super admin, Email, Status** is green. The business side already works before that: people can join and emails can be written.

1. **Production access.** SES console, Account dashboard, Request production access. In the test mode Amazon only delivers to confirmed addresses.
2. **Domain.** Add the domain of the sending address as an identity, in the same region as `AWS_REGION`, and put the DKIM records in the DNS. Add an SPF and a DMARC record as well.
3. **Topic.** Create a standard SNS topic in the same region. Allow `ses.amazonaws.com` to publish to it. Add an HTTPS subscription to `https://<api host>/notifications/webhooks/ses-sns`; the server confirms it by itself.
4. **Environment.** See below. Restart the backend.
5. **Set-up button.** Press **Set up the channel for news**. It creates the configuration set with reputation metrics, a block on addresses that bounced or complained, and the event destination.
6. **Account-level suppression.** In SES, Suppression list, Account-level settings, choose bounces only. With complaints in it, someone who marks news as spam would no longer get their sign-in codes and tickets either.
7. **Try it.** Write an email under **News from Qmova**, press **Send me an example**, and use the Amazon mailbox simulator (`bounce@simulator.amazonses.com`, `complaint@simulator.amazonses.com`) to see that a bounce and a complaint arrive.

The key needs these permissions: `ses:SendEmail`, `ses:GetAccount`, `ses:GetEmailIdentity`, `ses:CreateConfigurationSet`, `ses:GetConfigurationSetEventDestinations`, `ses:CreateConfigurationSetEventDestination` and `ses:UpdateConfigurationSetEventDestination`.

| Variable | Meaning |
|---|---|
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` | Shared with all other mail |
| `SES_SNS_TOPIC_ARNS` | Topics we believe, separated by commas. Others are refused |
| `SES_MARKETING_FROM_EMAIL` | Sender for news. Left out: `news@` the domain of the normal sender |
| `SES_MARKETING_CONFIG_SET` | Name of the configuration set. Left out: `qmova-marketing` |

## Rules the code keeps

- **One person, one email.** Each delivery is claimed in the database before it is sent. When it is unclear whether Amazon took it, it is not sent again.
- **Room for the rest.** News uses a set share of the daily limit (70% to begin with) and half the speed.
- **Stopping wins.** Whoever stopped cannot be added back by the business or by a file, only by themselves. An erased customer leaves only the fact that the address said stop.
- **Paused by itself.** A business is paused when too many addresses bounce or people complain; everybody is paused when that happens across the platform. A complaint about news blocks news, not codes and tickets.
- **A look first.** The first email of a trial business, and emails to big imported lists, wait for approval.
- **Alerts once.** Each alert has a key per person, so several servers cannot send it twice. Alerts close together become one email; a long wait is never held up by other alerts.

## Before opening it to everybody

South African law (POPIA, section 69) asks for a yes before direct marketing by email, the name of the sender and a free way to stop. The code covers these. Have a lawyer check the wording and whether the national opt-out registry applies to you.
