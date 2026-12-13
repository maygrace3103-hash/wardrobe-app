import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  HelpCircle,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Wind,
} from 'lucide-react';

import {
  DEFAULT_CITY,
  POPULAR_CITIES,
  fetchCurrentWeather,
  formatTemperature,
  searchCities,
} from '../lib/weatherApi.js';
import { cn } from '../lib/utils.js';
import { Button } from './ui/button.jsx';
import { Input } from './ui/input.jsx';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover.jsx';

const WEATHER_HINT =
  'Погода из Open-Meteo помогает подобрать вещи по температуре и в один клик отфильтровать гардероб на сегодня';

function WeatherGlyph({ icon, className = 'size-8' }) {
  const props = { className, 'aria-hidden': true };

  if (icon === 'clear') return <Sun {...props} />;
  if (icon === 'mostly-clear') return <CloudSun {...props} />;
  if (icon === 'partly-cloudy') return <CloudSun {...props} />;
  if (icon === 'fog') return <CloudFog {...props} />;
  if (icon === 'rain') return <CloudRain {...props} />;
  if (icon === 'snow') return <CloudSnow {...props} />;
  if (icon === 'thunder') return <CloudLightning {...props} />;
  return <Cloud {...props} />;
}

function cityRegion(city) {
  return [city.admin1, city.country]
    .filter(Boolean)
    .filter((part) => part !== city.name)
    .join(', ');
}

