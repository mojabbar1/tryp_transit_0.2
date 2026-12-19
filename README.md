# Tryp Transit - scheduled-trip pilot

The web app compares driving and scheduled transit when data is available. The [data agent](./data_agent/README.md) is separate and off by default. Legacy predictions and example rewards are not live trip data.

> **Pilot status:** Unreleased. See [setup](./SETUP.md), the [changelog](./CHANGELOG.md) and the [pilot decision ledger](./docs/transit-data-agent/05-decisions-and-review.md).
>
> **For Developers**: See [CONTEXT.md](./CONTEXT.md) for architecture and code patterns

## Original MVP checklist (historical)

**✅ Phase 1: Model Service Optimization** - COMPLETE
- Global model and data loading (2-5 second → <1 second response time)
- Enhanced error handling with JSON responses
- Graceful degradation with mock predictions when ML models unavailable
- Realistic time-based ridership patterns (rush hour: 120+ riders, night: 15+ riders)

**✅ Phase 2: Next.js API Gateway Enhancements** - COMPLETE  
- Enhanced time logic with validation
- AI-powered nudge messages with psychological insights
- Diverse incentive system (eCredit, partnerDiscount, funReward)
- Complete TypeScript interface coverage
- Demo API endpoint with deterministic responses

**✅ Phase 3: Frontend UI/UX Improvements** - COMPLETE
- Beautiful responsive design with enhanced results display
- Multi-step loading animation with progress indicators
- Enhanced loading and error states with professional styling
- Prominent AI-powered nudge messages with animated backgrounds
- Demo scenarios for investor presentations

**✅ Phase 4: Repository Clean-up & Documentation** - COMPLETE
- Environment configuration templates
- Updated dependencies and requirements
- Comprehensive setup documentation
- Demo checklist and investor presentation guide

**✅ Phase 5: Investor Demo Enhancements** - COMPLETE
- The original demo scenarios were replaced with [two dated schedule examples](./DEMO_CHECKLIST.md).
- Professional investor dashboard with growth metrics
- Enhanced "magic moment" display for AI insights
- Business metrics and market opportunity visualization

## 🚀 Quick Start

### Option 1: Automated Setup (Recommended)
```bash
# Clone and start the application
git clone <repository-url>
cd tryp_transit_v0.2
./start-app.sh
```

