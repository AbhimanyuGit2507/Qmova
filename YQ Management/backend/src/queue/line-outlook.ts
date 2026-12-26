import {
  openTimeLeft,
  readSmartRules,
  shortestWait,
  tooLateToJoin,
} from '../location/smart-rules';
import { joinPlace, loadLines, placeIn } from '../visit/queue-place';
import { minutesText } from '../whatsapp/customer-visits';

type Service = Parameters<typeof tooLateToJoin>[0] & { id: string };

interface QueueRow {
  id: string;
  name: string;
  status: string;
  maxCapacity: number | null;
  location: Service['location'];
  services: Service[];
}

/** How a line looks for the rest of the day, told to the team. */
export interface LineOutlook {
  queueId: string;
  name: string;
  waiting: number;
  /** People already in line who may not be helped before closing time. */
  late: number;
  /** For the line as a whole, or null while there is nothing to say. */
  warning: string | null;
  /** Customers can no longer join by themselves. */
  stopped: boolean;
  /** What to know before adding a walk-in for each service. Never a refusal. */
  services: { id: string; warning: string | null }[];
}

export async function lineOutlooks(
  db: Parameters<typeof loadLines>[0],
  queues: QueueRow[],
  now = new Date(),
): Promise<LineOutlook[]> {
  const lines = await loadLines(
    db,
    queues.map((q) => q.id),
    now,
  );
  return queues.map((queue) => {
    const line = lines.get(queue.id)!;
    const waiting = line.waiting.length;
    const place = joinPlace(line);
    const services = queue.services.map((s) => {
      const service = { ...s, location: queue.location };
      const today = openTimeLeft(service, now);
      const wait = shortestWait(service, place);
      return {
        service,
        today,
        wait,
        runsLate: !!today && waiting > 0 && wait >= today.left,
      };
    });
    const longest = services.length > 0 && services.every((s) => s.runsLate);
    const late = longest
      ? line.waiting.filter((v) => {
          const { waitingAhead, waitMinutes } = placeIn(line, v);
          const ahead = {
            waiting: waitingAhead,
            wait: waitMinutes,
            team: line.team,
          };
          return services.every(
            (s) => shortestWait(s.service, ahead) >= s.today!.left,
          );
        }).length
      : 0;

    const people = `${waiting} waiting`;
    const full = !!queue.maxCapacity && waiting >= queue.maxCapacity;
    const about = (s: (typeof services)[number]) =>
      s.today?.closesAt
        ? `${people}, about ${minutesText(s.wait)}. You close at ${s.today.closesAt}`
        : null;
    const toldFor = (s: (typeof services)[number]): string | null => {
      if (queue.status !== 'ACTIVE') return 'This line is paused.';
      if (s.today?.left === 0) return 'You are closed for today.';
      if (s.runsLate)
        return `${about(s)}, so this person may not be helped today.`;
      if (full) return `This line is full: ${waiting} of ${queue.maxCapacity}.`;
      return null;
    };

    let warning: string | null = null;
    if (late > 0) {
      const latest = services.reduce((a, b) =>
        b.today!.left > a.today!.left ? b : a,
      );
      const who = late === waiting ? 'they' : `the last ${late}`;
      warning = latest.today!.closesAt
        ? `${about(latest)}, so ${who} may not be helped today.`
        : `${people}, and you are closed for today.`;
    } else if (full) {
      warning = `This line is full: ${waiting} of ${queue.maxCapacity}.`;
    }

    return {
      queueId: queue.id,
      name: queue.name,
      waiting,
      late,
      warning,
      stopped:
        full ||
        queue.status !== 'ACTIVE' ||
        (longest &&
          (services.every((s) => s.today!.left === 0) ||
            readSmartRules(queue.location?.smartRules).stopWalkInsPastClosing)),
      services: services.map((s) => ({
        id: s.service.id,
        warning: toldFor(s),
      })),
    };
  });
}
