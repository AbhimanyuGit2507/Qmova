import { z } from 'zod';
import { PrismaService } from '../../prisma/prisma.service';
import { OnboardingService } from '../../onboarding/onboarding.service';

// ── ZOD SCHEMAS FOR ONBOARDING TOOLS ───────────────────────────────────────

export const MatchIndustryTemplateSchema = z.object({
  businessDescription: z
    .string()
    .describe('Natural language description of the business'),
  industryHint: z
    .string()
    .optional()
    .describe('Optional hint e.g. healthcare, food, event, salon'),
});

export const ParseMultimodalAssetSchema = z.object({
  fileBase64: z
    .string()
    .optional()
    .describe('Base64 data of menu or price flyer image/PDF'),
  mimeType: z
    .string()
    .optional()
    .describe('Mime type e.g. image/jpeg, image/png, application/pdf'),
  textContent: z
    .string()
    .optional()
    .describe('Extracted OCR text if already parsed'),
});

export const UpsertOnboardingDraftSchema = z.object({
  locations: z.array(
    z.object({
      name: z.string(),
      address: z.string().optional(),
      timezone: z.string().default('Africa/Johannesburg'),
      services: z.array(
        z.object({
          name: z.string(),
          expectedDuration: z.number().default(15),
          basePrice: z.number().nullable().optional(),
          paymentMode: z.string().default('NONE'),
          catalogItems: z
            .array(
              z.object({
                name: z.string(),
                category: z.string().default('General'),
                price: z.number(),
              }),
            )
            .optional(),
        }),
      ),
    }),
  ),
  operatingMode: z.string().default('QUEUE_AND_APPOINTMENT'),
  blueprintKey: z.string().optional(),
});

export const ValidateQualityGateSchema = z.object({
  draft: UpsertOnboardingDraftSchema,
});

export const CommitOnboardingWorkspaceSchema = z.object({
  planId: z.string().optional(),
});

// ── ONBOARDING TOOLS IMPLEMENTATION ────────────────────────────────────────

export class OnboardingTools {
  constructor(
    private readonly prisma: PrismaService,
    private readonly onboardingService: OnboardingService,
  ) {}

  async matchIndustryTemplate(
    args: z.infer<typeof MatchIndustryTemplateSchema>,
  ) {
    const desc = (
      args.businessDescription +
      ' ' +
      (args.industryHint || '')
    ).toLowerCase();

    if (
      desc.includes('clinic') ||
      desc.includes('doctor') ||
      desc.includes('dentist') ||
      desc.includes('medical') ||
      desc.includes('health')
    ) {
      return {
        matchedTemplate: 'HEALTHCARE_MULTI_STAGE',
        name: 'Healthcare & Specialized Clinic',
        confidence: 0.94,
        confidenceReason:
          "Detected healthcare keywords: 'clinic', 'doctor', 'medical'",
        autoConfiguredDefaults: {
          allowAppointments: true,
          allowProviderSelection: true,
          timeSlotLengthMins: 20,
          requiresManualCheckIn: true,
          recommendedQuestions: [
            'Date of Birth',
            'National ID / Passport',
            'Medical Aid Scheme',
          ],
          journeyStages: [
            { name: 'Reception Check-in', order: 1, type: 'CHECKPOINT' },
            { name: 'Triage / Vitals', order: 2, type: 'SERVICE' },
            { name: 'Doctor Consultation', order: 3, type: 'SERVICE' },
            { name: 'Pharmacy & Checkout', order: 4, type: 'COLLECTION' },
          ],
        },
        skippedModules: ['Food & Drink Catalog'],
        suggestedNextQuestions: [
          'How many doctors or treatment rooms operate at this facility?',
          'What is the standard consultation fee or deposit?',
        ],
      };
    } else if (
      desc.includes('burger') ||
      desc.includes('food') ||
      desc.includes('restaurant') ||
      desc.includes('cafe') ||
      desc.includes('fries') ||
      desc.includes('takeaway')
    ) {
      return {
        matchedTemplate: 'FOOD_QSR_CATALOG',
        name: 'Food, Cafe & Fast Casual (QSR)',
        confidence: 0.96,
        confidenceReason:
          "Detected food service keywords: 'burger', 'food', 'restaurant', 'cafe'",
        autoConfiguredDefaults: {
          enableCatalog: true,
          allowOfflinePayment: true,
          paymentMode: 'BOTH',
          journeyStages: [
            { name: 'Order Received', order: 1, type: 'CHECKPOINT' },
            { name: 'Kitchen Preparation', order: 2, type: 'SERVICE' },
            { name: 'Ready for Counter Pickup', order: 3, type: 'COLLECTION' },
          ],
        },
        skippedModules: ['Provider Selection', 'Medical Booking Questions'],
        suggestedNextQuestions: [
          'Drop a photo or PDF of your menu to automatically extract all food items and prices!',
          'What is your average kitchen prep time per order?',
        ],
      };
    } else if (
      desc.includes('event') ||
      desc.includes('venue') ||
      desc.includes('stadium') ||
      desc.includes('ticket')
    ) {
      return {
        matchedTemplate: 'EVENT_CHECKIN_TICKETING',
        name: 'Events, Gates & Venue Ticketing',
        confidence: 0.91,
        confidenceReason: "Detected venue keywords: 'event', 'venue', 'ticket'",
        autoConfiguredDefaults: {
          requireManualCheckIn: true,
          paymentMode: 'ONLINE_ONLY',
          journeyStages: [
            { name: 'Ticket Issued', order: 1, type: 'NOTIFICATION' },
            { name: 'Turnstile / Gate QR Scan', order: 2, type: 'CHECKPOINT' },
            { name: 'Zone Access Granted', order: 3, type: 'SERVICE' },
          ],
        },
        skippedModules: [
          'Weekly Recurring Operating Hours',
          'Staff Provider Selection',
        ],
        suggestedNextQuestions: [
          'What are the event dates and doors-open times?',
          'What is the ticket price and maximum venue capacity?',
        ],
      };
    } else {
      return {
        matchedTemplate: 'SERVICE_APPOINTMENT_PRO',
        name: 'Professional Services & Appointments',
        confidence: 0.88,
        confidenceReason: 'General appointment and queueing pattern matched',
        autoConfiguredDefaults: {
          allowAppointments: true,
          allowProviderSelection: true,
          timeSlotLengthMins: 30,
          journeyStages: [
            { name: 'Client Arrival', order: 1, type: 'CHECKPOINT' },
            { name: 'Service in Progress', order: 2, type: 'SERVICE' },
            { name: 'Completion & Receipt', order: 3, type: 'COLLECTION' },
          ],
        },
        skippedModules: [],
        suggestedNextQuestions: [
          'What core services do you offer and what are their typical prices?',
          'What are your weekly operating days and hours?',
        ],
      };
    }
  }

