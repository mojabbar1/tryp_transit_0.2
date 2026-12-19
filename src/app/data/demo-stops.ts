/** Fixed CARTA examples only. The live stop mapping in 05 section 2b still needs human review. */
export type DemoStop = { key: string; lat: number; lng: number; gtfsStopId: null };

type DemoTrip = {
  title: string;
  route: string;
  departure: DemoStop;
  destination: DemoStop;
  departureAt: string;
  arrivalAt: string;
  targetAt: string;
};

export const DEMO_STOP_MAPPING_STATUS = 'pending_05_2b_signoff' as const;

// CARTA GTFS, feed UTC: 05-Nov-2026 17:17. See DEMO_CHECKLIST.md for the replay queries.
export const demoScenarioStops = {
  'rush-hour': {
    title: 'Rush Hour Commute',
    route: '213',
    departure: { key: 'King St / Vanderhorst St', lat: 32.78742892927403, lng: -79.93746863243166, gtfsStopId: null },
    destination: { key: 'Cannon St / President St', lat: 32.787545951, lng: -79.950165379, gtfsStopId: null },
    departureAt: '2026-12-22T08:03:12-05:00',
    arrivalAt: '2026-12-22T08:24:11-05:00',
    targetAt: '2026-12-22T08:30:00-05:00',
  },
  'night-out': {
    title: 'Last Direct Bus',
    route: '210',
    departure: { key: 'St Philip St / Liberty St', lat: 32.782593271, lng: -79.935930486, gtfsStopId: null },
    destination: { key: 'Calhoun St / King St', lat: 32.78562017819019, lng: -79.93659434009453, gtfsStopId: null },
    departureAt: '2027-01-08T22:04:32-05:00',
    arrivalAt: '2027-01-08T22:09:41-05:00',
    targetAt: '2027-01-08T23:30:00-05:00',
  },
} satisfies Record<string, DemoTrip>;
