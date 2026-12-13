// Погодный слой приложения: Open-Meteo без API-ключей.
//
// Геокодинг: https://geocoding-api.open-meteo.com/v1/search
// Текущая погода: https://api.open-meteo.com/v1/forecast
//
// Модуль не знает о React и Supabase: он только получает город и погоду,
// переводит WMO weather_code в понятное описание и предлагает сезон/слои.

export const DEFAULT_CITY = Object.freeze({
  id: 'saint-petersburg',
  name: 'Санкт-Петербург',
  country: 'Россия',
  admin1: 'Санкт-Петербург',
  latitude: 59.9386,
  longitude: 30.3141,
});

export const POPULAR_CITIES = Object.freeze([
  DEFAULT_CITY,
  { id: 'moscow', name: 'Москва', country: 'Россия', admin1: 'Москва', latitude: 55.7558, longitude: 37.6173 },
  { id: 'kazan', name: 'Казань', country: 'Россия', admin1: 'Татарстан', latitude: 55.7963, longitude: 49.1088 },
  { id: 'ekaterinburg', name: 'Екатеринбург', country: 'Россия', admin1: 'Свердловская область', latitude: 56.8389, longitude: 60.6057 },
  { id: 'novosibirsk', name: 'Новосибирск', country: 'Россия', admin1: 'Новосибирская область', latitude: 55.0084, longitude: 82.9357 },
  { id: 'sochi', name: 'Сочи', country: 'Россия', admin1: 'Краснодарский край', latitude: 43.5855, longitude: 39.7231 },
]);

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

const WEATHER_CODES = {
  0: { label: 'Ясно', icon: 'clear' },
  1: { label: 'Преимущественно ясно', icon: 'mostly-clear' },
  2: { label: 'Переменная облачность', icon: 'partly-cloudy' },
  3: { label: 'Пасмурно', icon: 'cloudy' },
  45: { label: 'Туман', icon: 'fog' },
  48: { label: 'Изморозь и туман', icon: 'fog' },
  51: { label: 'Слабая морось', icon: 'rain', isPrecipitation: true },
  53: { label: 'Морось', icon: 'rain', isPrecipitation: true },
  55: { label: 'Сильная морось', icon: 'rain', isPrecipitation: true },
  56: { label: 'Ледяная морось', icon: 'rain', isPrecipitation: true },
  57: { label: 'Сильная ледяная морось', icon: 'rain', isPrecipitation: true },
  61: { label: 'Слабый дождь', icon: 'rain', isPrecipitation: true },
  63: { label: 'Дождь', icon: 'rain', isPrecipitation: true },
  65: { label: 'Сильный дождь', icon: 'rain', isPrecipitation: true },
  66: { label: 'Ледяной дождь', icon: 'rain', isPrecipitation: true },
  67: { label: 'Сильный ледяной дождь', icon: 'rain', isPrecipitation: true },
  71: { label: 'Слабый снег', icon: 'snow', isPrecipitation: true, isSnow: true },
  73: { label: 'Снег', icon: 'snow', isPrecipitation: true, isSnow: true },
  75: { label: 'Сильный снег', icon: 'snow', isPrecipitation: true, isSnow: true },
  77: { label: 'Снежные зёрна', icon: 'snow', isPrecipitation: true, isSnow: true },
  80: { label: 'Слабый ливень', icon: 'rain', isPrecipitation: true },
  81: { label: 'Ливень', icon: 'rain', isPrecipitation: true },
  82: { label: 'Сильный ливень', icon: 'rain', isPrecipitation: true },
  85: { label: 'Снежные заряды', icon: 'snow', isPrecipitation: true, isSnow: true },
  86: { label: 'Сильные снежные заряды', icon: 'snow', isPrecipitation: true, isSnow: true },
  95: { label: 'Гроза', icon: 'thunder', isPrecipitation: true },
  96: { label: 'Гроза с градом', icon: 'thunder', isPrecipitation: true },
  99: { label: 'Сильная гроза с градом', icon: 'thunder', isPrecipitation: true },
};

const FALLBACK_WEATHER = {
  label: 'Погода без описания',
  icon: 'cloudy',
  isPrecipitation: false,
  isSnow: false,
};

export function getWeatherDescriptor(code) {
  return WEATHER_CODES[Number(code)] ?? FALLBACK_WEATHER;
}

// Требование ИДЗ: < +5 — зима, +5..+18 — демисезон, > +18 — лето.
export function getWeatherSeason(temperature) {
  const value = Number(temperature);

  if (!Number.isFinite(value)) {
    return {
      key: 'unknown',
      label: 'Погода',
      seasons: [],
      note: 'Не удалось определить сезон по погоде.',
    };
  }

  if (value < 5) {
    return {
      key: 'winter',
      label: 'Зима',
      seasons: ['winter'],
      note: 'На улице холодно — нужен тёплый верхний слой.',
    };
  }

  if (value <= 18) {
    return {
      key: 'demi',
      label: 'Демисезон',
      seasons: ['spring', 'autumn'],
      note: 'Температура межсезонья — подойдёт лёгкий верхний слой.',
    };
  }

  return {
    key: 'summer',
    label: 'Лето',
    seasons: ['summer'],
    note: 'На улице тепло — плотный верхний слой не нужен.',
  };
}

