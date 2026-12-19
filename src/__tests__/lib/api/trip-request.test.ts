import { liveTripRequest, requestTrip } from '@/lib/api/trip-request';
import type { StopOption } from '@/lib/stops/types';
import { demoResponse } from '@/lib/demo/scenarios';

const stop: StopOption = { kind: 'gtfs_stop', key: 'stop:A', id: 'A', name: 'Alpha', lat: 32, lng: -79, routes: [] };
const place: StopOption = { ...stop, kind: 'place', key: 'place:B', id: null, name: 'Beta', lat: 33 };
const live = liveTripRequest(stop, place, '08:30');
const unavailable = {
  travelTime: null, trafficDensity: null, costSavingsPerTrip: null, nudgeMessage: null, incentiveDetails: null, additionalRides: [],
  comparison: { drive: null, transit: { basis: 'unavailable', minutes: null, nextDepartures: [], source: { name: 'none' } } },
};

afterEach(() => jest.restoreAllMocks());

it('sends only real stop IDs and accepts a valid trip with no measurements', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(Response.json(unavailable));
  await expect(requestTrip(live)).resolves.toEqual({ ok: true, data: unavailable });
  expect(fetch).toHaveBeenCalledWith('/api/transit-insights', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({
      departure: { lat: 32, lng: -79 }, destination: { lat: 33, lng: -79 }, timeToDestination: '08:30', departureStopId: 'A',
    }),
  }));
});

it.each([400, 404, 500, 502, 503, 504])('classifies HTTP %i without replaying the request', async (status) => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('not JSON', { status }));
  await expect(requestTrip(live)).resolves.toMatchObject({ ok: false, retryable: [502, 503, 504].includes(status) });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('does not retry malformed JSON, contract violations or cancellation', async () => {
  jest.spyOn(global, 'fetch')
    .mockResolvedValueOnce(new Response('not JSON'))
    .mockResolvedValueOnce(Response.json({ ...unavailable, travelTime: 7 }))
    .mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'))
    .mockRejectedValueOnce(new TypeError('Network error'));
  for (const retryable of [false, false, false, true]) {
    await expect(requestTrip(live)).resolves.toMatchObject({ ok: false, retryable });
  }
});

it('keeps demo responses separate from live results', async () => {
  const demo = demoResponse('rush-hour', new Date());
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async () => Response.json(demo));
  await expect(requestTrip(live)).resolves.toMatchObject({ ok: false, retryable: false });
  await expect(requestTrip({ endpoint: '/api/transit-insights-demo', body: { demoScenario: 'rush-hour' } }))
    .resolves.toEqual({ ok: true, data: demo });
  expect(fetch).toHaveBeenLastCalledWith('/api/transit-insights-demo', expect.anything());
});
