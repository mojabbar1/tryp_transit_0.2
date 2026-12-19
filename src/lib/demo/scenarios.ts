import { demoScenarioStops } from '@/app/data/demo-stops';
import type { TransitInsightResponse } from '@/lib/contracts/transit-insights';
import { formatClock } from '@/lib/format';

export type DemoScenarioId = keyof typeof demoScenarioStops;
export const DEMO_SCENARIO_IDS = Object.keys(demoScenarioStops) as DemoScenarioId[];

export const isDemoScenario = (value: unknown): value is DemoScenarioId =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(demoScenarioStops, value);

const timezone = 'America/New_York';
const source = {
  name: 'CARTA GTFS via Trillium (November 5, 2026 feed)',
  url: 'https://ridecarta.com/maps-schedules/',
  retrieved: '2026-12-19',
};

export function demoTime(instant: string): string {
  return new Date(instant).toLocaleTimeString('en-US', { timeZone: timezone });
}

/** Replay the dated schedule, never a forecast for the day the button is clicked. */
export function demoResponse(id: DemoScenarioId, now: Date): TransitInsightResponse {
  const { departureAt, arrivalAt, targetAt, route } = demoScenarioStops[id];
  const minutes = Math.round((Date.parse(arrivalAt) - Date.parse(departureAt)) / 60_000);
  const early = Math.round((Date.parse(targetAt) - Date.parse(arrivalAt)) / 60_000);
  const date = new Date(departureAt).toLocaleDateString('en-US', { timeZone: timezone, dateStyle: 'full' });
  const arrival = demoTime(arrivalAt);
  const target = formatClock(targetAt.slice(11, 16));
  const bus = id === 'night-out' ? 'the last direct bus' : 'the direct bus';
  return {
    travelTime: minutes,
    trafficDensity: null,
    costSavingsPerTrip: null,
    incentiveDetails: null,
    additionalRides: [],
    nudgeMessage: `On ${date}, ${bus} on route ${route} arrives at ${arrival}, about ${early} minutes before the ${target} target.`,
    comparison: {
      drive: null,
      transit: {
        basis: 'scheduled', routing: 'direct_only', routeShortName: route, minutes,
        serviceDate: departureAt.slice(0, 10), departureAt, arrivalAt, targetAt,
        nextDepartures: [departureAt.slice(11, 16)], source,
      },
    },
    meta: {
      generatedAt: now.toISOString(), region: 'charleston-sc', timezone,
      demo: true, offerActive: false,
      narration: { source: 'template', provider: 'template', validated: false },
      degraded: [],
      citations: ['gtfs.schedule'],
      sources: [{ ref: 'gtfs.schedule', sourceId: 'carta-gtfs', attribution: source.name, url: source.url, retrieved: source.retrieved }],
    },
  };
}