export function buildWeatherAdvice({
  temperature,
  apparentTemperature,
  weatherCode,
  windSpeed,
}) {
  const descriptor = getWeatherDescriptor(weatherCode);
  const season = getWeatherSeason(temperature);
  const tips = [];

  if (season.key === 'winter') {
    tips.push('Выбирайте тёплый верхний слой — пальто, пуховик или утеплённую куртку.');
  } else if (season.key === 'demi') {
    tips.push('Достаточно лёгкого верхнего слоя — тренча, жакета или кардигана.');
  } else if (season.key === 'summer') {
    tips.push('Хватит лёгкой одежды, плотный верхний слой не нужен.');
  }

  if (descriptor.isSnow) {
    tips.push('Нужна закрытая нескользящая обувь.');
  } else if (descriptor.isPrecipitation) {
    tips.push('Возьмите зонт и закрытую обувь.');
  } else if (Number(temperature) < 12) {
    tips.push('Лучше выбрать закрытую обувь.');
  } else if (Number(temperature) > 20) {
    tips.push('Можно надеть открытую обувь.');
  }

  if (Number(windSpeed) >= 8) {
    tips.push('На улице сильный ветер — добавьте слой и выберите устойчивую обувь.');
  }

  if (
    Number.isFinite(Number(apparentTemperature)) &&
    Number(apparentTemperature) <= Number(temperature) - 3
  ) {
    tips.push('Ощущается заметно прохладнее, чем показывает термометр.');
  } else if (
    Number.isFinite(Number(apparentTemperature)) &&
    Number(apparentTemperature) >= Number(temperature) + 3
  ) {
    tips.push('Ощущается теплее из-за влажности и солнца.');
  }

  return {
    descriptor,
    season,
    tips,
    text: tips.join(' '),
  };
}

function normalizeCity(result) {
  return {
    id: result.id ?? `${result.latitude},${result.longitude}`,
    name: result.name,
    country: result.country ?? '',
    admin1: result.admin1 ?? '',
    latitude: Number(result.latitude),
    longitude: Number(result.longitude),
    timezone: result.timezone ?? null,
  };
}

export async function searchCities(query, { signal } = {}) {
  const name = String(query ?? '').trim();
  if (name.length < 2) return [];

  const url = new URL(GEOCODING_URL);
  url.searchParams.set('name', name);
  url.searchParams.set('count', '8');
  url.searchParams.set('language', 'ru');
  url.searchParams.set('format', 'json');

  let response;
  try {
    response = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Не удалось связаться с сервисом поиска городов. Проверьте интернет.');
  }

  if (!response.ok) {
    throw new Error('Сервис поиска городов временно недоступен. Попробуйте позже.');
  }

  const data = await response.json();
  return (data.results ?? [])
    .map(normalizeCity)
    .filter(
      (city) =>
        city.name &&
        Number.isFinite(city.latitude) &&
        Number.isFinite(city.longitude),
    );
}

export async function fetchCurrentWeather(city, { signal } = {}) {
  const latitude = Number(city?.latitude);
  const longitude = Number(city?.longitude);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('Не удалось определить координаты города.');
  }

  const url = new URL(FORECAST_URL);
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,weather_code,wind_speed_10m',
  );
  url.searchParams.set('wind_speed_unit', 'ms');
  url.searchParams.set('timezone', 'auto');

  let response;
  try {
    response = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Не удалось получить погоду. Проверьте интернет и попробуйте ещё раз.');
  }

  if (!response.ok) {
    throw new Error('Open-Meteo временно недоступен. Попробуйте ещё раз через минуту.');
  }

  const data = await response.json();
  const current = data.current ?? {};
  const temperature = Number(current.temperature_2m);

  if (!Number.isFinite(temperature)) {
    throw new Error('Погодный сервис вернул неполные данные. Попробуйте ещё раз.');
  }

  const apparentTemperature = Number.isFinite(Number(current.apparent_temperature))
    ? Number(current.apparent_temperature)
    : temperature;
  const weatherCode = Number.isFinite(Number(current.weather_code))
    ? Number(current.weather_code)
    : 3;
  const windSpeed = Number.isFinite(Number(current.wind_speed_10m))
    ? Number(current.wind_speed_10m)
    : 0;

  const advice = buildWeatherAdvice({
    temperature,
    apparentTemperature,
    weatherCode,
    windSpeed,
  });

  return {
    city: normalizeCity({
      ...city,
      latitude,
      longitude,
    }),
    temperature,
    apparentTemperature,
    weatherCode,
    windSpeed,
    observedAt: current.time ?? null,
    fetchedAt: new Date().toISOString(),
    ...advice,
  };
}

export function formatTemperature(value, { withSign = true } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';

  const rounded = Math.round(number);
  if (!withSign) return `${rounded}°`;
  return `${rounded > 0 ? '+' : ''}${rounded}°`;
}
