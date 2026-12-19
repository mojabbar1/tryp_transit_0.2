/**
 * Transit Insights Demo API Route (demo mode only)
 *
 * Returns deterministic demo scenarios for walkthroughs without API keys. It answers only while
 * NEXT_PUBLIC_DEMO_MODE=true; otherwise it returns 404, so no invented numbers reach live mode.
 *
 * Usage:
 *   POST /api/transit-insights-demo
 *   Body: { "demoScenario": "rush-hour" | "night-out" }
 */

import { NextRequest, NextResponse } from 'next/server';
import { isDemoMode } from '@/lib/demo-mode';
import { demoResponse, isDemoScenario } from '@/lib/demo/scenarios';
import { TransitInsightResponseSchema } from '@/lib/contracts/transit-insights';
import type { ApiErrorResponse } from '@/types/interfaces';

export async function POST(req: NextRequest) {
  if (!isDemoMode()) {
    return NextResponse.json<ApiErrorResponse>({ error: 'Demo mode is off' }, { status: 404 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json<ApiErrorResponse>({ error: 'Invalid request', details: 'body must be JSON' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || !('demoScenario' in body) || !isDemoScenario(body.demoScenario)) {
    return NextResponse.json<ApiErrorResponse>({ error: 'Unknown demo scenario' }, { status: 400 });
  }
  try {
    const result = TransitInsightResponseSchema.parse(demoResponse(body.demoScenario, new Date()));
    return NextResponse.json(result, { headers: { 'cache-control': 'private, no-store' } });
  } catch (error) {
    console.error('Demo API error:', error instanceof Error ? error.name : typeof error);
    return NextResponse.json<ApiErrorResponse>({ error: 'Demo service temporarily unavailable' }, { status: 500 });
  }
}