  async validateQualityGate(args: z.infer<typeof ValidateQualityGateSchema>) {
    const { draft } = args;
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!draft.locations || draft.locations.length === 0) {
      errors.push('At least one location is required.');
    } else {
      for (const loc of draft.locations) {
        if (!loc.name || loc.name.trim().length < 2) {
          errors.push('Location name must be at least 2 characters.');
        }
        if (!loc.services || loc.services.length === 0) {
          errors.push(`Location "${loc.name}" has no services configured.`);
        } else {
          for (const svc of loc.services) {
            if (!svc.name || svc.name.trim().length < 2) {
              errors.push('Service name must be at least 2 characters.');
            }
            if (
              svc.basePrice !== null &&
              svc.basePrice !== undefined &&
              svc.basePrice < 0
            ) {
              errors.push(
                `Service "${svc.name}" cannot have a negative price.`,
              );
            }
          }
        }
      }
    }

    const passed = errors.length === 0;

    return {
      passed,
      canLaunch: passed,
      readyToLaunch: passed,
      errors,
      warnings,
      checklist: {
        hasLocation: (draft.locations?.length || 0) > 0,
        hasServices: draft.locations?.every(
          (l) => (l.services?.length || 0) > 0,
        ),
        pricesValid: draft.locations?.every((l) =>
          l.services?.every(
            (s) =>
              s.basePrice === null ||
              s.basePrice === undefined ||
              s.basePrice >= 0,
          ),
        ),
      },
    };
  }

  async upsertOnboardingDraft(
    tenantId: string,
    threadId: string,
    draftData: unknown,
  ) {
    const updated = await this.prisma.copilotThread.updateMany({
      where: { id: threadId, tenantId },
      data: {
        onboardingDraft: draftData as any,
        onboardingStep: 'draft_built',
      },
    });
    if (updated.count === 0) {
      return { error: 'Onboarding thread not found for this workspace.' };
    }

    return {
      success: true,
      threadId,
      message: 'Onboarding blueprint updated in live preview canvas.',
    };
  }

  async commitOnboardingWorkspace(
    tenantId: string,
    threadId: string,
    args: z.infer<typeof CommitOnboardingWorkspaceSchema>,
  ) {
    const thread = await this.prisma.copilotThread.findFirst({
      where: { id: threadId, tenantId },
    });
    if (!thread) {
      return { error: 'Onboarding thread not found for this workspace.' };
    }
    if (thread.onboardingStep === 'confirmed') {
      return {
        error: 'This onboarding blueprint has already been provisioned.',
      };
    }

    const draft = thread?.onboardingDraft as any;
    if (!draft || !draft.locations?.length) {
      return {
        error:
          'No valid onboarding blueprint found to commit. Please complete intake.',
      };
    }

    // Call existing atomic multi-location provisioner
    const provisionResult = await this.onboardingService.provisionMulti(
      tenantId,
      {
        locations: draft.locations.map((loc: any) => ({
          name: loc.name,
          address: loc.address || '',
          timezone: loc.timezone || 'UTC',
          enableAppointments: true,
          enableWaitlist: true,
          services: (loc.services || []).map((s: any) => ({
            name: s.name,
            expectedDuration: s.expectedDuration || 30,
            basePrice:
              s.basePrice !== null && s.basePrice !== undefined
                ? Math.round(Number(s.basePrice) * 100)
                : 0,
            formConfig: [],
          })),
        })),
        planId: args.planId,
      },
    );

    // Mark thread completed (tenant-scoped)
    await this.prisma.copilotThread.updateMany({
      where: { id: threadId, tenantId },
      data: { onboardingStep: 'confirmed' },
    });

    return {
      success: true,
      provisionResult,
      message:
        'Workspace successfully provisioned! Ready to jump into the dashboard.',
    };
  }
}
