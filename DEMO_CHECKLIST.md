# Tryp Transit: scheduled-trip walkthrough

**What this demonstrates:** a useful direct trip and a last bus that arrives much earlier than requested. Both are fixed examples from the published CARTA schedule, not predictions or a live vehicle tracker. They need no API keys, database or forecasting model. The normal trip form is separate.

## Start locally

From a clean checkout with Node 22+:

```bash
cd src
npm ci
NEXT_PUBLIC_DEMO_MODE=true DATA_AGENT_ENABLED=false LLM_PROVIDER=none npm run dev -- --hostname 127.0.0.1
```

Open [the local app](http://127.0.0.1:3000). The demo flag is off by default. Restart development or rebuild production after changing it. With demo mode off the demo endpoint returns 404. Do not use the illustrative dashboard or rewards as evidence of customer outcomes.

## Walkthrough

- [ ] Choose **Rush Hour Commute**. Check the actual stop names below, Tuesday's 8:30 AM target, a 21-minute ride and an arrival about six minutes early.
- [ ] Choose **Last Direct Bus**. The last direct bus for this pair on the example Friday arrives about 80 minutes before the 11:30 PM target. It is not a near-midnight option. The app must not promise a later ride, a reward or a safety guarantee.
- [ ] Verify that both examples show a date and source, the saved inputs cannot be edited, and no traffic or cost savings are fabricated.
- [ ] Choose **Clear Demo**. The original editable trip form should return without sending an example as a real search. With the data agent off, submitting a real trip should show timing as unavailable.
- [ ] With demo mode enabled, `POST /api/transit-insights-demo` accepts `{"demoScenario":"rush-hour"}` or `{"demoScenario":"night-out"}`. The removed `weekend` choice and unknown IDs return 400.

## Verification evidence, December 19, 2026

Source: [CARTA GTFS via Trillium](https://data.trilliumtransit.com/gtfs/carta-sc-us/carta-sc-us.zip), feed `UTC: 05-Nov-2026 17:17`, valid November 5, 2026 through April 27, 2027. The publisher URL can change contents. The following examples are pinned to this version. Times are local to Charleston.

| Example | From | To | Service date / target | Direct trip | Scheduled ride |
|---|---|---|---|---|---|
| Rush hour | `764293` King St / Vanderhorst St | `764296` Cannon St / President St | 2026-12-22, 08:30 | Route 213, trip `88296` | 08:03:12 to 08:24:11 |
| Last bus | `764257` St Philip St / Liberty St | `764279` Calhoun St / King St | 2027-01-08, 23:30 | Route 210, trip `89398` | 22:04:32 to 22:09:41 |

The pilot API and an independent read of the feed agreed. The same Friday lookup at 23:59 selected the same bus. Saturday, January 9 returned `no_service` for that pair. The retired beach destination `2619312` was absent from this feed. The [operator brochure](https://ridecarta.com/wp-content/uploads/2026/03/DASH-Schedule_HOP211.pdf) corroborated timepoints along both routes, not the exact intermediate stop times. The [human timetable review](./docs/transit-data-agent/05-decisions-and-review.md) is still required.

To repeat the check with a prepared [local pilot API](./data_agent/README.md#local-real-data-pilot-p4b-2026-10-11), use these queries **before the trips depart**. Afterward, replay the feed with a fixed test clock or verify new dates; a live comparison correctly excludes departed buses.

```bash
curl -fsS 'http://127.0.0.1:18081/v1/compare?origin_stop_id=764293&dest_stop_id=764296&date=2026-12-22&arrive_by=08:30'
curl -fsS 'http://127.0.0.1:18081/v1/compare?origin_stop_id=764257&dest_stop_id=764279&date=2027-01-08&arrive_by=23:30'
```

## Check the real planner

Use [local pilot setup](./SETUP.md#local-real-data-pilot-p4b) and check `/v1/health` for source freshness. Clear the demo, select the two route 213 stops and choose an upcoming arrival. The request must use `/api/transit-insights`, not the demo endpoint. Inspect `meta.demo` (false), `comparison.transit.basis`, `meta.sources` and `meta.degraded`. Times depend on the service day and current clock. Without a TomTom key, traffic and cost comparison are unavailable. Without an LLM, summaries use templates.
