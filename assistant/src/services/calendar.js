const { DateTime, Interval } = require('luxon');

function getDemoBusyWindowsUTC(participant, start, end) {
  const intervals = [];
  const tz = participant.timezone || 'UTC';
  let cursor = start.startOf('day');
  const emailHash = [...participant.email].reduce((a, c) => a + c.charCodeAt(0), 0);
  const offsetHour = 9 + (emailHash % 4); // between 9 and 12

  while (cursor <= end.startOf('day')) {
    const localDay = cursor.setZone(tz, { keepLocalTime: false });
    if (localDay.weekday <= 5) {
      const lStart = localDay.set({ hour: 12, minute: 0, second: 0, millisecond: 0 });
      const lEnd = lStart.plus({ hours: 1 });
      intervals.push(Interval.fromDateTimes(lStart.toUTC(), lEnd.toUTC()));

      const aStart = localDay.set({ hour: 15, minute: 0, second: 0, millisecond: 0 });
      const aEnd = aStart.plus({ minutes: 30 });
      intervals.push(Interval.fromDateTimes(aStart.toUTC(), aEnd.toUTC()));

      const dStart = localDay.set({ hour: offsetHour, minute: 0, second: 0, millisecond: 0 });
      const dEnd = dStart.plus({ minutes: 30 });
      intervals.push(Interval.fromDateTimes(dStart.toUTC(), dEnd.toUTC()));
    }
    cursor = cursor.plus({ days: 1 });
  }
  const windowInterval = Interval.fromDateTimes(start, end);
  return intervals
    .map((i) => i.intersection(windowInterval))
    .filter((i) => i && i.isValid);
}

function getWorkingHoursWindowsUTC(participant, dayUTC) {
  const tz = participant.timezone || 'UTC';
  const localDay = dayUTC.setZone(tz, { keepLocalTime: false });
  const startLocal = localDay.set({ hour: 9, minute: 0, second: 0, millisecond: 0 });
  const endLocal = localDay.set({ hour: 17, minute: 0, second: 0, millisecond: 0 });
  return Interval.fromDateTimes(startLocal.toUTC(), endLocal.toUTC());
}

function subtractIntervals(baseInterval, busyIntervals) {
  let free = [baseInterval];
  for (const busy of busyIntervals) {
    const next = [];
    for (const f of free) {
      if (!f.overlaps(busy)) {
        next.push(f);
      } else {
        const start = f.start;
        const end = f.end;
        if (busy.start > start) {
          next.push(Interval.fromDateTimes(start, busy.start));
        }
        if (busy.end < end) {
          next.push(Interval.fromDateTimes(busy.end, end));
        }
      }
    }
    free = next.filter((i) => i.length('minutes') > 0);
  }
  return free;
}

function intersectIntervals(intervalsList) {
  if (intervalsList.length === 0) return [];
  let result = intervalsList[0];
  for (let i = 1; i < intervalsList.length; i++) {
    const next = [];
    for (const a of result) {
      for (const b of intervalsList[i]) {
        const inter = a.intersection(b);
        if (inter && inter.isValid && inter.length('minutes') > 0) {
          next.push(inter);
        }
      }
    }
    result = next;
    if (result.length === 0) return [];
  }
  return result;
}

function enumerateSlotsFromIntervals(intervalsUTC, durationMinutes, maxCount) {
  const slots = [];
  for (const interval of intervalsUTC.sort((x, y) => x.start.toMillis() - y.start.toMillis())) {
    let cursor = interval.start;
    while (cursor.plus({ minutes: durationMinutes }) <= interval.end) {
      slots.push({ start: cursor, end: cursor.plus({ minutes: durationMinutes }) });
      if (slots.length >= maxCount) return slots;
      cursor = cursor.plus({ minutes: 30 });
    }
  }
  return slots;
}

function filterByPreferredWindowsUTC(dayUTC, windowsSpec) {
  const weekdayMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayLabel = weekdayMap[dayUTC.weekday % 7];
  const intervals = [];
  for (const spec of windowsSpec) {
    if (spec.day === 'Any' || spec.day === dayLabel) {
      for (const win of spec.windows || []) {
        const [sh, sm] = (win.start || '09:00').split(':').map((x) => parseInt(x, 10));
        const [eh, em] = (win.end || '17:00').split(':').map((x) => parseInt(x, 10));
        const start = dayUTC.set({ hour: sh, minute: sm || 0, second: 0, millisecond: 0 });
        const end = dayUTC.set({ hour: eh, minute: em || 0, second: 0, millisecond: 0 });
        intervals.push(Interval.fromDateTimes(start, end));
      }
    }
  }
  return intervals;
}

function expandDateRange(earliestDate, latestDate, tz) {
  const today = DateTime.now().setZone(tz).startOf('day');
  const start = earliestDate
    ? DateTime.fromISO(earliestDate, { zone: tz }).startOf('day')
    : today;
  const end = latestDate
    ? DateTime.fromISO(latestDate, { zone: tz }).endOf('day')
    : start.plus({ days: 7 }).endOf('day');
  return { startUTC: start.toUTC(), endUTC: end.toUTC() };
}

function humanizeSlotForEachParticipant(slot, participants) {
  return participants.map((p) => {
    const localStart = slot.start.setZone(p.timezone || 'UTC');
    const localEnd = slot.end.setZone(p.timezone || 'UTC');
    return {
      email: p.email,
      timezone: p.timezone || 'UTC',
      localStart: localStart.toFormat("ccc, dd LLL yyyy 'at' HH:mm"),
      localEnd: localEnd.toFormat('HH:mm'),
    };
  });
}

module.exports = {
  getDemoBusyWindowsUTC,
  getWorkingHoursWindowsUTC,
  subtractIntervals,
  intersectIntervals,
  enumerateSlotsFromIntervals,
  filterByPreferredWindowsUTC,
  expandDateRange,
  humanizeSlotForEachParticipant,
}; 