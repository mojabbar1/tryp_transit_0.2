import { TransitInsightResponseSchema, type TransitInsightRequest, type TransitInsightResponse } from '@/lib/contracts/transit-insights';
import type { DemoScenarioId } from '@/lib/demo/scenarios';
import { stopRequestFields, type StopOption } from '@/lib/stops/types';

export type TripRequest =
  | { endpoint: '/api/transit-insights'; body: TransitInsightRequest }
  | { endpoint: '/api/transit-insights-demo'; body: { demoScenario: DemoScenarioId } };

type TripResult =
  | { ok: true; data: TransitInsightResponse }
  | { ok: false; error: string; retryable: boolean };

export function liveTripRequest(from: StopOption, to: StopOption, timeToDestination: string): TripRequest {
  const departure = stopRequestFields(from);
  const destination = stopRequestFields(to);
  return {
    endpoint: '/api/transit-insights',
    body: {
      departure: departure.point,
      destination: destination.point,
      timeToDestination,
      ...(departure.stopId ? { departureStopId: departure.stopId } : {}),
      ...(destination.stopId ? { destinationStopId: destination.stopId } : {}),
    },
  };
}

/** One attempt. Only the home page schedules retries, never for invalid input or a rejected result. */
export async function requestTrip(request: TripRequest): Promise<TripResult> {
  let response: Response;
  try {
    response = await fetch(request.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request.body),
    });
  } catch (error) {
    return { ok: false, error: 'Trip request failed', retryable: error instanceof TypeError };
  }
  if (!response.ok) {
    return { ok: false, error: `HTTP ${response.status}`, retryable: [502, 503, 504].includes(response.status) };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false, error: 'Unreadable trip response', retryable: false };
  }
  const parsed = TransitInsightResponseSchema.safeParse(body);
  const demo = request.endpoint === '/api/transit-insights-demo';
  if (!parsed.success || (parsed.data.meta?.demo === true) !== demo) {
    return { ok: false, error: 'Invalid trip response', retryable: false };
  }
  return { ok: true, data: parsed.data };
}
