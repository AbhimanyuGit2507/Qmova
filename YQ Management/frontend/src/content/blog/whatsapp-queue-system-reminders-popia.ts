import { SOURCES as S, cite } from './sources';
import type { BlogPost } from './types';

const post: BlogPost = {
  slug: 'whatsapp-queue-system-reminders-popia',
  title: 'WhatsApp queue updates and reminders: consent under POPIA',
  excerpt: 'When a clinic message is a service message and when it becomes marketing, what to ask patients, and wording you can use.',
  seoTitle: 'WhatsApp queue system and reminders: consent under POPIA | Qmova',
  seoDescription: 'A guide for South African clinics using a WhatsApp queue system: service messages against marketing, POPIA section 69, WhatsApp opt-in, and sample wording.',
  authorName: 'Qmova team',
  publishedAt: '2026-12-23',
  coverImage: '/media/industries/clinics/scene-2.webp',
  sources: [S.reminders, S.popia1, S.popia69, S.popia18, S.popia26, S.whatsappPolicy, S.whatsappOptIn, S.whatsappTemplates],
  faq: [
    {
      question: 'Do I need consent to send a patient an appointment reminder on WhatsApp?',
      answer: "WhatsApp's own rules require opt-in before a business messages someone. POPIA's section 69 is about direct marketing, which a plain reminder is not, but you still need a lawful reason to use the person's information and must tell them what you use it for. Asking at check-in covers both.",
    },
    {
      question: 'Is a message about flu vaccines marketing?',
      answer: 'If it promotes or offers a service, treat it as direct marketing under POPIA and get separate consent. A reminder for a vaccine the patient has already booked is about their own appointment.',
    },
    {
      question: 'What should a WhatsApp reminder leave out?',
      answer: 'The reason for the visit, results, diagnosis and medicine names. A reminder needs only the practice, the date, the time and how to change it.',
    },
  ],
  content: `
<p>Patients read WhatsApp, so it is a natural place for "you are third in line" or "see you tomorrow at 10:30". Two sets of rules apply: POPIA, and WhatsApp's own. This is a practical summary, not legal advice. If you are unsure, ask your information officer or an attorney.</p>

<h2>Do reminders work?</h2>
<p>There is good evidence for text messages. In a ${cite(S.reminders, 'Cochrane review of 7 trials with 5,841 people')}, attendance was 78.6% with a text reminder and 67.8% without. The trials were about SMS-style messages, not WhatsApp, so we can't promise the same number, but the idea is the same.</p>

<h2>Service message or marketing?</h2>
<p>This is the question that matters most. POPIA defines direct marketing as approaching someone ${cite(S.popia1, 'to promote or offer goods or services')}, or to ask for a donation. ${cite(S.popia69, 'Section 69')} then prohibits direct marketing by electronic message unless the person has consented, or is an existing customer and strict conditions are met.</p>
<table>
<thead><tr><th>Message</th><th>Treat it as</th></tr></thead>
<tbody>
<tr><td>"You are A-104. Two people are ahead of you."</td><td>Service</td></tr>
<tr><td>"Your appointment is tomorrow at 10:30."</td><td>Service</td></tr>
<tr><td>"We now offer skin checks. Book this week."</td><td>Marketing</td></tr>
<tr><td>"Your appointment is tomorrow. Ask about our wellness package!"</td><td>Marketing, because of the second sentence</td></tr>
</tbody>
</table>
<p>WhatsApp draws a similar line. Its templates are sorted into categories, and one that ${cite(S.whatsappTemplates, 'mixes an update with a promotion counts as marketing')}. Keep the two apart and both sets of rules become simpler.</p>

<h2>What WhatsApp asks for</h2>
<ul>
<li>You may message someone only if they gave you their number and ${cite(S.whatsappPolicy, 'agreed to hear from you')}.</li>
<li>The opt-in must ${cite(S.whatsappOptIn, 'say clearly that they are agreeing to receive messages, and name your business')}.</li>
<li>You must respect a request to stop, however it reaches you.</li>
<li>WhatsApp's policy does not allow its use for telemedicine, or for sending or asking for health information where the law restricts it. Keep it to the queue and the calendar.</li>
</ul>

<h2>What to tell patients under POPIA</h2>
<p>${cite(S.popia18, 'Section 18')} lists what people must be told when you collect their information. It includes who you are, why you want it, whether giving it is optional and what happens if they don't. Health information is ${cite(S.popia26, 'special personal information')}, so the less you put in a message, the better.</p>

<h2>Wording you can adapt</h2>
<p>On the check-in form, with an unticked box:</p>
<blockquote>Send me updates about today's visit and reminders for my appointments from [practice name] on WhatsApp. I can stop them at any time by replying STOP or telling reception.</blockquote>
<p>Separately, and never as a condition of being seen:</p>
<blockquote>[Practice name] may also send me news about its services. (Optional)</blockquote>
<p>A reminder:</p>
<blockquote>Hello Lerato, this is [practice name]. You have an appointment on Thursday 14 May at 10:30. Reply 1 to confirm or 2 to cancel.</blockquote>
<p>Notice what is missing: the doctor's speciality and the reason for the visit. Phones are shared and screens light up on tables.</p>

<h2>A short checklist</h2>
<ol>
<li>Separate boxes for service messages and marketing, neither ticked in advance.</li>
<li>Keep a record of who agreed, when, and to which wording.</li>
<li>Make sure whoever reads replies knows what to do with STOP.</li>
<li>Offer another way, such as email or a phone call, to patients who say no.</li>
<li>Check that no template mentions a condition, a result or a medicine.</li>
<li>Know which companies handle the messages on your behalf, and name them in your privacy policy.</li>
</ol>
<p>In Qmova, WhatsApp starts at the Growth plan and uses your own business number. <a href="/pricing">See the plans</a>, or <a href="/contact?topic=privacy">ask us a privacy question</a>.</p>
`,
};

export default post;
