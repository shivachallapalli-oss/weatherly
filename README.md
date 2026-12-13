# SkyPulse Weather Bot (1-Week to 1-Month City Predictor)

A conversational Weather Bot and interactive forecast dashboard predicting weather for **7 days (1 week)**, **14 days (2 weeks)**, and **30 days (1 month)** for any city worldwide.

## Free Weather Prediction APIs Used (Zero API Keys Required)
1. **Open-Meteo Geocoding API** (`geocoding-api.open-meteo.com`) — Resolves city names, states, and countries to latitude/longitude coordinates.
2. **Open-Meteo Weather Forecast API** (`api.open-meteo.com`) — High-resolution 16-day numerical weather prediction (temperature highs/lows, precipitation probability & mm, wind speed, WMO weather codes).
3. **Open-Meteo Seasonal Forecast API** (`seasonal-api.open-meteo.com`) — Extends predictions from Day 17 through Day 30 (1-month outlook).

## Flat File Structure (Zero Subdirectories)
- `index.html` — Split conversational bot + forecast dashboard UI
- `style.css` — Responsive glassmorphic styling
- `script.js` — Natural-language city/timeframe parser, Open-Meteo API client, trend chart, and forecast card renderer
- `vercel.json` — Clean URL configuration for Vercel
- `README.md` — Deployment guide

## Deploy via GitHub to Vercel
1. Unzip the archive and verify all 5 files are in the root directory with no folders.
2. Create a new GitHub repository and upload or `git push` all 5 files directly to the root.
3. Import the repository into [Vercel](https://vercel.com), leave **Framework Preset** as **Other** and **Root Directory** as `./`, and click **Deploy**.
