import { INestApplication } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { WorkerHost } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

/**
 * Waits until every BullMQ queue and worker has connected. Closing one in the
 * middle of its handshake makes BullMQ throw "Connection is closed" with nobody
 * listening, and Jest then fails whichever test file runs next. Call this
 * before app.close() in a test that is over within milliseconds.
 */
export async function queuesReady(app: INestApplication): Promise<void> {
  const connecting: Promise<unknown>[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const { instance } of module.providers.values()) {
      if (instance instanceof Queue) {
        connecting.push(instance.waitUntilReady());
      } else if (instance instanceof WorkerHost) {
        connecting.push(instance.worker.waitUntilReady());
      }
    }
  }
  await Promise.all(connecting);
}
