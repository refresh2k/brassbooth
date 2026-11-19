/**
 * Birth-time → UTC resolution, fully on-device.
 *
 * City mode resolves the UTC offset for an IANA time zone at the birth
 * instant via the platform Intl database (handles historical DST, no
 * network). Manual mode takes an explicit UTC offset. Two-pass
 * resolution keeps the DST edge correct.
 */

export interface CityMode {
  mode: "city";
  tz: string;
}

export interface ManualMode {
  mode: "manual";
  offsetHours: number;
}

export type OffsetMode = CityMode | ManualMode;

/** UTC offset in hours for an IANA zone at a given UTC instant. */
export function tzOffsetHoursAt(tz: string, utc: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
    .formatToParts(utc)
    .reduce<Record<string, string>>((acc, p) => {
      acc[p.type] = p.value;
      return acc;
    }, {});
  const asUTC = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour) % 24,
    Number(parts.minute),
    Number(parts.second),
  );
  return (asUTC - utc.getTime()) / 3600000;
}

function parseDateTime(dateISO: string, timeHHMM: string): number {
  const [y, mo, d] = dateISO.split("-").map(Number);
  const [h, mi] = timeHHMM.split(":").map(Number);
  if (
    !y ||
    !mo ||
    !d ||
    h === undefined ||
    mi === undefined ||
    y < 1900 ||
    y > 2100
  ) {
    throw new Error("Enter a birth date between 1900 and 2100 with a time.");
  }
  return Date.UTC(y, mo - 1, d, h, mi);
}

/**
 * Whole years of age on a given day (device-local calendar). Someone
 * born Feb 29 turns a year older on Feb 28 in non-leap years.
 */
export function calcAgeYears(birthDateISO: string, now: Date = new Date()): number {
  const [by, bm, bd] = birthDateISO.split("-").map(Number);
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const thisYearBirthday =
    bm === 2 && bd === 29 && new Date(y, 1, 29).getMonth() !== 1
      ? { month: 2, day: 28 }
      : { month: bm, day: bd };
  let age = y - by;
  if (
    m < thisYearBirthday.month ||
    (m === thisYearBirthday.month && d < thisYearBirthday.day)
  ) {
    age--;
  }
  return age;
}

/**
 * Resolve a wall-clock birth time to a UTC Date.
 * Returns the instant plus the offset actually applied.
 */
export function birthToUTC(
  dateISO: string,
  timeHHMM: string,
  mode: OffsetMode,
): { utc: Date; offsetHours: number } {
  const wallAsUTC = parseDateTime(dateISO, timeHHMM);
  if (mode.mode === "manual") {
    return {
      utc: new Date(wallAsUTC - mode.offsetHours * 3600000),
      offsetHours: mode.offsetHours,
    };
  }
  const first = tzOffsetHoursAt(mode.tz, new Date(wallAsUTC));
  const utc = new Date(wallAsUTC - first * 3600000);
  const offsetHours = tzOffsetHoursAt(mode.tz, utc);
  return {
    utc: new Date(wallAsUTC - offsetHours * 3600000),
    offsetHours,
  };
}
