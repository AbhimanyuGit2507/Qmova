import { SOURCES as S, cite } from './sources';
import type { BlogPost } from './types';

const post: BlogPost = {
  slug: 'queue-or-appointments-for-clinics',
  title: 'Queue or appointments? Most clinics need both',
  excerpt: 'Appointments protect the day. A walk-in line keeps the door open. The trouble starts when they are two separate lists.',
  seoTitle: 'Queue or appointments for a clinic? How to run both | Qmova',
  seoDescription: 'When a clinic should book appointments, when a walk-in queue works better, and four rules for running both in one fair list.',
  authorName: 'Qmova team',
  publishedAt: '2026-12-23',
  coverImage: '/media/industries/clinics/scene-3.webp',
  sources: [S.noShows, S.reminders, S.scopingReview],
  faq: [
    {
      question: 'Should booked patients always go before walk-ins?',
      answer: 'Not always. A common rule is that a booked patient who is on time goes next at their booked time, and walk-ins fill the gaps in order of arrival. Urgent patients are a clinical decision and come before both.',
    },
    {
      question: 'What should happen to a booked patient who arrives late?',
      answer: 'Decide it once and tell everyone. For example: up to 15 minutes late keeps the booking, after that they join the walk-in line from the time they arrive.',
    },
    {
      question: 'How many slots should a clinic keep for walk-ins?',
      answer: 'Count your walk-ins by hour for two weeks and keep about that many. There is no correct share for every practice.',
    },
  ],
  content: `
<p>Ask a room of practice managers whether to run on bookings or walk-ins and you will hear strong views on both sides. Both sides are describing real problems.</p>

<h2>What each one is good at</h2>
<table>
<thead><tr><th></th><th>Appointments</th><th>Walk-in queue</th></tr></thead>
<tbody>
<tr><td><strong>Works best for</strong></td><td>Follow-ups, long consultations, procedures, working patients</td><td>Same-day illness, short visits, areas where phoning ahead is hard</td></tr>
<tr><td><strong>Main weakness</strong></td><td>Empty slots when people do not come</td><td>Everyone arrives at opening time</td></tr>
<tr><td><strong>The patient knows</strong></td><td>The time, but not whether you are running late</td><td>Their place in line, if you show it</td></tr>
<tr><td><strong>You know</strong></td><td>Tomorrow's workload</td><td>Nothing until the door opens</td></tr>
</tbody>
</table>

<h2>The cost of a full booking sheet</h2>
<p>A booking is a promise that is sometimes broken. Across 105 studies, ${cite(S.noShows, 'an average of 23% of clinic appointments were missed')}. In the African studies, which were mostly public clinics, it was 43%. If you run only on appointments, some of the day is lost. If you overbook to make up for it, people wait on the days everyone comes.</p>
<p>Reminders help. In a ${cite(S.reminders, 'Cochrane review of 7 trials with 5,841 people')}, 78.6% attended with a text-message reminder and 67.8% without one. That still leaves gaps, and a walk-in line is the simplest way to fill them.</p>

<h2>Four rules for running both</h2>
<ol>
<li><strong>One list.</strong> Booked and walk-in patients appear together, in the order they will be seen. Two lists mean reception decides every time, and patients can see it happening.</li>
<li><strong>A rule you can say out loud.</strong> For example: "Bookings go at their time if they are here. Walk-ins go in the gaps, in the order they came." Print it and put it at the desk.</li>
<li><strong>Checked in, not only booked.</strong> A patient counts as waiting when they have arrived. Someone still in traffic should not hold up someone sitting in the room.</li>
<li><strong>Clinical need comes first.</strong> A nurse or doctor can move anyone up. Say so on the same notice, so that people who are passed know why.</li>
</ol>

<h2>How to choose your mix</h2>
<p>For two weeks, record how each patient came to you and at what hour. Then keep bookings for the hours when walk-ins are few, and leave open slots where they are many. A practice where most people walk in on a Monday morning should not have that morning fully booked.</p>
<p>A ${cite(S.scopingReview, '2024 review of South African primary care')} is a useful warning here. It found that a working appointment system spread arrivals through the day, and also that paper diaries led to overbooking and that patients did not always keep to their times. The system has to be kept up, not only announced.</p>

<h2>What to do this week</h2>
<p>Write your rule in one sentence. Give it to reception, the nurse and the doctor separately and ask each what happens when a booked patient arrives 20 minutes late. If you get three answers, fix that before buying anything.</p>
<p>When you are ready to see both in one list, <a href="/demo">the demo</a> shows a walk-in joining an active morning.</p>
`,
};

export default post;
