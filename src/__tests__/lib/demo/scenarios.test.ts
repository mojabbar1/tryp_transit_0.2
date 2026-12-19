/**
 * Demo scenarios and the demo route (P1 T6/T8): contract-valid, badged as demo, and off unless NEXT_PUBLIC_DEMO_MODE.
 */

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/transit-insights-demo/route';
import { TransitInsightResponseSchema } from '@/lib/contracts/transit-insights';
import { DEMO_SCENARIO_IDS, demoResponse, isDemoScenario } from '@/lib/demo/scenarios';

const saved = process.env.NEXT_PUBLIC_DEMO_MODE;
afterEach(() => {
  if (saved === undefined) delete process.env.NEXT_PUBLIC_DEMO_MODE;
  else process.env.NEXT_PUBLIC_DEMO_MODE = saved;
});

const call = (payload: unknown) =>
  POST(new NextRequest('http://localhost/api/transit-insights-demo', { method: 'POST', body: JSON.stringify(payload) }));

describe('demo scenarios', () => {
  it.each(DEMO_SCENARIO_IDS)('%s parses with the response schema and is marked demo', (id) => {
    const response = demoResponse(id, new Date('2026-09-27T12:00:00Z'));
    expect(TransitInsightResponseSchema.safeParse(response).success).toBe(true);
    expect(response.meta).toMatchObject({ demo: true, offerActive: false, citations: ['gtfs.schedule'] });
    expect(response).toMatchObject({ trafficDensity: null, costSavingsPerTrip: null, incentiveDetails: null, additionalRides: [] });
    expect(response.meta?.sources?.[0]).toMatchObject({ sourceId: 'carta-gtfs', retrieved: '2026-12-19' });
  });

  it('shows the dated 213 commute, not a prediction for the day the demo is opened', () => {
    const response = demoResponse('rush-hour', new Date('2027-01-01T00:00:00Z'));
    expect(response.comparison?.transit).toMatchObject({
      basis: 'scheduled', routeShortName: '213', minutes: 21, serviceDate: '2026-12-22',
      departureAt: '2026-12-22T08:03:12-05:00', arrivalAt: '2026-12-22T08:24:11-05:00',
    });
    expect(response.nudgeMessage).toContain('8:30 AM');
  });

  it('shows the actual last direct arrival and the gap, not an invented late departure', () => {
    const response = demoResponse('night-out', new Date());
    expect(response.comparison?.transit).toMatchObject({
      basis: 'scheduled', routeShortName: '210', serviceDate: '2027-01-08', minutes: 5,
      departureAt: '2027-01-08T22:04:32-05:00', arrivalAt: '2027-01-08T22:09:41-05:00',
      targetAt: '2027-01-08T23:30:00-05:00', nextDepartures: ['22:04'],
    });
    expect(response.nudgeMessage).toMatch(/last direct bus.*10:09:41 PM.*80 minutes.*11:30 PM/i);
    expect(isDemoScenario('weekend')).toBe(false);
  });
});

describe('POST /api/transit-insights-demo', () => {
  it('is off (404) unless NEXT_PUBLIC_DEMO_MODE is "true"', async () => {
    delete process.env.NEXT_PUBLIC_DEMO_MODE;
    expect((await call({ demoScenario: 'weekend' })).status).toBe(404);
    process.env.NEXT_PUBLIC_DEMO_MODE = 'false';
    expect((await call({ demoScenario: 'weekend' })).status).toBe(404);
  });

  it('serves the selected example, and never silently replaces a retired or invalid request with a commute', async () => {
    process.env.NEXT_PUBLIC_DEMO_MODE = 'true';
    const last = await call({ demoScenario: 'night-out' });
    expect(await last.json()).toMatchObject({ comparison: { transit: { routeShortName: '210' } }, meta: { demo: true } });
    for (const payload of [{ demoScenario: 'weekend' }, { demoScenario: '__proto__' }, {}, null]) {
      expect((await call(payload)).status).toBe(400);
    }
  });
});
