const express = require('express');
const { DateTime } = require('luxon');
const { createEvent } = require('ics');
const { v4: uuidv4 } = require('uuid');
const { SuggestRequestSchema, ConfirmRequestSchema } = require('../schemas/schedule');
const { parseInputWithAI } = require('../services/aiParser');
const {
  getDemoBusyWindowsUTC,
  getWorkingHoursWindowsUTC,
  subtractIntervals,
  intersectIntervals,
  enumerateSlotsFromIntervals,
  filterByPreferredWindowsUTC,
  expandDateRange,
  humanizeSlotForEachParticipant,
} = require('../services/calendar');

const router = express.Router();

router.post('/suggest', async (req, res) => {
  try {
    const payload = SuggestRequestSchema.parse(req.body);

    const ai = await parseInputWithAI(payload);

    const { startUTC, endUTC } = expandDateRange(
      ai.earliestDate,
      ai.latestDate,
      payload.timezone || 'UTC'
    );

    const maxSuggestions = 3;
    const duration = ai.durationMinutes || 30;
    const suggestions = [];

    let dayCursor = startUTC.startOf('day');
    while (dayCursor <= endUTC.startOf('day') && suggestions.length < maxSuggestions) {
      const preferredIntervalsUTC = filterByPreferredWindowsUTC(dayCursor, ai.preferredTimeWindows);

      const perParticipantFree = payload.participants.map((p) => {
        const workingUTC = getWorkingHoursWindowsUTC(p, dayCursor);
        const busyUTC = getDemoBusyWindowsUTC(p, workingUTC.start, workingUTC.end);
        const freeWindows = subtractIntervals(workingUTC, busyUTC);
        const freeVsPref = intersectIntervals([
          freeWindows,
          preferredIntervalsUTC.length ? preferredIntervalsUTC : [workingUTC],
        ]);
        return freeVsPref;
      });

      const everyoneFree = intersectIntervals(perParticipantFree);
      const daySlots = enumerateSlotsFromIntervals(
        everyoneFree,
        duration,
        maxSuggestions - suggestions.length
      );
      for (const s of daySlots) {
        suggestions.push({
          id: uuidv4(),
          startISO: s.start.toISO(),
          endISO: s.end.toISO(),
          participantsLocal: humanizeSlotForEachParticipant(s, payload.participants),
        });
      }

      dayCursor = dayCursor.plus({ days: 1 });
    }

    return res.json({
      title: ai.title,
      description: ai.description,
      durationMinutes: duration,
      suggestions,
      range: { start: startUTC.toISO(), end: endUTC.toISO() },
      note:
        suggestions.length === 0
          ? 'No common slots found in the range with current constraints. Try widening the window or reducing duration.'
          : undefined,
    });
  } catch (err) {
    console.error(err);
    if (err.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid request', details: err.errors });
    }
    return res.status(500).json({ error: 'Failed to suggest slots' });
  }
});

router.post('/confirm', async (req, res) => {
  try {
    const payload = ConfirmRequestSchema.parse(req.body);
    const start = DateTime.fromISO(payload.startISO);
    const end = start.plus({ minutes: payload.durationMinutes });

    const event = {
      start: [start.year, start.month, start.day, start.hour, start.minute],
      duration: { minutes: payload.durationMinutes },
      title: payload.title,
      description: payload.description || '',
      organizer: {
        name: payload.organizer.name || payload.organizer.email,
        email: payload.organizer.email,
      },
      attendees: payload.participants.map((p) => ({ name: p.name || p.email, email: p.email })),
      productId: 'agentsnow-scheduler',
      uid: uuidv4(),
    };

    const { error, value } = createEvent(event);
    if (error) {
      console.error('ICS error', error);
      return res.status(500).json({ error: 'Failed to create calendar invite' });
    }

    return res.json({
      ics: value,
      startISO: start.toISO(),
      endISO: end.toISO(),
      attendees: event.attendees,
    });
  } catch (err) {
    console.error(err);
    if (err.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid request', details: err.errors });
    }
    return res.status(500).json({ error: 'Failed to confirm meeting' });
  }
});

module.exports = router; 