import { SOURCES as S, cite } from './sources';
import type { BlogPost } from './types';

const post: BlogPost = {
  slug: 'clinic-queue-management-system',
  title: 'How to choose a clinic queue management system',
  excerpt: 'What to ask before you pay for one: how patients join, what the screen shows, what happens when the internet drops, and what it will not do.',
  seoTitle: 'Clinic queue management system: how to choose one | Qmova',
  seoDescription: 'A plain guide for South African practices choosing a clinic queue management system: the questions to ask, a one-week test, and the warning signs.',
  authorName: 'Qmova team',
  publishedAt: '2026-12-23',
  coverImage: '/media/industries/clinics/scene-1.webp',
  sources: [S.waitingTimes, S.scopingReview, S.waitPsychology, S.popia26, S.popia18],
  faq: [
    {
      question: 'What is a clinic queue management system?',
      answer: 'It is software that keeps one ordered list of the people waiting, booked and walk-in, and tells patients and staff who is next and where to go. It is not a patient record system.',
    },
    {
      question: 'Does a clinic need to buy a ticket kiosk?',
      answer: 'No. A printed QR code, a computer at reception and a TV with a browser are enough for most practices. A tablet at the door can do the job of a kiosk.',
    },
    {
      question: 'Can patients without a smartphone use it?',
      answer: 'They should be able to. Reception adds them by name, and they are called on the waiting-room screen. If a system cannot do this, it does not suit a clinic.',
    },
  ],
  content: `
<p>A clinic queue management system does one job: it keeps a single, fair list of who is waiting and tells everyone where they stand. This guide is for a practice manager or doctor comparing options. We make one of these products, so treat this as informed but not neutral, and use the questions on any supplier, including us.</p>

<h2>Start with the problem you have</h2>
<p>Long waits rarely have one cause. A ${cite(S.scopingReview, '2024 review of South African primary care studies')} grouped the causes into three: patients (early arrivals and missed booking times), staff (shortages, workload, late starts) and administration (paper diaries that lead to overbooking, lost folders, poor queuing and signage).</p>
<p>Software can help with the third group and part of the first. It cannot add a doctor. Before you buy anything, write down for three ordinary days when each patient arrived, when they were seen and when they left. You will need those numbers to know whether anything improved.</p>
<p>For a sense of scale, ${cite(S.waitingTimes, 'a study that tracked patients at 11 public clinics')} in KwaZulu-Natal and the Western Cape found a median visit of 2 hours 36 minutes. Your practice may be nothing like that, which is the reason to measure it.</p>

<h2>Eight questions to ask</h2>
<ol>
<li><strong>Do booked and walk-in patients share one list?</strong> If bookings live in one system and walk-ins in another, reception is still doing the merging by hand.</li>
<li><strong>How does someone without a smartphone join?</strong> Ask to see it done, and count the taps.</li>
<li><strong>Can a visit have several steps?</strong> A nurse, a doctor and a dispensary are three lines, not one. The patient should move between them without joining again.</li>
<li><strong>What does the waiting-room screen show?</strong> You should be able to show ticket numbers only.</li>
<li><strong>How is the waiting time worked out?</strong> An estimate should come from your own recent visits. Ask what it shows on the first day, when there are none.</li>
<li><strong>What happens when the internet or power goes?</strong> Most systems need a connection. A good answer describes a paper fallback you can start in a minute.</li>
<li><strong>Which data is stored, where, and who else handles it?</strong> Health information is ${cite(S.popia26, 'special personal information under POPIA')}, with stricter rules. Even the name of the clinic someone is waiting at can say something about their health.</li>
<li><strong>What is the full monthly price?</strong> Ask about message charges, extra branches, extra staff and daily visit limits, and what happens on the day you pass a limit.</li>
</ol>

<h2>What it should not claim</h2>
<ul>
<li><strong>That it triages patients.</strong> A queue puts people in the order you set. Deciding who is most unwell is a clinical decision.</li>
<li><strong>That it replaces your practice software.</strong> Records, prescriptions, billing and medical-aid claims are a different job. Ask exactly what connects and what does not.</li>
<li><strong>That it will cut waiting by a set percentage.</strong> Nobody can promise that without knowing your staffing and your day.</li>
</ul>

<h2>Test it for one week</h2>
<ol>
<li>Choose one doctor or one service, not the whole practice.</li>
<li>Put the code at the door and the list on the reception computer.</li>
<li>Keep your paper sheet running beside it for the first two days.</li>
<li>Write down the same three times as before: arrived, seen, left.</li>
<li>At the end, ask reception two things: what took longer, and what they stopped being asked.</li>
</ol>
<p>The second answer matters as much as the minutes. ${cite(S.waitPsychology, 'Interviews with patients at two US clinics')} found that telling people about a delay, and apologising for it, changes how they feel about the same wait.</p>

<h2>Before you switch on</h2>
<p>Tell patients what you collect and why. ${cite(S.popia18, 'Section 18 of POPIA')} lists what they must be told, including who is collecting the information and whether giving it is optional. A short notice beside the QR code, linked to your privacy policy, is a practical place to do it.</p>
<p>If you want to see the idea working first, <a href="/demo">try our demo</a>. It has a phone, a front desk and a TV on one page and needs no sign-up. <a href="/pricing">Our prices and limits</a> are public.</p>
`,
};

export default post;
