/**
 * Graceful shutdown with a load-balancer drain window.
 *
 * Sequence on SIGTERM/SIGINT:
 *   1. Mark the process as draining. /health/ready starts returning 503, so
 *      the reverse proxy's active health check pulls this replica out.
 *   2. Keep serving for `drainMs` (must exceed proxy health interval * fails).
 *   3. app.close(): stops accepting connections, lets in-flight requests
 *      finish, runs OnModuleDestroy / BeforeApplicationShutdown hooks.
 *   4. Exit. A hard timeout forces exit if close hangs; keep it below the
 *      container's stop_grace_period.
 *
 * We deliberately do NOT use app.enableShutdownHooks(): Nest's own signal
 * listener would call app.close() immediately and skip the drain window.
 * app.close() here triggers the same lifecycle hooks.
 */

let draining = false;

export function isDraining(): boolean {
  return draining;
}

export function markDraining(): void {
  draining = true;
}

/** Test helper. */
export function resetDrainingForTests(): void {
  draining = false;
}

export interface GracefulShutdownDeps {
  app: { close(): Promise<void> };
  /** Optional underlying http.Server, used to drop idle keep-alive sockets. */
  server?: { closeIdleConnections?: () => void };
  drainMs: number;
  forceExitMs: number;
  exit: (code: number) => void;
  sleep?: (ms: number) => Promise<void>;
  log?: (msg: string) => void;
}

export function createGracefulShutdown(deps: GracefulShutdownDeps) {
  const sleep =
    deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = deps.log ?? (() => undefined);
  let running: Promise<void> | null = null;

  return function shutdown(signal: string): Promise<void> {
    if (running) return running; // repeated signals are ignored
    running = (async () => {
      log(`Received ${signal}: draining for ${deps.drainMs}ms`);
      markDraining();

      let forced: ReturnType<typeof setTimeout> | undefined;
      const hardStop = new Promise<'forced'>((resolve) => {
        forced = setTimeout(() => resolve('forced'), deps.forceExitMs);
        forced.unref?.();
      });

      const graceful = (async () => {
        await sleep(deps.drainMs);
        deps.server?.closeIdleConnections?.();
        await deps.app.close();
        return 'closed' as const;
      })();

      try {
        const outcome = await Promise.race([graceful, hardStop]);
        if (outcome === 'forced') {
          log('Graceful shutdown timed out; forcing exit');
          deps.exit(1);
        } else {
          log('Application closed');
          deps.exit(0);
        }
      } catch (err: any) {
        log(`Shutdown error: ${err?.message ?? err}`);
        deps.exit(1);
      } finally {
        if (forced) clearTimeout(forced);
      }
    })();
    return running;
  };
}
