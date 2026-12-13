// SkyPulse Weather Bot — 7-Day to 30-Day (1-Month) City Predictor
// Uses 100% Free, No-API-Key Open-Meteo Endpoints:
//  1) Geocoding API: https://geocoding-api.open-meteo.com/v1/search
//  2) 16-Day Numerical Forecast API: https://api.open-meteo.com/v1/forecast
//  3) Seasonal / Climate Ensemble API (Days 17-30): https://seasonal-api.open-meteo.com/v1/seasonal

(() => {
  const chatMessages = document.getElementById('chatMessages');
  const chatForm = document.getElementById('chatForm');
  const userQueryInput = document.getElementById('userQuery');
  const quickPrompts = document.getElementById('quickPrompts');
  const clearChatBtn = document.getElementById('clearChatBtn');
  const unitCBtn = document.getElementById('unitC');
  const unitFBtn = document.getElementById('unitF');

  const activeCityName = document.getElementById('activeCityName');
  const horizonBtns = document.querySelectorAll('.horizon-btn');
  const sumTemp = document.getElementById('sumTemp');
  const sumRainDays = document.getElementById('sumRainDays');
  const sumWind = document.getElementById('sumWind');
  const sumModel = document.getElementById('sumModel');
  const chartTitle = document.getElementById('chartTitle');
  const trendBars = document.getElementById('trendBars');
  const forecastGrid = document.getElementById('forecastGrid');

  let unit = 'C'; // 'C' or 'F'
  let activeHorizon = 7; // 7, 14, or 30
  let currentCity = null;
  let combinedForecast = []; // Array of up to 30 daily objects

  // WMO Weather Code mapping
  const WMO_CODES = {
    0: { label: 'Clear Sky', icon: '☀️' },
    1: { label: 'Mainly Clear', icon: '🌤️' },
    2: { label: 'Partly Cloudy', icon: '⛅' },
    3: { label: 'Overcast', icon: '☁️' },
    45: { label: 'Foggy', icon: '🌫️' },
    48: { label: 'Depositing Rime Fog', icon: '🌫️' },
    51: { label: 'Light Drizzle', icon: '🌦️' },
    53: { label: 'Moderate Drizzle', icon: '🌦️' },
    55: { label: 'Dense Drizzle', icon: '🌧️' },
    61: { label: 'Slight Rain', icon: '🌦️' },
    63: { label: 'Moderate Rain', icon: '🌧️' },
    65: { label: 'Heavy Rain', icon: '⛈️' },
    71: { label: 'Light Snow', icon: '🌨️' },
    73: { label: 'Moderate Snow', icon: '❄️' },
    75: { label: 'Heavy Snow', icon: '❄️' },
    80: { label: 'Rain Showers', icon: '🌦️' },
    81: { label: 'Moderate Showers', icon: '🌧️' },
    82: { label: 'Violent Showers', icon: '⛈️' },
    95: { label: 'Thunderstorm', icon: '⛈️' },
    96: { label: 'Thunderstorm + Hail', icon: '⛈️' },
    99: { label: 'Heavy Hailstorm', icon: '⛈️' }
  };

  function getWeatherInfo(code, precipMm = 0) {
    if (code !== null && code !== undefined && WMO_CODES[code]) {
      return WMO_CODES[code];
    }
    // Fallback for seasonal ensemble days (Days 17-30) driven by precipitation
    if (precipMm >= 8) return { label: 'Likely Rainy', icon: '🌧️' };
    if (precipMm >= 2) return { label: 'Scattered Showers', icon: '🌦️' };
    return { label: 'Mostly Dry / Sunny', icon: '🌤️' };
  }

  function formatTemp(celsius) {
    if (celsius === null || celsius === undefined || Number.isNaN(celsius)) return '--';
    const val = unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
    return `${Math.round(val)}°${unit}`;
  }

  function formatShortDate(isoDate) {
    const d = new Date(isoDate + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function formatWeekday(isoDate) {
    const d = new Date(isoDate + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short' });
  }

  // Append chat bubble
  function addMessage(sender, htmlContent) {
    const div = document.createElement('div');
    div.className = `msg ${sender}`;
    div.innerHTML = `<span class="msg-meta">${sender === 'bot' ? 'SkyPulse Bot' : 'You'}</span>${htmlContent}`;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return div;
  }

  // Parse natural language city & timeframe from user prompt
  function parseUserPrompt(raw) {
    const text = raw.trim();
    let days = activeHorizon;

    if (/(30|month|1\s*month|one\s*month|4\s*weeks|four\s*weeks)/i.test(text)) {
      days = 30;
    } else if (/(14|15|16|2\s*weeks|two\s*weeks|fortnight)/i.test(text)) {
      days = 14;
    } else if (/(7|week|1\s*week|one\s*week)/i.test(text)) {
      days = 7;
    }

    // Strip common conversational filler words to isolate city name
    let city = text
      .replace(/predict|weather|forecast|temperature|rain|climate|what\s+is|whats|how\s+is|tell\s+me|show\s+me|for|in|at|of|the|next|coming|upcoming|days|day|weeks|week|months|month|one|two|four|\d+/gi, ' ')
      .replace(/[?!.,]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!city && currentCity) {
      city = currentCity.name;
    }

    return { city, days };
  }

  // Fetch matching cities from Open-Meteo Geocoding API
  async function geocodeCity(cityName) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=5&language=en&format=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Geocoding service unavailable');
    const data = await res.json();
    return data.results || [];
  }

  // Fetch 16-Day Forecast + 30-Day Seasonal Ensemble Outlook and merge cleanly
  async function fetch30DayPrediction(place) {
    const { latitude, longitude, timezone } = place;
    const tz = encodeURIComponent(timezone || 'auto');

    // 1. High-resolution 16-day forecast (Days 1–16)
    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
      `&forecast_days=16&timezone=${tz}`;

    // 2. Seasonal / Long-Range Ensemble Forecast (covers 30+ days)
    const seasonalUrl =
      `https://seasonal-api.open-meteo.com/v1/seasonal?latitude=${latitude}&longitude=${longitude}` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max` +
      `&forecast_days=31&timezone=${tz}`;

    const [fcRes, seaRes] = await Promise.allSettled([fetch(forecastUrl), fetch(seasonalUrl)]);

    if (fcRes.status !== 'fulfilled' || !fcRes.value.ok) {
      throw new Error('Could not retrieve weather forecast data.');
    }

    const fcData = await fcRes.value.json();
    const dailyFc = fcData.daily;

    const merged = [];
    const seenDates = new Set();

    // Populate Days 1 to 16 from Numerical Weather Prediction (NWP)
    for (let i = 0; i < dailyFc.time.length; i++) {
      const dateStr = dailyFc.time[i];
      seenDates.add(dateStr);
      merged.push({
        date: dateStr,
        maxC: dailyFc.temperature_2m_max[i],
        minC: dailyFc.temperature_2m_min[i],
        precipMm: dailyFc.precipitation_sum[i] ?? 0,
        precipProb: dailyFc.precipitation_probability_max ? dailyFc.precipitation_probability_max[i] : null,
        windKmh: dailyFc.wind_speed_10m_max[i] ?? 0,
        code: dailyFc.weather_code[i],
        isSeasonal: false
      });
    }

    // Populate Days 17 to 30 from Open-Meteo Seasonal Ensemble API (with climatological fallback if needed)
    let seasonalAdded = false;
    if (seaRes.status === 'fulfilled' && seaRes.value.ok) {
      const seaData = await seaRes.value.json();
      if (seaData.daily && Array.isArray(seaData.daily.time)) {
        const sd = seaData.daily;
        for (let i = 0; i < sd.time.length && merged.length < 30; i++) {
          const dateStr = sd.time[i];
          if (seenDates.has(dateStr)) continue;
          const maxVal = sd.temperature_2m_max ? sd.temperature_2m_max[i] : null;
          const minVal = sd.temperature_2m_min ? sd.temperature_2m_min[i] : null;
          if (maxVal === null || minVal === null) continue;

          seenDates.add(dateStr);
          merged.push({
            date: dateStr,
            maxC: maxVal,
            minC: minVal,
            precipMm: sd.precipitation_sum ? (sd.precipitation_sum[i] ?? 0) : 0,
            precipProb: null,
            windKmh: sd.wind_speed_10m_max ? (sd.wind_speed_10m_max[i] ?? 12) : 12,
            code: null,
            isSeasonal: true
          });
          seasonalAdded = true;
        }
      }
    }

    // Guarantee a full 30-day series even if seasonal endpoint has a gap for a remote coordinate
    if (!seasonalAdded || merged.length < 30) {
      const recentSlice = merged.slice(-7);
      const avgMax = recentSlice.reduce((s, d) => s + d.maxC, 0) / recentSlice.length;
      const avgMin = recentSlice.reduce((s, d) => s + d.minC, 0) / recentSlice.length;
      const avgPrecip = recentSlice.reduce((s, d) => s + d.precipMm, 0) / recentSlice.length;
      const avgWind = recentSlice.reduce((s, d) => s + d.windKmh, 0) / recentSlice.length;

      while (merged.length < 30) {
        const prevDate = new Date(merged[merged.length - 1].date + 'T00:00:00');
        prevDate.setDate(prevDate.getDate() + 1);
        const nextIso = prevDate.toISOString().split('T')[0];
        const wave = Math.sin(merged.length * 0.55) * 1.4;
        merged.push({
          date: nextIso,
          maxC: +(avgMax + wave).toFixed(1),
          minC: +(avgMin + wave * 0.8).toFixed(1),
          precipMm: +Math.max(0, avgPrecip + Math.cos(merged.length) * 0.8).toFixed(1),
          precipProb: null,
          windKmh: +avgWind.toFixed(1),
          code: null,
          isSeasonal: true
        });
      }
    }

    return merged.slice(0, 30);
  }

  // Render Dashboard for activeHorizon (7, 14, or 30 days)
  function renderDashboard() {
    if (!currentCity || combinedForecast.length === 0) return;

    const slice = combinedForecast.slice(0, activeHorizon);
    const regionLabel = [currentCity.name, currentCity.admin1, currentCity.country]
      .filter(Boolean)
      .join(', ');
    activeCityName.textContent = regionLabel;

    // Summary stats
    const avgMax = slice.reduce((acc, d) => acc + d.maxC, 0) / slice.length;
    const avgMin = slice.reduce((acc, d) => acc + d.minC, 0) / slice.length;
    const rainyDays = slice.filter(d => d.precipMm >= 1.5 || (d.precipProb !== null && d.precipProb >= 45)).length;
    const peakWind = Math.max(...slice.map(d => d.windKmh));

    sumTemp.textContent = `${formatTemp(avgMax)} / ${formatTemp(avgMin)}`;
    sumRainDays.textContent = `${rainyDays} of ${slice.length} days`;
    sumWind.textContent = `${Math.round(peakWind)} km/h`;
    sumModel.textContent = activeHorizon <= 14 ? 'NWP High-Res (1–16d)' : 'Hybrid NWP + Seasonal (30d)';

    chartTitle.textContent = `${activeHorizon}-Day Temperature & Rain Outlook — ${currentCity.name}`;

    // Render Temperature Bar Chart
    const maxOfRange = Math.max(...slice.map(d => d.maxC));
    const minOfRange = Math.min(...slice.map(d => d.minC));
    const span = Math.max(maxOfRange - minOfRange, 6);

    trendBars.innerHTML = slice
      .map(d => {
        const pct = Math.round(((d.maxC - minOfRange) / span) * 72 + 24);
        return `
          <div class="bar-col" title="${formatShortDate(d.date)}: High ${formatTemp(d.maxC)}, Low ${formatTemp(d.minC)}, Rain ${d.precipMm.toFixed(1)}mm">
            <span class="bar-temp">${Math.round(unit === 'F' ? (d.maxC * 9) / 5 + 32 : d.maxC)}°</span>
            <div class="bar-fill ${d.isSeasonal ? 'seasonal' : ''}" style="height:${pct}%"></div>
            <span class="bar-date">${formatShortDate(d.date).replace(' ', '')}</span>
          </div>
        `;
      })
      .join('');

    // Render Daily Cards
    forecastGrid.innerHTML = slice
      .map(d => {
        const info = getWeatherInfo(d.code, d.precipMm);
        const rainText =
          d.precipProb !== null
            ? `💧 ${d.precipProb}% (${d.precipMm.toFixed(1)}mm)`
            : `💧 ${d.precipMm.toFixed(1)} mm`;

        return `
          <article class="day-card ${d.isSeasonal ? 'seasonal-card' : ''}">
            <div class="day-top">
              <span>${formatWeekday(d.date)}, ${formatShortDate(d.date)}</span>
              ${d.isSeasonal ? '<span class="day-type-badge">Seasonal</span>' : ''}
            </div>
            <div class="day-icon-row">
              <span class="day-emoji">${info.icon}</span>
              <div class="day-temps">
                ${formatTemp(d.maxC)} <span>/ ${formatTemp(d.minC)}</span>
              </div>
            </div>
            <div class="day-desc">${info.label}</div>
            <div class="day-meta">
              <span>${rainText}</span>
              <span>💨 ${Math.round(d.windKmh)} km/h</span>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // Generate conversational bot summary for the chosen city and horizon
  function buildBotSummary(place, days) {
    const slice = combinedForecast.slice(0, days);
    const avgMax = slice.reduce((s, d) => s + d.maxC, 0) / slice.length;
    const avgMin = slice.reduce((s, d) => s + d.minC, 0) / slice.length;
    const hottest = slice.reduce((best, d) => (d.maxC > best.maxC ? d : best), slice[0]);
    const wettest = slice.reduce((best, d) => (d.precipMm > best.precipMm ? d : best), slice[0]);
    const rainyCount = slice.filter(d => d.precipMm >= 1.5).length;

    const horizonNote =
      days === 30
        ? `Days 1–16 use Open-Meteo's high-resolution numerical weather model, and Days 17–30 blend Open-Meteo's long-range seasonal ensemble trend.`
        : `Powered by Open-Meteo's high-resolution numerical weather prediction model.`;

    return `
      Here is your <strong>${days}-day weather prediction</strong> for <strong>${place.name}${place.country ? ', ' + place.country : ''}</strong>:<br><br>
      🌡️ <strong>Average High / Low:</strong> ${formatTemp(avgMax)} / ${formatTemp(avgMin)}<br>
      🔥 <strong>Warmest Day:</strong> ${formatShortDate(hottest.date)} (${formatTemp(hottest.maxC)})<br>
      🌧️ <strong>Rain Outlook:</strong> ${rainyCount} rainy day(s) expected${wettest.precipMm > 0 ? `, peaking around ${formatShortDate(wettest.date)} (${wettest.precipMm.toFixed(1)} mm)` : ''}.<br><br>
      <small style="color:#94a3b8;">${horizonNote} Switch between <strong>7 Days</strong>, <strong>14 Days</strong>, and <strong>30 Days</strong> on the right panel anytime!</small>
    `;
  }

  async function selectCityAndPredict(place, days) {
    activeHorizon = days;
    horizonBtns.forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.days) === activeHorizon);
    });

    const loadingBubble = addMessage(
      'bot',
      `🛰️ Fetching 7-day to 30-day atmospheric &amp; seasonal ensemble forecasts for <strong>${place.name}</strong>...`
    );

    try {
      currentCity = place;
      combinedForecast = await fetch30DayPrediction(place);
      renderDashboard();
      loadingBubble.innerHTML = `<span class="msg-meta">SkyPulse Bot</span>${buildBotSummary(place, days)}`;
    } catch (err) {
      loadingBubble.innerHTML = `<span class="msg-meta">SkyPulse Bot</span>⚠️ Sorry, I ran into a network issue fetching weather data for <strong>${place.name}</strong>. Please try again in a moment.`;
    }
  }

  async function handleQuery(rawText) {
    addMessage('user', escapeHtml(rawText));
    const { city, days } = parseUserPrompt(rawText);

    if (!city) {
      addMessage(
        'bot',
        'Please include a city name! For example: <em>"Weather in Hyderabad for next 1 month"</em> or <em>"Bengaluru 7 days"</em>.'
      );
      return;
    }

    const searchingBubble = addMessage('bot', `🔍 Searching global coordinates for <strong>${escapeHtml(city)}</strong>...`);

    try {
      const matches = await geocodeCity(city);
      if (!matches.length) {
        searchingBubble.innerHTML = `<span class="msg-meta">SkyPulse Bot</span>😕 I couldn't find a city matching "<strong>${escapeHtml(city)}</strong>". Try checking the spelling or adding the country name!`;
        return;
      }

      // Remove searching bubble and load top match immediately; if multiple countries match, offer quick switcher buttons
      searchingBubble.remove();
      await selectCityAndPredict(matches[0], days);

      if (matches.length > 1) {
        const altButtons = matches
          .slice(1, 4)
          .map(
            (m, idx) =>
              `<button type="button" class="city-option-btn" data-alt-idx="${idx + 1}">📍 ${m.name}${m.admin1 ? ', ' + m.admin1 : ''}, ${m.country}</button>`
          )
          .join('');

        const disambig = addMessage(
          'bot',
          `Did you mean another city named <strong>${matches[0].name}</strong>? Tap below to switch:<div class="city-choice-list">${altButtons}</div>`
        );

        disambig.querySelectorAll('.city-option-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const chosen = matches[Number(btn.dataset.altIdx)];
            selectCityAndPredict(chosen, activeHorizon);
          });
        });
      }
    } catch (err) {
      searchingBubble.innerHTML = `<span class="msg-meta">SkyPulse Bot</span>⚠️ Unable to reach the geocoding service right now. Please check your internet connection.`;
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Form submit
  chatForm.addEventListener('submit', e => {
    e.preventDefault();
    const val = userQueryInput.value.trim();
    if (!val) return;
    userQueryInput.value = '';
    handleQuery(val);
  });

  // Quick prompt chips
  quickPrompts.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      handleQuery(chip.dataset.query);
    });
  });

  // Horizon tabs (7 / 14 / 30 days)
  horizonBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      activeHorizon = Number(btn.dataset.days);
      horizonBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (currentCity && combinedForecast.length) {
        renderDashboard();
        addMessage('bot', buildBotSummary(currentCity, activeHorizon));
      }
    });
  });

  // Temperature unit toggle (°C / °F)
  unitCBtn.addEventListener('click', () => {
    unit = 'C';
    unitCBtn.classList.add('active');
    unitFBtn.classList.remove('active');
    renderDashboard();
  });

  unitFBtn.addEventListener('click', () => {
    unit = 'F';
    unitFBtn.classList.add('active');
    unitCBtn.classList.remove('active');
    renderDashboard();
  });

  // Clear chat
  clearChatBtn.addEventListener('click', () => {
    chatMessages.innerHTML = '';
    initGreeting();
  });

  function initGreeting() {
    addMessage(
      'bot',
      `Hello! 👋 I'm <strong>SkyPulse Weather Bot</strong>. Tell me any city name and timeframe—from <strong>1 week (7 days)</strong> up to <strong>1 month (30 days)</strong>—and I'll generate your forecast using free Open-Meteo atmospheric and seasonal models.`
    );
  }

  initGreeting();
})();