This starts only the web app on loopback. Use `./start-app.sh --with-model` to also run the legacy Flask demo. Neither command starts or enables the data agent. See [local pilot setup](./SETUP.md#local-real-data-pilot-p4b) for scheduled trips.

### Option 2: Manual Setup

#### Optional: legacy forecasting demo (separate terminal)
```bash
cd model_service

# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
python -m pip install --upgrade pip setuptools wheel
python -m pip install -r requirements.txt

# Start the service
python app.py
```

#### Web app (from the repository root)
Requires **Node.js ≥ 22** (the `openai` 7 SDK needs it; CI uses Node 22).
```bash
cd src

# Install dependencies
npm ci

# Copy environment configuration
cp .env.example .env.local
# Edit .env.local with your API keys

# Start development server
npm run dev

# Lint (ESLint 9 CLI; `next lint` was removed in Next 16)
npm run lint
```

## 🔧 Environment Configuration

### Optional API Keys
- **Gemini API Key**: Get from [Google AI Studio](https://aistudio.google.com/apikey) (recommended)
- **OpenAI API Key**: Get from [OpenAI Platform](https://platform.openai.com/api-keys) (alternative)
- **TomTom API Key**: Get from [TomTom Developer](https://developer.tomtom.com/)

### AI Provider Toggle
Narration can use Gemini or OpenAI. Set `LLM_PROVIDER=gemini|openai|none`; when it's unset, the legacy `USE_GEMINI=true|false` still selects the provider. Numbers never come from the LLM: with no key (or `none`), trips still return deterministic figures with template narration.

### Frontend (`src/.env.local`)
```env
# AI Provider - choose one
USE_GEMINI=true
GEMINI_API_KEY="your_gemini_api_key_here"
# GEMINI_MODEL=""   # optional override; blank or unset = gemini-3.8-flash
# OR
# USE_GEMINI=false
# OPENAI_API_KEY="your_openai_api_key_here"
# OPENAI_MODEL=""   # optional override; blank or unset = gpt-5.6-terra

# Traffic Data (server-only; the legacy NEXT_PUBLIC_TOMTOM_API_KEY name is still read as a fallback)
TOMTOM_API_KEY="your_tomtom_api_key_here"

# Demo scenarios (investor walkthroughs) are off unless this is "true"
# NEXT_PUBLIC_DEMO_MODE=true
```
The web app doesn't call `model_service` (P1, F-07); see `src/.env.example` for every setting.

### Backend (`model_service/.env` - Optional)
```env
FLASK_ENV="development"
FLASK_DEBUG="false"   # default false; enable only for local debugging
API_HOST="127.0.0.1"  # default; use 0.0.0.0 only inside a container
API_PORT="5001"       # default
```

## 🌐 Service Endpoints

### Frontend
- **Main App**: http://localhost:3000
- **Health Check Page**: http://localhost:3000/test (shows `GET /api/health`)
- **Health API**: http://localhost:3000/api/health (booleans only; never key values)

### Optional forecasting demo API
- **Health Check**: http://localhost:5001/health
- **Hourly Prediction**: http://localhost:5001/predict/hourly/5
- **Daily Prediction**: http://localhost:5001/predict/daily/7

## 📊 Features Implemented

### Trip insights
- Direct scheduled buses from the enabled data agent, with citations. Without a schedule, bus timing is unavailable.
- Optional traffic, drive costs and validated narration. No funded rewards are configured.

### ML Predictions
- **Ridership Forecasting**: Hourly and daily predictions using mock data
- **Graceful Degradation**: System works with or without ML models
- **Scope**: The forecasting demo is not used by the trip API.

### Enhanced UX
- **Responsive Design**: Mobile-optimized interface
- **Loading States**: Animated loading with descriptive messages
- **Error Handling**: User-friendly error messages with retry mechanism
- **Results Display**: Beautiful card-based layout with visual hierarchy

## 🔄 API Integration

### POST `/api/transit-insights`
```json
{
  "departure": { "lat": 32.78742892927403, "lng": -79.93746863243166 },
  "destination": { "lat": 32.787545951, "lng": -79.950165379 },
  "departureStopId": "764293",
  "destinationStopId": "764296",
  "timeToDestination": "08:30"
}
```

The live route uses the next occurrence of the requested local time. Check `comparison.transit.basis`, `meta.degraded` and `meta.sources` in the [response contract](./src/lib/contracts/transit-insights.ts). The separate demo route replays fixed dates, not the next bus.

## 🛠️ Technical Stack

### Frontend
- **Next.js 16** (React 19): React framework with App Router; Turbopack is the default bundler
- **TypeScript**: Full type safety
- **Tailwind CSS**: Utility-first styling
- **Axios**: HTTP client with timeout handling

### Backend
- **Flask**: Python web framework
- **Pandas**: Data manipulation
- **PyTorch**: ML model support
- **Mock Predictions**: Fallback when ML models unavailable

### Development Tools
- **ESLint 9**: Code linting via the ESLint CLI (`npm run lint` = `eslint .`, flat config in `src/eslint.config.mjs`; `next lint` was removed in Next 16)
- **TypeScript**: Static type checking
- **Hot Reload**: Development server
- **Error Boundaries**: Robust error handling

## 📈 Performance Optimizations

### Model Service
- **Global Loading**: Models load once at startup
- **Response Time**: <1 second (vs 2-5 seconds previously)
- **Memory Efficiency**: Shared model instances
- **Error Recovery**: Graceful fallback to mock predictions

### Frontend
- **Retry Logic**: Home retries network failures and HTTP 502/503/504 after 1 and 2 seconds; find-rides does not auto-retry.
- **Loading States**: Immediate user feedback
- **Caching**: Efficient data handling
- **Responsive Design**: Optimized for all screen sizes

## 🧪 Testing

### Automated Tests
```bash
cd src
npm test              # Run all tests
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
npm run typecheck     # Type-check (tsc --noEmit)
npm run lint          # ESLint CLI (flat config); `next build` no longer lints, so CI runs this separately
```

### Manual Testing
1. Start the web app using `./start-app.sh`
2. Navigate to http://localhost:3000
3. Select departure/destination stops
4. Set arrival time
5. Submit form and verify:
   - Loading animation displays
   - Results show nudge message
   - No unfunded incentive appears in live mode
   - Only scheduled alternatives appear, or transit is unavailable when the data agent is off

### Optional forecasting demo testing (`--with-model`)
```bash
# Test health endpoint
curl http://localhost:5001/health

# Test prediction endpoints
curl http://localhost:5001/predict/hourly/5
curl http://localhost:5001/predict/daily/7
```

## 🚀 Deployment Ready

### Key Features for Production
- **Environment Variables**: Secure API key management
- **Error Handling**: Comprehensive error recovery
- **Logging**: Structured logging for debugging
- **Scalability**: Modular architecture for easy scaling
- **Documentation**: Complete setup and API documentation

### Next Steps for Production
1. **Add Real ML Models**: Install chronos-forecasting for actual predictions
2. **Database Integration**: Replace CSV files with proper database
3. **Authentication**: Add user authentication system
4. **Rate Limiting**: Implement API rate limiting
5. **Monitoring**: Add application monitoring and alerting

## 📝 Project Structure

```
tryp_transit_v0.2/
├── src/                              # Next.js frontend application
│   ├── app/                          # App router pages and API routes
│   │   ├── api/
│   │   │   ├── transit-insights/     # Main API endpoint (Gemini/OpenAI)
│   │   │   └── transit-insights-demo/# Gated schedule examples
│   │   ├── find-rides/               # Main trip planning page
│   │   ├── dashboard/                # User dashboard
│   │   └── ...
│   ├── components/                   # Reusable UI components
│   │   └── ui/                       # Shadcn/ui primitives
│   ├── lib/                          # Utilities and shared code
│   │   └── api/                      # API clients (gemini, openai, tomtom)
│   ├── contexts/                     # React context providers
│   ├── types/                        # TypeScript interfaces
│   ├── __tests__/                    # Jest test suite
│   ├── .env.example                  # Environment template
│   └── package.json
├── model_service/                    # Python Flask ML service
│   ├── app.py                        # Flask server (port 5001)
│   ├── bus_hourly_chronos_t5_tiny.py # Hourly predictions
│   ├── bus_daily_chronos_t5_tiny.py  # Daily predictions
│   ├── data/                         # CSV data files
│   └── requirements.txt              # Pinned Python dependencies
├── start-app.sh                      # Automated startup script
├── stop-app.sh                       # Cleanup script
├── CONTEXT.md                        # Developer/AI context guide
├── CHANGELOG.md                      # Version history
├── REFACTORING_PLAN.md               # Refactoring documentation
└── README.md                         # This file
```

## 🎯 Demo-Ready Features

Set `NEXT_PUBLIC_DEMO_MODE=true` before starting development or building to show **Rush Hour Commute** and **Last Direct Bus**. The examples show exact stops, a service date and a schedule source without calling external providers. Dashboard metrics and rewards in demo mode are illustrative, not observed outcomes. Leave demos off for real rider use.

## 🆘 Troubleshooting

### Common Issues

**Port in use**
```bash
./stop-app.sh  # Only the launcher in this checkout
PORT=3001 ./start-app.sh  # Choose a free web port; Flask is not required
```

**Missing API Keys**
- Edit `src/.env.local` with valid API keys
- The app works without keys but with limited functionality

**Python Dependencies**
```bash
cd model_service
rm -rf venv
python3 -m venv venv
source venv/bin/activate
python -m pip install --upgrade pip setuptools wheel
python -m pip install -r requirements.txt
```

**Frontend Build Issues**
```bash
cd src
rm -rf node_modules
npm install
npm run build
```

---

## 📚 Documentation

| Document | Purpose |
|----------|---------|
| [README.md](./README.md) | Quick start and overview |
| [CONTEXT.md](./CONTEXT.md) | Architecture and code patterns for developers/AI |
| [CHANGELOG.md](./CHANGELOG.md) | Version history and changes |
| [SETUP.md](./SETUP.md) | Detailed installation guide |
| [DEMO_CHECKLIST.md](./DEMO_CHECKLIST.md) | Pilot walkthrough and schedule verification |
| [REFACTORING_PLAN.md](./REFACTORING_PLAN.md) | Technical debt and improvements |

---

Public activation still requires the [pilot acceptance checks](./docs/transit-data-agent/05-decisions-and-review.md).
