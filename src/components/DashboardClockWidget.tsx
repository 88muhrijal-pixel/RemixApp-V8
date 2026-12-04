import { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';

const CLOCK_FORMAT_STORAGE_KEY = 'inventa_dashboard_clock_24h_v1';

function getIndonesianGreeting(hour: number): string {
  if (hour >= 4 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

function getIsoWeekNumber(date: Date): number {
  const target = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff =
    date.getTime() -
    start.getTime() +
    (start.getTimezoneOffset() - date.getTimezoneOffset()) * 60 * 1000;
  return Math.floor(diff / 86400000);
}

function getIndonesianTimezoneLabel(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset();
  if (offsetMinutes === 420) return 'WIB (UTC+7)';
  if (offsetMinutes === 480) return 'WITA (UTC+8)';
  if (offsetMinutes === 540) return 'WIT (UTC+9)';

  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absMins = Math.abs(offsetMinutes);
  const hours = Math.floor(absMins / 60);
  const mins = absMins % 60;
  const utcLabel =
    mins > 0
      ? `UTC${sign}${hours}:${String(mins).padStart(2, '0')}`
      : `UTC${sign}${hours}`;

  try {
    const shortZone = new Intl.DateTimeFormat('id-ID', {
      timeZoneName: 'short',
    })
      .formatToParts(date)
      .find((part) => part.type === 'timeZoneName')?.value;
    if (shortZone && !shortZone.startsWith('GMT')) {
      return `${shortZone} (${utcLabel})`;
    }
  } catch {
    // ignore
  }
  return utcLabel;
}

export function DashboardClockWidget({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [use24Hour, setUse24Hour] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem(CLOCK_FORMAT_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    let intervalId: number | undefined;
    const updateNow = () => setNow(new Date());
    const msUntilNextSecond = 1000 - (Date.now() % 1000);

    const alignTimeout = window.setTimeout(() => {
      updateNow();
      intervalId = window.setInterval(updateNow, 1000);
    }, msUntilNextSecond);

    return () => {
      window.clearTimeout(alignTimeout);
      if (intervalId !== undefined) {
        window.clearInterval(intervalId);
      }
    };
  }, []);

  const handleToggleFormat = (next24h: boolean) => {
    setUse24Hour(next24h);
    try {
      localStorage.setItem(CLOCK_FORMAT_STORAGE_KEY, String(next24h));
    } catch {
      // ignore
    }
  };

  const hours24 = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const displayHour = use24Hour
    ? String(hours24).padStart(2, '0')
    : String(hours24 % 12 || 12).padStart(2, '0');
  const amPmLabel = hours24 >= 12 ? 'PM' : 'AM';

  const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;

  const dateSummary = useMemo(() => {
    const fullDate = new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);

    const isoWeek = getIsoWeekNumber(now);
    const dayOfYear = getDayOfYear(now);
    const timezoneLabel = getIndonesianTimezoneLabel(now);

    return {
      fullDate,
      isoWeek,
      dayOfYear,
      timezoneLabel,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey]);

  const greetingText = getIndonesianGreeting(hours24);

  return (
    <section
      aria-label="Widget Jam & Tanggal Responsif"
      className={`relative overflow-hidden rounded-2xl border border-slate-200/85 bg-white px-5 py-4 transition-colors dark:border-slate-800 dark:bg-slate-900 ${compact ? 'h-full' : ''}`}
    >
      <div
        className={`flex flex-col gap-4 ${
          compact ? '' : 'lg:flex-row lg:items-center lg:justify-between lg:gap-8'
        }`}
      >
        {/* Left: Date Information */}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700 dark:text-sky-400">
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{greetingText}</span>
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">
              Minggu {dateSummary.isoWeek}
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">
              Hari ke-{dateSummary.dayOfYear}
            </span>
          </div>

          <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
            {dateSummary.fullDate}
          </h2>
        </div>

        {/* Hairline Divider + Right: Seamless High-Contrast Tabular Clock */}
        <div
          className={`flex flex-col gap-2.5 border-t border-slate-200/80 pt-4 dark:border-slate-800 ${
            compact
              ? ''
              : 'lg:items-end lg:border-t-0 lg:border-l lg:border-slate-200/80 lg:pt-0 lg:pl-8'
          }`}
        >
          <div className="flex items-center justify-between gap-3 lg:justify-end">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
              <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                {dateSummary.timezoneLabel}
              </span>
            </span>

            <div
              role="group"
              aria-label="Format waktu jam"
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200/90 bg-slate-100/90 p-0.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <button
                type="button"
                onClick={() => handleToggleFormat(true)}
                aria-pressed={use24Hour}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  use24Hour
                    ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                24J
              </button>
              <button
                type="button"
                onClick={() => handleToggleFormat(false)}
                aria-pressed={!use24Hour}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !use24Hour
                    ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                12J
              </button>
            </div>
          </div>

          <div
            className="flex items-baseline gap-0.5 font-mono tabular-nums tracking-tight"
            aria-live="off"
          >
            <span className="text-4xl sm:text-[42px] font-bold leading-none text-slate-900 dark:text-white">
              {displayHour}
            </span>
            <span className="text-3xl sm:text-4xl font-semibold leading-none text-blue-600 dark:text-sky-400 px-0.5">
              :
            </span>
            <span className="text-4xl sm:text-[42px] font-bold leading-none text-slate-900 dark:text-white">
              {minutes}
            </span>
            <span className="text-2xl sm:text-3xl font-medium leading-none text-slate-300 dark:text-slate-600 px-0.5">
              :
            </span>
            <span className="text-2xl sm:text-[26px] font-medium leading-none text-slate-500 dark:text-slate-400">
              {seconds}
            </span>
            {!use24Hour && (
              <span className="ml-2 text-xs font-semibold tracking-wider text-blue-700 dark:text-sky-400 self-end pb-1">
                {amPmLabel}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