export function WeatherWidget({ onApplySeason }) {
  const [city, setCity] = useState(DEFAULT_CITY);
  const [weather, setWeather] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [isCityOpen, setIsCityOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searchStatus, setSearchStatus] = useState('idle');
  const [searchError, setSearchError] = useState('');
  const searchControllerRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setStatus('loading');
    setError('');
    setWeather(null);

    fetchCurrentWeather(city, { signal: controller.signal })
      .then((nextWeather) => {
        if (!active) return;
        setWeather(nextWeather);
        setStatus('ready');
      })
      .catch((fetchError) => {
        if (!active || fetchError?.name === 'AbortError') return;
        setError(
          fetchError?.message ??
            'Не удалось получить погоду. Проверьте интернет и попробуйте ещё раз.',
        );
        setStatus('error');
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [city, reloadKey]);

  useEffect(
    () => () => {
      if (searchControllerRef.current) searchControllerRef.current.abort();
    },
    [],
  );

  function selectCity(nextCity) {
    setCity(nextCity);
    setIsCityOpen(false);
    setQuery('');
    setResults([]);
    setSearchStatus('idle');
    setSearchError('');
  }

  async function handleCitySearch(event) {
    event.preventDefault();

    if (query.trim().length < 2) {
      setSearchError('Введите хотя бы 2 символа.');
      setSearchStatus('idle');
      return;
    }

    if (searchControllerRef.current) searchControllerRef.current.abort();
    const controller = new AbortController();
    searchControllerRef.current = controller;

    setSearchError('');
    setResults([]);
    setSearchStatus('loading');

    try {
      const found = await searchCities(query, { signal: controller.signal });
      setResults(found);
      setSearchStatus(found.length > 0 ? 'ready' : 'empty');
    } catch (searchFailure) {
      if (searchFailure?.name === 'AbortError') return;
      setSearchError(
        searchFailure?.message ?? 'Не удалось найти город. Попробуйте ещё раз.',
      );
      setSearchStatus('error');
    }
  }

  function handleCityOpenChange(open) {
    setIsCityOpen(open);
    if (open) return;

    setQuery('');
    setResults([]);
    setSearchStatus('idle');
    setSearchError('');
  }

  const region = cityRegion(city);

  if (status === 'error' && !weather) {
    return (
      <section
        className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F0F2F6] px-5 py-4"
        aria-label="Погода"
        title={WEATHER_HINT}
      >
        <div className="min-w-0">
          <p className="text-[11px] font-normal uppercase tracking-[0.06em] text-[#525866]">
            Погода · Open-Meteo
          </p>
          <p className="mt-1 text-sm leading-snug text-[#181818]">{error}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setReloadKey((value) => value + 1)}
        >
          <RotateCcw />
          Повторить
        </Button>
      </section>
    );
  }

  if (!weather) {
    return (
      <section
        className="mt-6 flex items-center gap-3 rounded-2xl bg-[#F0F2F6] px-5 py-4"
        aria-label="Погода"
        title={WEATHER_HINT}
      >
        <CloudSun className="size-6 text-[#525866]" aria-hidden="true" />
        <div>
          <p className="text-[11px] font-normal uppercase tracking-[0.06em] text-[#525866]">
            Погода · Open-Meteo
          </p>
          <p className="text-sm text-[#181818]">Смотрим погоду в {city.name}…</p>
        </div>
      </section>
    );
  }

  return (
    <section
      className="mt-6 rounded-2xl bg-[#F0F2F6] px-5 py-4"
      aria-label={`Погода в ${city.name}`}
      title={WEATHER_HINT}
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="min-w-0">
          <Popover open={isCityOpen} onOpenChange={handleCityOpenChange}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#E2E1DD] bg-white px-3 py-1.5 text-left text-[11px] font-medium uppercase tracking-[0.06em] text-[#162238] transition-colors hover:border-[#162238]"
                aria-label="Выбрать город для прогноза"
              >
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{city.name}</span>
                <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border-[#E5E5E2] bg-white p-3 shadow-lg"
            >
              <p className="px-1 text-[11px] font-normal uppercase tracking-[0.06em] text-[#525866]">
                Быстрый выбор
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {POPULAR_CITIES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-xs transition-colors',
                      option.id === city.id
                        ? 'border-[#162238] bg-[#162238] text-white'
                        : 'border-[#E2E1DD] bg-white text-[#181818] hover:border-[#162238]',
                    )}
                    onClick={() => selectCity(option)}
                  >
                    {option.name}
                  </button>
                ))}
              </div>

              <form className="mt-3 flex gap-2" onSubmit={handleCitySearch}>
                <Input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    if (searchError) setSearchError('');
                  }}
                  placeholder="Другой город"
                  aria-label="Найти другой город"
                  className="h-9"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="shrink-0"
                  disabled={
                    searchStatus === 'loading' || query.trim().length < 2
                  }
                >
                  <Search />
                  Найти
                </Button>
              </form>

              {searchStatus === 'loading' ? (
                <p className="mt-2 px-1 text-xs text-[#525866]">Ищем город…</p>
              ) : null}

              {searchError ? (
                <p className="mt-2 px-1 text-xs text-[#B91C1C]" role="alert">
                  {searchError}
                </p>
              ) : null}

              {searchStatus === 'empty' ? (
                <p className="mt-2 px-1 text-xs text-[#525866]">
                  Город не найден. Попробуйте другое написание.
                </p>
              ) : null}

              {results.length > 0 ? (
                <div className="mt-2 max-h-52 overflow-y-auto">
                  {results.map((result) => (
                    <button
                      key={`${result.id}-${result.latitude}-${result.longitude}`}
                      type="button"
                      className="flex w-full flex-col gap-0.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[#F0F2F6]"
                      onClick={() => selectCity(result)}
                    >
                      <span className="truncate text-sm font-medium text-[#181818]">
                        {result.name}
                      </span>
                      <span className="truncate text-[11px] text-[#525866]">
                        {[result.admin1, result.country].filter(Boolean).join(', ') ||
                          'Open-Meteo'}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </PopoverContent>
          </Popover>

          <p className="mt-1 text-[11px] leading-snug text-[#525866]">
            {region || 'Open-Meteo'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <WeatherGlyph icon={weather.descriptor.icon} className="size-9 text-[#162238]" />
          <div>
            <p className="text-[34px] font-light leading-none tracking-[-0.02em] text-[#181818]">
              {formatTemperature(weather.temperature)}
            </p>
            <p className="mt-1 text-[11px] font-normal uppercase tracking-[0.06em] text-[#525866]">
              {weather.descriptor.label}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-1 text-xs text-[#525866]">
          <span>Ощущается {formatTemperature(weather.apparentTemperature)}</span>
          <span className="inline-flex items-center gap-1.5">
            <Wind className="size-3.5" aria-hidden="true" />
            Ветер {Math.round(weather.windSpeed)} м/с
          </span>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-[#E2E1DD] bg-white px-2.5 py-1 text-[11px] font-normal uppercase tracking-[0.06em] text-[#162238]">
            {weather.season.label}
          </span>
          <span className="weather-hint">
            <button
              type="button"
              className="weather-hint__trigger"
              aria-label={WEATHER_HINT}
            >
              <HelpCircle aria-hidden="true" />
            </button>
            <span
              className="weather-hint__bubble"
              role="tooltip"
              aria-hidden="true"
            >
              {WEATHER_HINT}
            </span>
          </span>
          <Button
            type="button"
            size="sm"
            onClick={() => onApplySeason?.(weather.season)}
          >
            <Sparkles />
            Подобрать под погоду
          </Button>
        </div>
      </div>

      <p className="mt-3 border-t border-[#E2E1DD] pt-3 text-sm leading-snug text-[#525866]">
        <span className="font-medium text-[#162238]">{weather.season.label}:</span>{' '}
        {weather.text}
      </p>
    </section>
  );
}
