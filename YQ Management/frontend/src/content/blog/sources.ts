import type { BlogSource } from './types';

export const SOURCES = {
  waitingTimes: {
    title: 'Karat et al., Waiting times, patient flow, and occupancy density in South African primary health care clinics: implications for infection prevention and control (2021 preprint)',
    url: 'https://researchonline.lshtm.ac.uk/id/eprint/4661840',
  },
  waitingPolicy: {
    title: 'National Department of Health, National Policy on Management of Patient Waiting Time in Out Patient Departments (November 2015)',
    url: 'https://knowledgehub.health.gov.za/system/files/elibdownloads/2019-07/Patient%2520Waiting%2520time%2520Policy%252014%2520November%25202016%2520PDF.pdf',
  },
  scopingReview: {
    title: 'Mapping evidence on the factors contributing to long waiting times and interventions to reduce waiting times within primary health care facilities in South Africa: a scoping review (PLOS ONE, 2024)',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11338458/',
  },
  waitPsychology: {
    title: 'Chu et al., The psychology of the wait time experience (BMC Health Services Research, 2019)',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6615172',
  },
  waitingRoomPrivacy: {
    title: 'Confidentiality in the waiting room: an observational study in general practice (British Journal of General Practice, 2007)',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2078190',
  },
  noShows: {
    title: 'Dantas et al., No-shows in appointment scheduling: a systematic literature review (Health Policy, 2018)',
    url: 'https://pubmed.ncbi.nlm.nih.gov/29482948/',
  },
  reminders: {
    title: 'Mobile phone messaging reminders for attendance at healthcare appointments (Cochrane review, 2013)',
    url: 'https://pubmed.ncbi.nlm.nih.gov/24310741/',
  },
  popia1: { title: 'POPIA section 1: definitions', url: 'https://popia.co.za/section-1-definitions/' },
  popia18: {
    title: 'POPIA section 18: what to tell people when you collect their information',
    url: 'https://popia.co.za/section-18-notification-to-data-subject-when-collecting-personal-information/',
  },
  popia26: {
    title: 'POPIA section 26: special personal information',
    url: 'https://popia.co.za/section-26-prohibition-on-processing-of-special-personal-information/',
  },
  popia69: {
    title: 'POPIA section 69: direct marketing by electronic communication',
    url: 'https://popia.co.za/section-69-direct-marketing-by-means-of-unsolicited-electronic-communications/',
  },
  whatsappPolicy: { title: 'WhatsApp Business Messaging Policy', url: 'https://whatsappbusiness.com/policy/' },
  whatsappOptIn: {
    title: 'WhatsApp Business Platform: getting opt-in',
    url: 'https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in',
  },
  whatsappTemplates: {
    title: 'WhatsApp Business Platform: template categories',
    url: 'https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization',
  },
  mpsConfidentiality: {
    title: 'Medical Protection South Africa: confidentiality, general principles',
    url: 'https://www.medicalprotection.org/southafrica/casebook-and-resources/factsheets/factsheets/sa-confidentiality-general-principles',
  },
} satisfies Record<string, BlogSource>;

/** An inline link to a source, for use inside a post's HTML. */
export const cite = (source: BlogSource, text: string) => `<a href="${source.url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
