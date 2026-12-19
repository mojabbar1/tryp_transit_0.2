'use client';

import { useState, useRef, useEffect, useReducer, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { demoScenarioStops, type DemoStop } from '@/app/data/demo-stops';
import { Citations } from '@/components/citations';
import { DemoBadge } from '@/components/demo-badge';
import { StopCombobox } from '@/components/stop-combobox';
import type { TransitInsightResponse } from '@/types/interfaces';
import { liveTripRequest, requestTrip, type TripRequest } from '@/lib/api/trip-request';
import { isDemoMode } from '@/lib/demo-mode';
import { DEMO_SCENARIO_IDS, demoTime, type DemoScenarioId } from '@/lib/demo/scenarios';
import { formatClock, formatCostDifference, transitReasonText } from '@/lib/format';
import { scheduledTimeText } from '@/lib/trip-view';
import type { StopOption } from '@/lib/stops/types';
import { stopSourceNote, useStops } from '@/lib/stops/use-stops';
import { toNumberOrNull } from '@/lib/utils';
import {
  RequestAction,
  RequestState,
  createRequestState,
  isRequestInFlight,
  requestReducer,
} from '@/lib/request-state';

const TRAFFIC_UNAVAILABLE = new Set(['traffic_flow_unavailable', 'traffic_not_configured']);

/** What the results panel may show: nothing unsupported, and demo figures badged (D-21, D-25). */
function describeInsights(data: TransitInsightResponse) {
  return {
    isDemoData: data.meta?.demo === true,
    transitUnavailable: data.comparison?.transit.basis === 'unavailable',
    reasonText: transitReasonText(data.comparison?.transit.reason),
    trafficUnavailable: data.meta?.degraded.some((code) => TRAFFIC_UNAVAILABLE.has(code)) ?? false,
    costText: formatCostDifference(data.comparison?.costUsd?.difference ?? toNumberOrNull(data.costSavingsPerTrip)),
    rewardActive: data.incentiveDetails !== null && data.meta?.offerActive === true,
  };
}

/** A demo scenario's pre-filled stop: a labeled demo place, never a GTFS stop (05 §2b is unsigned). */
const demoOption = (stop: DemoStop): StopOption => ({
  key: `demo:${stop.key}`,
  kind: 'place',
  id: null,
  name: stop.key,
  lat: stop.lat,
  lng: stop.lng,
  routes: [],
});

const maxRetries = 2;
const retryDelayMs = 1000;

const insightsReducer = (
  state: RequestState<TransitInsightResponse>,
  action: RequestAction<TransitInsightResponse>
) => requestReducer(state, action);

export default function TransitInsightsPage() {
  const [departureStop, setDepartureStop] = useState<StopOption | null>(null);
  const [destinationStop, setDestinationStop] = useState<StopOption | null>(null);
  const stops = useStops();
  const [arrivalTime, setArrivalTime] = useState('');
  const [requestState, dispatch] = useReducer(insightsReducer, maxRetries, (retries: number) =>
    createRequestState<TransitInsightResponse>(retries)
  );
  const { data, error, retryCount } = requestState;
  const isLoading = isRequestInFlight(requestState);
  const demoEnabled = isDemoMode();
  const view = data ? describeInsights(data) : null;
  const [demoMode, setDemoMode] = useState<DemoScenarioId | null>(null);
  const example = demoMode ? demoScenarioStops[demoMode] : null;
  const [loadingStep, setLoadingStep] = useState(0);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const loadingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastRequestRef = useRef<TripRequest | null>(null);
  const requestIdRef = useRef(0);

  const loadingSteps = [
    "Checking current traffic...",
    "Looking up scheduled buses...",
    "Comparing your options..."
  ];

  const stopLoadingAnimation = useCallback(() => {
    if (loadingIntervalRef.current) {
      clearInterval(loadingIntervalRef.current);
      loadingIntervalRef.current = null;
    }
  }, []);

  const sendRequest = useCallback(async (request: TripRequest, requestId: number) => {
    const result = await requestTrip(request);
    if (result.ok) {
      dispatch({ type: 'success', requestId, data: result.data });
    } else {
      dispatch({ type: 'failure', requestId, error: result.error, retryable: result.retryable });
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (example) return;

    requestIdRef.current += 1;
    const requestId = requestIdRef.current;
    dispatch({ type: 'start', requestId });
    setLoadingStep(0);
    setLoadingProgress(0);

    // Start loading animation sequence
    stopLoadingAnimation();
    loadingIntervalRef.current = setInterval(() => {
      setLoadingStep(prev => {
        const next = prev + 1;
        setLoadingProgress((next / loadingSteps.length) * 100);
        if (next >= loadingSteps.length) {
          stopLoadingAnimation();
          return loadingSteps.length - 1;
        }
        return next;
      });
    }, 1000);

    if (!departureStop || !destinationStop || !arrivalTime) {
      stopLoadingAnimation();
      dispatch({ type: 'failure', requestId, error: 'Please fill in all fields', retryable: false });
      return;
    }

    const request = liveTripRequest(departureStop, destinationStop, arrivalTime);
    lastRequestRef.current = request;
    await sendRequest(request, requestId);
  };

  // Retry with a linear backoff (1s, then 2s) while the reducer reports a retry is due
  useEffect(() => {
    const request = lastRequestRef.current;
    if (requestState.status !== 'retrying' || !request) return;

    const { requestId, retryCount: attempt } = requestState;
    console.log(`Attempt failed, retrying... (${attempt}/${maxRetries})`);
    const retryTimeout = setTimeout(() => {
      sendRequest(request, requestId);
    }, retryDelayMs * attempt);

    return () => clearTimeout(retryTimeout);
  }, [requestState, sendRequest]);

  // Stop the loading animation whenever the request settles
  useEffect(() => {
    if (!isLoading) {
      stopLoadingAnimation();
    }
  }, [isLoading, stopLoadingAnimation]);

  const handleDemoScenario = (scenario: DemoScenarioId) => {
    const request: TripRequest = { endpoint: '/api/transit-insights-demo', body: { demoScenario: scenario } };
    const requestId = ++requestIdRef.current;
    stopLoadingAnimation();
    setDemoMode(scenario);
    dispatch({ type: 'start', requestId });
    lastRequestRef.current = request;
    void sendRequest(request, requestId);
  };

  // Cleanup the loading animation on unmount
  useEffect(() => stopLoadingAnimation, [stopLoadingAnimation]);

  const stopOptions = stops.data?.stops ?? [];
  const sourceNote = stopSourceNote(stops.data);
  const transit = data?.comparison?.transit;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">
            🚌 Tryp Transit Insights
          </h1>
          <p className="text-gray-600 mb-4">
            Compare driving with CARTA&apos;s scheduled buses, using current traffic and cited costs
          </p>
          <div className="flex justify-center space-x-4">
            <a
              href="/dashboard"
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
            >
              📊 Dashboard
            </a>
            <a
              href="/test"
              className="inline-flex items-center px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors text-sm"
            >
              🧪 Test Interface
            </a>
          </div>
        </div>

        {/* Demo Scenarios Section (NEXT_PUBLIC_DEMO_MODE only) */}
        {demoEnabled && (
        <Card className="mb-6 bg-gradient-to-r from-purple-50 to-blue-50 border-purple-200">
          <CardHeader>
            <CardTitle className="text-center text-purple-800">🎯 Demo Scenarios</CardTitle>
            <p className="text-center text-purple-700 text-sm">Saved CARTA schedule examples in Charleston time. These are not live departures.</p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              {DEMO_SCENARIO_IDS.map((id) => {
                const trip = demoScenarioStops[id];
                return (
                  <Button
                    key={id}
                    aria-pressed={demoMode === id}
                    onClick={() => handleDemoScenario(id)}
                    className="bg-purple-700 hover:bg-purple-800 aria-pressed:bg-purple-900 text-white p-4 h-auto flex flex-col items-center space-y-2"
                  >
                    <span className="font-semibold">{trip.title}</span>
                    <span className="text-xs">Route {trip.route} · {trip.departureAt.slice(0, 10)} · Arrive by {formatClock(trip.targetAt.slice(11, 16))}</span>
                  </Button>
                );
              })}
            </div>

            {example && (
              <div className="text-center mb-4">
                <div className="inline-flex items-center px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm">
                  <span className="w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse"></span>
                  Demo: {example.title}
                </div>
                <Button
                  onClick={() => {
                    setDemoMode(null);
                    dispatch({ type: 'reset' });
                  }}
                  variant="outline"
                  size="sm"
                  className="ml-2"
                >
                  Clear Demo
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        )}

        <Card className="mb-6">
          <CardHeader>
            <CardTitle>{example ? 'Saved journey' : 'Plan Your Journey'}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {!example && stops.status === 'error' && (
                <p role="alert" className="text-sm text-red-700">We couldn&apos;t load the stop list. Please refresh to try again.</p>
              )}
              {!example && sourceNote && <p className="text-sm text-amber-800" role="note">{sourceNote}</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <StopCombobox
                  label="Departure Stop"
                  placeholder="Select departure stop"
                  options={stopOptions}
                  loading={!example && stops.status === 'loading'}
                  disabled={!!example}
                  value={example ? demoOption(example.departure) : departureStop}
                  onChange={setDepartureStop}
                />
                <StopCombobox
                  label="Destination Stop"
                  placeholder="Select destination stop"
                  options={stopOptions}
                  loading={!example && stops.status === 'loading'}
                  disabled={!!example}
                  value={example ? demoOption(example.destination) : destinationStop}
                  onChange={setDestinationStop}
                />
              </div>

              <div>
                <label htmlFor="arrival-time" className="block text-sm font-medium text-gray-700 mb-2">
                  Desired Arrival Time (HH:MM)
                </label>
                <Input
                  id="arrival-time"
                  type="time"
                  disabled={!!example}
                  value={example ? example.targetAt.slice(11, 16) : arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  className="w-full"
                  required
                />
              </div>

              {example ? (
                <p role="status" className="text-sm text-purple-800">
                  {isLoading ? 'Loading saved example...' : 'Clear Demo to plan a different trip.'}
                </p>
              ) : (
                <Button
                  type="submit"
                  disabled={isLoading}
                  className={`w-full py-3 px-4 rounded-md font-medium transition-colors ${isLoading
                    ? 'bg-gray-400 cursor-not-allowed text-gray-200'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                >
                  {isLoading ? (
                    retryCount > 0 ? `Retrying... (${retryCount}/${maxRetries})` : 'Analyzing Trip...'
                  ) : (
                    'Get Transit Insights'
                  )}
                </Button>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Enhanced Multi-Step Loading State */}
        {isLoading && !example && (
          <div className="mt-8 max-w-2xl mx-auto">
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-200 p-6">
              <div className="text-center mb-6">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full mb-4">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
                <h3 className="text-xl font-semibold text-blue-800 mb-2">
                  {retryCount > 0 ? `Retrying Request (${retryCount}/${maxRetries})` : 'Processing Your Request'}
                </h3>
                <p className="text-blue-600">
                  {retryCount > 0
                    ? 'Previous attempt failed, automatically retrying...'
                    : loadingSteps[loadingStep]
                  }
                </p>
              </div>

              {/* Progress Bar */}
              <div className="mb-4">
                <div className="flex justify-between text-sm text-blue-600 mb-2">
                  <span>Progress</span>
                  <span>{Math.round(loadingProgress)}%</span>
                </div>
                <div className="w-full bg-blue-200 rounded-full h-2">
                  <div
                    className="bg-gradient-to-r from-blue-500 to-indigo-500 h-2 rounded-full transition-all duration-1000 ease-out"
                    style={{ width: `${loadingProgress}%` }}
                  ></div>
                </div>
              </div>

              {/* Loading Steps */}
              <div className="space-y-2">
                {loadingSteps.map((step, index) => (
                  <div key={index} className={`flex items-center text-sm ${index < loadingStep ? 'text-green-600' :
                    index === loadingStep ? 'text-blue-600' :
                      'text-gray-400'
                    }`}>
                    <div className={`w-4 h-4 rounded-full mr-3 flex items-center justify-center ${index < loadingStep ? 'bg-green-500' :
                      index === loadingStep ? 'bg-blue-500 animate-pulse' :
                        'bg-gray-300'
                      }`}>
                      {index < loadingStep ? (
                        <span className="text-white text-xs">✓</span>
                      ) : index === loadingStep ? (
                        <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                      ) : (
                        <div className="w-2 h-2 bg-gray-500 rounded-full"></div>
                      )}
                    </div>
                    {step}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Enhanced Error State */}
        {error && (
          <div className="mt-8 max-w-2xl mx-auto">
            <div className="bg-red-50 border border-red-200 rounded-lg p-6">
              <div className="flex items-start">
                <div className="text-red-400 text-2xl mr-3">⚠️</div>
                <div>
                  <h3 className="text-lg font-semibold text-red-800 mb-2">
                    Oops! Something went wrong
                  </h3>
                  <p className="text-red-700 mb-4">
                    We couldn&apos;t get your transit insights right now{retryCount > 0 ? ` after ${retryCount + 1} attempts` : ''}. This might be due to:
                  </p>
                  <ul className="text-red-600 text-sm list-disc list-inside space-y-1 mb-4">
                    <li>Temporary service unavailability</li>
                    <li>Network connectivity issues</li>
                    <li>Invalid location data</li>
                  </ul>
                  <button
                    onClick={() => dispatch({ type: 'reset' })}
                    className="bg-red-100 hover:bg-red-200 text-red-800 px-4 py-2 rounded text-sm transition-colors"
                  >
                    Try Again
                  </button>
                  {process.env.NODE_ENV === 'development' && (
                    <details className="mt-4">
                      <summary className="text-red-600 text-xs cursor-pointer">Technical Details</summary>
                      <p className="text-red-500 text-xs mt-2 font-mono bg-red-100 p-2 rounded">
                        {error}
                      </p>
                    </details>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Enhanced Results Display */}
        {data && (
          <div className="mt-8 max-w-4xl mx-auto">
            <div className="bg-white rounded-lg shadow-lg p-6 border border-gray-200">
              <h2 className="text-3xl font-bold mb-6 text-green-700 text-center">
                🚌 Your Trip Insights
              </h2>

              {/* Nudge Message - THE MAGIC MOMENT */}
              {data.nudgeMessage && (
                <div className="mb-8 p-6 bg-gradient-to-r from-green-50 via-blue-50 to-purple-50 border-2 border-green-400 rounded-xl shadow-lg relative overflow-hidden">
                  {/* Animated background effect */}
                  <div className="absolute inset-0 bg-gradient-to-r from-green-400/10 via-blue-400/10 to-purple-400/10 animate-pulse"></div>

                  <div className="relative flex items-start">
                    <div className="text-4xl mr-4 animate-bounce">💡</div>
                    <div className="flex-1">
                      <h3 className="font-bold text-2xl text-green-800 mb-3 flex items-center">
                        Trip Insight
                        {view?.isDemoData && <DemoBadge />}
                      </h3>
                      <p className="text-green-700 text-xl font-medium leading-relaxed mb-4">
                        {data.nudgeMessage}
                      </p>
                      {!view?.isDemoData && (
                        <p className="text-sm text-green-600">
                          {data.meta?.narration.source === 'llm'
                            ? 'Worded by AI from the figures below, then checked against them.'
                            : 'Summary of the figures below.'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Main Stats Grid */}
              <div className="grid md:grid-cols-3 gap-6 mb-6">
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                  <h3 className="font-semibold text-lg text-blue-800 mb-2">⏱️ Bus Time{view?.isDemoData && <DemoBadge />}</h3>
                  {view?.transitUnavailable ? (
                    <p className="text-lg font-semibold text-blue-600">{view.reasonText ?? 'Transit timing unavailable'}</p>
                  ) : (
                    <>
                      <p className="text-2xl font-bold text-blue-600">
                        {data.travelTime !== null ? `${data.travelTime} mins` : 'N/A'}
                      </p>
                      {transit?.basis === 'scheduled' && (
                        <p className="text-sm text-blue-700 mt-1">
                          Scheduled{transit.routeShortName ? `, route ${transit.routeShortName}` : ''}
                          {transit.leaveBy ? `; leave by ${scheduledTimeText(transit.leaveByAt, transit.leaveBy, data.meta)}` : ''}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {example && view?.isDemoData ? (
                  <>
                    <div className="bg-purple-50 p-4 rounded-lg border border-purple-200">
                      <h3 className="font-semibold text-lg text-purple-900 mb-2">Departs</h3>
                      <p className="text-2xl font-bold text-purple-800">{demoTime(example.departureAt)}</p>
                      <p>{example.departure.key}</p>
                    </div>
                    <div className="bg-green-50 p-4 rounded-lg border border-green-200">
                      <h3 className="font-semibold text-lg text-green-900 mb-2">Arrives</h3>
                      <p className="text-2xl font-bold text-green-800">{demoTime(example.arrivalAt)}</p>
                      <p>{example.destination.key}</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-200">
                      <h3 className="font-semibold text-lg text-yellow-800 mb-2">
                        🚦 {data.meta?.trafficDensityLabel ?? 'Traffic Density'}
                      </h3>
                      <p className="text-2xl font-bold text-yellow-600">{data.trafficDensity || 'N/A'}</p>
                      {view?.trafficUnavailable && <p className="text-sm text-yellow-700 mt-1">Live traffic unavailable</p>}
                    </div>
                    <div className="bg-green-50 p-4 rounded-lg border border-green-200">
                      <h3 className="font-semibold text-lg text-green-800 mb-2">💰 Bus vs. driving</h3>
                      <p className="text-2xl font-bold text-green-600">{view?.costText ?? 'N/A'}</p>
                    </div>
                  </>
                )}
              </div>

              {/* Incentive Section: only with an active offer (D-25) */}
              {view?.rewardActive && data.incentiveDetails && (
                <div className="mb-6 p-4 bg-gradient-to-r from-purple-100 to-pink-100 border-l-4 border-purple-500 rounded-r-lg">
                  <div className="flex items-start">
                    <div className="text-2xl mr-3">🎁</div>
                    <div>
                      <h3 className="font-semibold text-lg text-purple-800 mb-2">Your Reward{view.isDemoData && <DemoBadge />}</h3>
                      <p className="text-purple-700 text-lg mb-2">{data.incentiveDetails.description}</p>
                      <div className="flex items-center space-x-4 text-sm text-purple-600">
                        <span className="bg-purple-200 px-2 py-1 rounded">
                          Type: {data.incentiveDetails.type}
                        </span>
                        <span className="bg-purple-200 px-2 py-1 rounded">
                          Value: {data.incentiveDetails.value}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Alternative Rides */}
              {data.additionalRides && data.additionalRides.length > 0 && (
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                  <h3 className="font-semibold text-lg text-gray-800 mb-3 flex items-center">
                    🚌 Alternative Options{view?.isDemoData && <DemoBadge />}
                  </h3>
                  <div className="space-y-2">
                    {data.additionalRides.map((ride, index) => (
                      <div key={index} className="bg-white p-3 rounded border border-gray-100 flex justify-between items-center">
                        <div>
                          {ride.departureTime && (
                            <span className="text-blue-600 font-semibold mr-4">
                              🕐 {scheduledTimeText(ride.departureAt, ride.departureTime, data.meta)}
                            </span>
                          )}
                          <span className="text-gray-700">
                            {ride.travelTime} mins {view?.isDemoData ? 'travel time' : 'on the bus'}
                            {ride.routeShortName && `, route ${ride.routeShortName}`}
                            {ride.arrivalTime && `, arrives ${scheduledTimeText(ride.arrivalAt, ride.arrivalTime, data.meta)}`}
                          </span>
                        </div>
                        {ride.trafficDensity && (
                          <div className={`px-2 py-1 rounded text-sm font-medium ${ride.trafficDensity === 'Light' ? 'bg-green-100 text-green-800' :
                            ride.trafficDensity === 'Medium' ? 'bg-yellow-100 text-yellow-800' :
                              'bg-red-100 text-red-800'
                            }`}>
                            {ride.trafficDensity} Traffic
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Service alerts are CARTA's plain text, rendered escaped */}
              {transit?.alerts && transit.alerts.length > 0 && (
                <section aria-label="Service alerts" className="mt-6 p-4 rounded-lg border border-amber-300 bg-amber-50 text-amber-900">
                  <h3 className="font-semibold text-lg mb-2">⚠️ CARTA service alerts</h3>
                  <ul className="list-disc pl-5 space-y-1">
                    {transit.alerts.map((alert, index) => (
                      <li key={index}>
                        {alert.header}
                        {alert.description && <span className="block text-sm">{alert.description}</span>}
                        {alert.url && <a className="underline text-sm" href={alert.url} target="_blank" rel="noopener noreferrer nofollow">Details</a>}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <Citations sources={data.meta?.sources} citations={data.meta?.citations} />

              {/* Debug Section (Optional - Remove in Production) */}
              <details className="mt-6">
                <summary className="cursor-pointer text-sm text-gray-500 hover:text-gray-700">
                  Show Raw Data (Debug)
                </summary>
                <pre className="mt-2 text-xs bg-gray-100 p-3 rounded overflow-auto max-h-40">
                  {JSON.stringify(data, null, 2)}
                </pre>
              </details>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
