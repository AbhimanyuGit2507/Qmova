import { SOURCES as S, cite } from './sources';
import type { BlogPost } from './types';

const post: BlogPost = {
  slug: 'reduce-waiting-room-crowding',
  title: 'Seven ways to make a clinic waiting room less crowded',
  excerpt: 'Most crowding comes from people arriving together and staying because they are afraid to lose their place. Both can be changed without a bigger room.',
  seoTitle: 'Patient queue system: 7 ways to cut waiting-room crowding | Qmova',
  seoDescription: 'Practical steps for South African clinics to reduce waiting-room crowding: spread arrivals, let patients wait elsewhere, and use a patient queue system well.',
  authorName: 'Qmova team',
  publishedAt: '2026-12-23',
  coverImage: '/media/industries/clinics/scene-2.webp',
  sources: [S.waitingTimes, S.waitingPolicy, S.scopingReview, S.noShows, S.waitPsychology],
  faq: [
    {
      question: 'What is a patient queue system?',
      answer: 'A patient queue system records everyone who is waiting, in order, and calls them when it is their turn. When it also shows patients their place on their phone, they do not have to stand in the room to keep it.',
    },
    {
      question: 'How long should patients wait at a public clinic in South Africa?',
      answer: 'The national waiting-time policy sets a standard of two hours waiting, within about three hours in total, for primary health care facilities. Private practices set their own standard.',
    },
    {
      question: 'Does an appointment system reduce waiting?',
      answer: 'It can spread arrivals more evenly, which reduces crowding. It works only if booking times are realistic and patients trust that arriving early will not get them seen sooner.',
    },
  ],
  content: `
<p>A crowded waiting room is not only about how many patients you see. It is about how many are in the room at once, and how long each stays. Seeing the same forty people can fill the room or leave it half empty.</p>
<p>In ${cite(S.waitingTimes, 'a study of 11 public clinics')} in KwaZulu-Natal and the Western Cape, some waiting rooms reached about two people per square metre at busy times. The same study found that people who arrived later in the day tended to have shorter visits. That points to the first fix.</p>

<h2>1. Find your peak before you change anything</h2>
<p>Count the people in the room every half hour for three days. Most practices find one or two peaks, not an all-day crowd. Everything below works better when you aim it at those hours.</p>

<h2>2. Give people a reason not to come at opening time</h2>
<p>Patients come early when early is the only way to be seen. A ${cite(S.scopingReview, '2024 review of South African studies')} found that public transport also pushes people to arrive very early, and that a working appointment system spread arrivals more evenly. Offer late-morning and afternoon times, and keep them: if someone booked for 11:00 waits behind everyone who came at 07:00, next time they will come at 07:00 too.</p>

<h2>3. Split the short visits from the long ones</h2>
<p>A repeat script, a blood-pressure check and a first consultation should not stand in one line. Give the quick ones their own list and, if you can, their own person for the busiest two hours.</p>

<h2>4. Let people wait somewhere else</h2>
<p>People stay in the room because leaving means losing their place. If they can see that place on their phone, they can sit in the car or outside. This is the part a <a href="/for/clinics">patient queue system</a> does well. Two things make it work: tell them when to come back before their turn, not at it, and have a rule for someone who misses the call, such as holding their place for the next two patients.</p>

<h2>5. Say how long, even when the answer is long</h2>
<p>In ${cite(S.waitPsychology, 'interviews with patients at two US clinics')}, being told about a delay, getting an apology and having something to do with the time all changed how people felt about waiting. "Dr Naidoo is running 40 minutes behind because of an emergency" is better than silence, and it lets people decide whether to step out.</p>

<h2>6. Fill the slots people miss</h2>
<p>Across 105 studies, ${cite(S.noShows, 'the average no-show rate was 23%')}, and 43% in the African studies, most of them in public clinics. Practices often overbook to cover for it, and on the days everyone comes, the room fills. Reminders and an easy way to cancel are kinder than overbooking. We cover them in <a href="/blog/whatsapp-queue-system-reminders-popia">WhatsApp reminders and consent</a>.</p>

<h2>7. Move the lines, not only the chairs</h2>
<p>Look at where people stand: the reception window, the dispensary, the payment desk. Each is a queue without a list. If one step feeds another, the patient should already be on the next list when they get there.</p>

<h2>What good looks like</h2>
<p>For public primary health care, ${cite(S.waitingPolicy, 'the national waiting-time policy')} sets a standard of two hours waiting, within about three hours in the facility. A private practice can aim lower. Choose one number you can measure every week, such as the most people in the room at 10:00, and put it on the staff-room wall.</p>
<p>Start with steps 1 and 5. They cost nothing and you can do them tomorrow.</p>
`,
};

export default post;
