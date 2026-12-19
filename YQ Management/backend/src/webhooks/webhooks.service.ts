import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import * as http from 'http';
import * as https from 'https';
import type * as dns from 'dns';
import { PrismaService } from '../prisma/prisma.service';
import { WebhookUrlValidator } from './webhook-url-validator.service';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private prisma: PrismaService,
    @Optional() private readonly urlValidator?: WebhookUrlValidator,
  ) {}

  async createWebhook(
    tenantId: string,
    url: string,
    secret: string | null,
    events: string[],
  ) {
    if (this.urlValidator) {
      await this.urlValidator.validate(url);
    }
    return this.prisma.webhookEndpoint.create({
      data: { tenantId, url, secret, events },
    });
  }

  async getWebhooks(tenantId: string) {
    return this.prisma.webhookEndpoint.findMany({ where: { tenantId } });
  }

  async deleteWebhook(id: string, tenantId: string) {
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id, tenantId },
    });

    if (!endpoint) {
      throw new NotFoundException('Webhook not found');
    }

    return this.prisma.webhookEndpoint.delete({ where: { id } });
  }

  async triggerWebhooks(tenantId: string, eventName: string, payload: any) {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: {
        tenantId,
        events: { has: eventName },
      },
    });

    // Enhance payload with full database context if it's a Visit event
    let enrichedPayload = { ...payload };
    if (payload.visitId) {
      const fullVisit = await this.prisma.visit.findUnique({
        where: { id: payload.visitId as string },
        include: {
          customer: true,
          location: true,
          service: true,
          staff: true,
        },
      });
      if (fullVisit) {
        enrichedPayload = { ...enrichedPayload, ...fullVisit };
      }
    }

    let hasErrors = false;

    for (const endpoint of endpoints) {
      try {
        const pinned = this.urlValidator?.validateAndResolve
          ? await this.urlValidator.validateAndResolve(endpoint.url)
          : (await this.urlValidator?.validate(endpoint.url), undefined);

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);

        let finalPayload: any = {
          event: eventName,
          data: enrichedPayload,
          timestamp: new Date(),
        };

        if (endpoint.payloadFormat === 'FHIR_ENCOUNTER') {
          // Translate to a simplified FHIR Encounter
          finalPayload = {
            resourceType: 'Encounter',
            status:
              enrichedPayload.currentState === 'WAITING'
                ? 'planned'
                : enrichedPayload.currentState === 'ACTIVE'
                  ? 'in-progress'
                  : enrichedPayload.currentState === 'COMPLETED'
                    ? 'finished'
                    : 'unknown',
            class: {
              system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
              code: 'AMB',
              display: 'ambulatory',
            },
            subject: {
              reference: `Patient/${enrichedPayload.customerId || 'unknown'}`,
              display:
                enrichedPayload.customer?.name ||
                enrichedPayload.customerName ||
                'Walk-in',
            },
            period: {
              start: enrichedPayload.serviceStart || enrichedPayload.createdAt,
              end: enrichedPayload.serviceEnd,
            },
            location: [
              {
                location: {
                  reference: `Location/${enrichedPayload.locationId || 'unknown'}`,
                  display: enrichedPayload.location?.name,
                },
                status: 'active',
              },
            ],
            // Include original payload in extension just in case
            extension: [
              {
                url: 'http://yq.management/original-event',
                valueString: JSON.stringify(enrichedPayload),
              },
            ],
          };
        } else if (endpoint.payloadFormat === 'SALESFORCE') {
          // Translate to a Salesforce custom object (e.g. Visit__c)
          finalPayload = {
            attributes: { type: 'Visit__c' },
            External_ID__c: enrichedPayload.id || enrichedPayload.visitId,
            Tenant_ID__c: enrichedPayload.tenantId,
            Customer_Name__c:
              enrichedPayload.customer?.name ||
              enrichedPayload.customerName ||
              'Walk-in',
            Status__c: enrichedPayload.currentState,
            Service_ID__c: enrichedPayload.serviceId,
            Wait_Time_Mins__c:
              enrichedPayload.waitingStart && enrichedPayload.serviceStart
                ? (new Date(enrichedPayload.serviceStart).getTime() -
                    new Date(enrichedPayload.waitingStart).getTime()) /
                  60000
                : 0,
          };
        }

        const status = pinned?.addresses?.length
          ? await this.sendPinnedRequest(
              endpoint.url,
              eventName,
              JSON.stringify(finalPayload),
              pinned.addresses,
              controller.signal,
            )
          : await this.sendFallbackFetch(
              endpoint.url,
              eventName,
              JSON.stringify(finalPayload),
              controller.signal,
            );

        clearTimeout(timeout);

        if (status >= 300 && status < 400) {
          throw new Error(
            `Webhook endpoint attempted redirect (${status}), blocked by SSRF policy`,
          );
        }
        if (status < 200 || status >= 300) {
          throw new Error(`Webhook responded with ${status}`);
        }
        this.logger.log(
          `Triggered webhook ${eventName} for tenant ${tenantId} at ${endpoint.url}`,
        );
      } catch (error) {
        this.logger.error(`Failed to trigger webhook ${endpoint.url}`, error);
        hasErrors = true;
      }
    }

    if (hasErrors) {
      throw new Error(
        `One or more webhooks failed to deliver. Triggering BullMQ retry with Exponential Backoff.`,
      );
    }
  }

  private async sendFallbackFetch(
    url: string,
    eventName: string,
    body: string,
    signal: AbortSignal,
  ): Promise<number> {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-yq-event': eventName,
      },
      body,
      redirect: 'manual',
      signal,
    });
    return res.status;
  }

  private sendPinnedRequest(
    url: string,
    eventName: string,
    body: string,
    addresses: dns.LookupAddress[],
    signal: AbortSignal,
  ): Promise<number> {
    const parsed = new URL(url);
    const transport = parsed.protocol === 'https:' ? https : http;
    const primary = addresses[0];

    return new Promise<number>((resolve, reject) => {
      const req = transport.request(
        parsed,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
            'x-yq-event': eventName,
          },
          signal,
          // Pin socket resolution to the validated IP(s) so DNS cannot rebind after validation.
          lookup: (_host, opts, cb) => {
            if (typeof opts === 'object' && opts?.all) {
              cb(null, addresses);
            } else {
              cb(null, primary.address, primary.family);
            }
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 500);
        },
      );
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }
}
