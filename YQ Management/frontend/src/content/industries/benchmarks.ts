import type { Benchmark } from "./types";

/*
 * Published figures that may appear on the site. Each is phrased as what the
 * study found, with its limit, and links to its source. Do not add a figure
 * here without opening the source and checking the number and its wording.
 */
export const B = {
  clinicNoShow: {
    text: "Across 105 studies, the average no-show rate for clinic appointments was 23%, and 43% in the African studies, which were mostly public clinics.",
    source: "Dantas et al., Health Policy",
    url: "https://pubmed.ncbi.nlm.nih.gov/29482948/",
    year: 2018,
  },
  textReminders: {
    text: "In a review of 7 trials with 5,841 people, attendance was 78.6% with a text-message reminder and 67.8% without. That evidence is for text messages, not WhatsApp.",
    source: "Cochrane review",
    url: "https://pubmed.ncbi.nlm.nih.gov/24310741/",
    year: 2013,
  },
  salonNoShow: {
    text: "On one booking platform, 3.8% of 3 million+ salon appointments from May to August were no-shows; for barbershops it was 21.16%.",
    source: "Professional Beauty, reporting Fresha data",
    url: "https://professionalbeauty.co.uk/beauty-pros-lost-26m-to-no-shows-this-summer",
    year: 2024,
  },
  restaurantDeposit: {
    text: "Across 3.77 million reservations on one platform, 0.80% were no-shows where payment was required against 2.47% where it was not. That is an association, not proof of cause.",
    source: "Resos No-Show Index",
    url: "https://resos.com/restaurant-no-show-rate/",
    year: 2026,
  },
  dinersWait: {
    text: "81% of 850 US diners said they will wait 30 minutes or less for a table without a booking, and 39% said a no-show fee makes them less likely to book.",
    source: "Toast diner survey",
    url: "https://pos.toasttab.com/blog/data/restaurant-wait-times-and-reservations-data",
    year: 2026,
  },
  eventNoShow: {
    text: "Across 860+ events on one platform, a median of about 28% of registrants did not attend free events, against about 17% at paid events.",
    source: "PheedLoop Event Data Lab",
    url: "https://pheedloop.com/blog/event-data-lab-report-06",
    year: 2026,
  },
  preferAppointment: {
    text: "In a survey of US consumers, 65% said they prefer an appointment to waiting in line.",
    source: "Waitwhile consumer survey",
    url: "https://waitwhile.com/resources/state-of-waiting-in-line-consumer-survey-report-2025/",
    year: 2025,
  },
  leftLine: {
    text: "3 in 5 of 1,000 US consumers had left a line before their turn, and 54% said they would wait longer in a virtual queue.",
    source: "Waitwhile consumer survey",
    url: "https://waitwhile.com/blog/consumer-survey-waiting-in-line-2024/",
    year: 2024,
  },
  serviceText: {
    text: "68% of US dealer-service customers said they want service updates by text; 16% preferred a phone call.",
    source: "J.D. Power Customer Service Index",
    url: "https://www.jdpower.com/business/press-releases/2024-us-customer-service-index-csi-study",
    year: 2024,
  },
  branchAbandon: {
    text: "In retail banking research, over 50% of branch customers abandon a line if forced to wait longer than 10 minutes, and 17% drop off within 3 minutes.",
    source: "Verint branch queue survey",
    url: "https://www.verint.com/",
    year: 2024,
  },
  localReviews: {
    text: "97% of consumers read online reviews for local businesses, 47% will not use a business with fewer than 20 reviews, and 31% expect at least 4.5 stars.",
    source: "BrightLocal Local Consumer Review Survey",
    url: "https://www.brightlocal.com/research/local-consumer-review-survey/",
    year: 2026,
  },
  reviewReplies: {
    text: "88% of consumers say they would use a business that replies to all reviews, compared with 47% if a business ignores them.",
    source: "BrightLocal Local Consumer Review Survey",
    url: "https://www.brightlocal.com/research/local-consumer-review-survey/",
    year: 2026,
  },
  legacyKiosks: {
    text: "Proprietary floor-standing ticket kiosks commonly cost $2,000–$6,000+ per unit with 4–8 week on-site rollouts, versus standard tablets and smart TVs you already own.",
    source: "Queue-management hardware market ranges",
    url: "https://linemarshal.com/",
    year: 2025,
  },
} satisfies Record<string, Benchmark>;
