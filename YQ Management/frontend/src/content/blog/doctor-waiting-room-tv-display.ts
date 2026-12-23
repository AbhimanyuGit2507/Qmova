import { SOURCES as S, cite } from './sources';
import type { BlogPost } from './types';

const post: BlogPost = {
  slug: 'doctor-waiting-room-tv-display',
  title: 'Setting up a waiting-room TV and QR check-in for a doctor’s practice',
  excerpt: 'A TV you already own, a printed code at the door and an hour before opening. Here is the order to do it in, and what to leave off the screen.',
  seoTitle: 'Doctor waiting room TV display and QR check-in: set-up guide | Qmova',
  seoDescription: 'How to set up a doctor waiting room TV display and QR check-in: the equipment, the wording on the poster, patient privacy and a test before you open.',
  authorName: 'Qmova team',
  publishedAt: '2026-12-23',
  coverImage: '/media/industries/clinics/scene-1.webp',
  sources: [S.waitingRoomPrivacy, S.mpsConfidentiality, S.popia18, S.popia26],
  faq: [
    {
      question: 'Can any TV be used as a waiting-room display?',
      answer: 'Any TV with a working web browser can show a browser-based board. An older TV works too if you connect a small computer or streaming stick that has a browser. Test it for a full morning, because some TVs go to sleep.',
    },
    {
      question: 'Should patient names appear on the waiting-room screen?',
      answer: 'Ticket numbers are the safer choice for a medical practice. A name on a wall tells everyone in the room who is seeing that doctor.',
    },
    {
      question: 'Do patients need an app to check in with a QR code?',
      answer: 'They should not. The phone camera opens a web page where the patient gives their name and chooses the service.',
    },
  ],
  content: `
<p>A screen on the wall and a code at the door change two moments: how a patient joins the line, and how they are called. You can set up both in about an hour with things most practices already have.</p>

<h2>What you need</h2>
<ul>
<li>A TV with a web browser, or any TV with a small computer or streaming stick that has one</li>
<li>Wi-Fi that reaches the TV and the waiting room</li>
<li>One printed A4 page with a QR code, and a second for the reception counter</li>
<li>The computer reception already uses</li>
</ul>

<h2>Decide what the screen shows</h2>
<p>Do this first, because it is the part you cannot take back. A name on the wall tells everyone in the room who is seeing that doctor, and health information is ${cite(S.popia26, 'special personal information under POPIA')}.</p>
<p>Waiting rooms leak more than people expect. In ${cite(S.waitingRoomPrivacy, 'an observational study of 13 general practices')}, researchers recorded 44 occasions in 26 hours when information that could identify a patient was overheard. Calling out full names was one of the habits linked to it. Medical Protection's South African guidance also asks doctors to ${cite(S.mpsConfidentiality, 'avoid unintentional disclosure')}.</p>
<p>For a medical practice we suggest:</p>
<ul>
<li>Ticket number and room only: "A-104, Room 2"</li>
<li>No reason for the visit, and no department name if the department itself says something private</li>
<li>If patients find numbers hard to follow, initials, and never the full name by default</li>
</ul>

<h2>Set up the TV</h2>
<ol>
<li>Open the board's web address in the TV browser and bookmark it.</li>
<li>Turn off the TV's sleep timer, screen saver and automatic updates during opening hours.</li>
<li>Sit in the worst seat in the room. If you can't read the number, move the TV or make the text larger.</li>
<li>Test the sound with people talking. A chime gets attention. A spoken number helps people who are reading, or who cannot see the screen well.</li>
<li>Turn the TV off and on again. Whoever opens in the morning should be able to get the board back without help.</li>
</ol>

<h2>Print the QR code</h2>
<p>The poster needs one instruction, not a paragraph. For example:</p>
<blockquote>Seeing the doctor today? Point your phone's camera here to join the line. No phone? Tell us at the desk.</blockquote>
<p>Put it at eye level beside the door, where people naturally stop, and not on glass with the sun behind it. Print it large enough to scan from a step away, then try it with an older phone. Add a line saying what you collect and where to read more: ${cite(S.popia18, 'section 18 of POPIA')} says people must be told why their information is being collected and by whom.</p>

<h2>Plan for people without a phone</h2>
<p>Reception adds them to the same list and tells them their number. Write it on a slip if they would like one. They are called on the same screen, in the same order. If the phone route is quicker or fairer than the desk route, patients will notice.</p>

<h2>Test it before you open</h2>
<ol>
<li>Join with your own phone.</li>
<li>Have a colleague join at the desk.</li>
<li>Call both, and check that the TV, the phone and the desk agree.</li>
<li>Switch off the Wi-Fi and see what each screen does. Decide who writes the paper list if that happens at 10:00.</li>
</ol>
<p>You can practise the calling part now: <a href="/demo">our demo</a> puts a phone, a desk and a TV on one page. The set-up for your own practice starts on the <a href="/for/clinics">clinics page</a>.</p>
`,
};

export default post;
