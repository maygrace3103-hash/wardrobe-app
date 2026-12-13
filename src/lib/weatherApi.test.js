import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildWeatherAdvice,
  fetchCurrentWeather,
  formatTemperature,
  getWeatherDescriptor,
  getWeatherSeason,
  searchCities,
} from './weatherApi.js';

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('weatherApi: сезон и описание', () => {
  it('переводит температуру в winter / demi / summer на границах', () => {
    expect(getWeatherSeason(4.9)).toMatchObject({
      key: 'winter',
      label: 'Зима',
      seasons: ['winter'],
    });
    expect(getWeatherSeason(5)).toMatchObject({
      key: 'demi',
      label: 'Демисезон',
      seasons: ['spring', 'autumn'],
    });
    expect(getWeatherSeason(18)).toMatchObject({
      key: 'demi',
      seasons: ['spring', 'autumn'],
    });
    expect(getWeatherSeason(18.1)).toMatchObject({
      key: 'summer',
      label: 'Лето',
      seasons: ['summer'],
    });
    expect(getWeatherSeason(Number.NaN)).toMatchObject({
      key: 'unknown',
      seasons: [],
    });
  });

  it('описывает известные WMO-коды и даёт безопасный fallback', () => {
    expect(getWeatherDescriptor(0)).toMatchObject({
      label: 'Ясно',
      icon: 'clear',
    });
    expect(getWeatherDescriptor(0).isPrecipitation).toBeFalsy();
    expect(getWeatherDescriptor(0).isSnow).toBeFalsy();
    expect(getWeatherDescriptor(61)).toMatchObject({
      label: 'Слабый дождь',
      icon: 'rain',
      isPrecipitation: true,
    });
    expect(getWeatherDescriptor(61).isSnow).toBeFalsy();
    expect(getWeatherDescriptor(73)).toMatchObject({
      label: 'Снег',
      icon: 'snow',
      isPrecipitation: true,
      isSnow: true,
    });
    expect(getWeatherDescriptor(95)).toMatchObject({
      label: 'Гроза',
      icon: 'thunder',
      isPrecipitation: true,
    });
    expect(getWeatherDescriptor(999)).toMatchObject({
      label: 'Погода без описания',
      icon: 'cloudy',
      isPrecipitation: false,
      isSnow: false,
    });
  });
});

describe('weatherApi: рекомендации', () => {
  it('советует тёплый слой и нескользящую обувь в снег', () => {
    const advice = buildWeatherAdvice({
      temperature: -5,
      apparentTemperature: -10,
      weatherCode: 73,
      windSpeed: 3,
    });

    expect(advice.season.key).toBe('winter');
    expect(advice.text).toContain('тёплый верхний слой');
    expect(advice.text).toContain('нескользящая обувь');
    expect(advice.text).toContain('прохладнее');
  });

  it('советует лёгкий слой, зонт и закрытую обувь в демисезонный дождь', () => {
    const advice = buildWeatherAdvice({
      temperature: 10,
      apparentTemperature: 10,
      weatherCode: 61,
      windSpeed: 4,
    });

    expect(advice.season.key).toBe('demi');
    expect(advice.text).toContain('лёгкого верхнего слоя');
    expect(advice.text).toContain('зонт');
    expect(advice.text).toContain('закрытую обувь');
  });

  it('советует лёгкую одежду и открытую обувь в тёплый день, но учитывает ветер', () => {
    const advice = buildWeatherAdvice({
      temperature: 25,
      apparentTemperature: 25,
      weatherCode: 0,
      windSpeed: 9,
    });

    expect(advice.season.key).toBe('summer');
    expect(advice.text).toContain('Хватит лёгкой одежды');
    expect(advice.text).toContain('открытую обувь');
    expect(advice.text).toContain('сильный ветер');
  });
});

describe('weatherApi: запрос погоды', () => {
  it('запрашивает текущую погоду и маппит поля Open-Meteo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        current: {
          time: '2026-12-13T04:45',
          temperature_2m: -3.7,
          apparent_temperature: -9,
          weather_code: 73,
          wind_speed_10m: 4.6,
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const weather = await fetchCurrentWeather({
      id: 'saint-petersburg',
      name: 'Санкт-Петербург',
      latitude: 59.9386,
      longitude: 30.3141,
    });

    const requestUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(requestUrl.origin).toBe('https://api.open-meteo.com');
    expect(requestUrl.searchParams.get('latitude')).toBe('59.9386');
    expect(requestUrl.searchParams.get('longitude')).toBe('30.3141');
    expect(requestUrl.searchParams.get('wind_speed_unit')).toBe('ms');
    expect(requestUrl.searchParams.get('current')).toContain('temperature_2m');

    expect(weather).toMatchObject({
      temperature: -3.7,
      apparentTemperature: -9,
      weatherCode: 73,
      windSpeed: 4.6,
      observedAt: '2026-12-13T04:45',
    });
    expect(weather.descriptor.label).toBe('Снег');
    expect(weather.season.key).toBe('winter');
    expect(weather.text).toContain('тёплый верхний слой');
  });

  it('показывает понятную ошибку при HTTP-ошибке и сетевом сбое', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({}, { ok: false, status: 503 })),
    );
    await expect(
      fetchCurrentWeather({ latitude: 59.9, longitude: 30.3 }),
    ).rejects.toThrow('Open-Meteo временно недоступен');

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    await expect(
      fetchCurrentWeather({ latitude: 59.9, longitude: 30.3 }),
    ).rejects.toThrow('Не удалось получить погоду');
  });

  it('не принимает неполный current без температуры', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ current: {} })),
    );

    await expect(
      fetchCurrentWeather({ latitude: 59.9, longitude: 30.3 }),
    ).rejects.toThrow('Погодный сервис вернул неполные данные');
  });

  it('форматирует температуру и не показывает NaN', () => {
    expect(formatTemperature(18)).toBe('+18°');
    expect(formatTemperature(-3.7)).toBe('-4°');
    expect(formatTemperature(0)).toBe('0°');
    expect(formatTemperature(Number.NaN)).toBe('—');
    expect(formatTemperature(18, { withSign: false })).toBe('18°');
  });
});

describe('weatherApi: поиск города', () => {
  it('не делает запрос для пустой или слишком короткой строки', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(searchCities('')).resolves.toEqual([]);
    await expect(searchCities(' М ')).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('нормализует результаты геокодинга и передаёт параметры запроса', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        results: [
          {
            id: 524901,
            name: 'Москва',
            country: 'Россия',
            admin1: 'Москва',
            latitude: 55.75204,
            longitude: 37.61781,
          },
          {
            name: 'Без координат',
            country: 'Россия',
          },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const cities = await searchCities('Москва');

    const requestUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(requestUrl.searchParams.get('name')).toBe('Москва');
    expect(requestUrl.searchParams.get('count')).toBe('8');
    expect(requestUrl.searchParams.get('language')).toBe('ru');
    expect(requestUrl.searchParams.get('format')).toBe('json');

    expect(cities).toHaveLength(1);
    expect(cities[0]).toMatchObject({
      id: 524901,
      name: 'Москва',
      country: 'Россия',
      admin1: 'Москва',
      latitude: 55.75204,
      longitude: 37.61781,
    });
  });

  it('возвращает ошибку при сбое геокодинга', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({}, { ok: false, status: 500 })),
    );
    await expect(searchCities('Москва')).rejects.toThrow(
      'Сервис поиска городов временно недоступен',
    );
  });
});
