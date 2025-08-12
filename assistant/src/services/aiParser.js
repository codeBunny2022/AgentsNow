const { openai } = require('../config/openai');

async function parseInputWithAI(payload) {
  const system = [
    {
      role: 'system',
      content:
        'You extract scheduling info from user natural language. Output strict JSON with keys: title, description, durationMinutes, earliestDate, latestDate, preferredTimeWindows. preferredTimeWindows is an array of objects with day (Mon..Sun or Any) and windows like [{start:"09:00", end:"17:00"}]. If info missing, infer sensible defaults: durationMinutes=30, earliestDate=today, latestDate=+7 days, preferredTimeWindows=[{"day":"Any","windows":[{"start":"09:00","end":"17:00"}]}].',
    },
  ];

  const user = [
    {
      role: 'user',
      content: `Text: ${payload.input}\nOrganizerTZ: ${payload.timezone || 'UTC'}\nParticipants: ${payload.participants
        .map((p) => `${p.email} (${p.timezone || 'UTC'})`)
        .join(', ')}\nKnownOverrides: durationMinutes=${payload.durationMinutes || 'unknown'}, earliestDate=${
        payload.earliestDate || 'unknown'
      }, latestDate=${payload.latestDate || 'unknown'}`,
    },
  ];

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    temperature: 0.2,
    messages: [...system, ...user],
    response_format: { type: 'json_object' },
  });

  const jsonText = completion.choices?.[0]?.message?.content || '{}';
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (e) {
    parsed = {};
  }

  return {
    title: parsed.title || 'Meeting',
    description: parsed.description || '',
    durationMinutes: payload.durationMinutes || parsed.durationMinutes || 30,
    earliestDate: payload.earliestDate || parsed.earliestDate,
    latestDate: payload.latestDate || parsed.latestDate,
    preferredTimeWindows: Array.isArray(parsed.preferredTimeWindows)
      ? parsed.preferredTimeWindows
      : [{ day: 'Any', windows: [{ start: '09:00', end: '17:00' }] }],
  };
}

module.exports = { parseInputWithAI }; 