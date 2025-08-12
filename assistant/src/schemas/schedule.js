const { z } = require('zod');

const ParticipantSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  timezone: z.string().default('UTC'),
});

const SuggestRequestSchema = z.object({
  input: z.string(),
  participants: z.array(ParticipantSchema).min(1),
  durationMinutes: z.number().int().positive().optional(),
  timezone: z.string().default('UTC'), // organizer tz
  earliestDate: z.string().optional(), // YYYY-MM-DD
  latestDate: z.string().optional(),   // YYYY-MM-DD
});

const ConfirmRequestSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  organizer: ParticipantSchema,
  participants: z.array(ParticipantSchema).min(1),
  startISO: z.string(), // ISO start time
  durationMinutes: z.number().int().positive(),
});

module.exports = {
  ParticipantSchema,
  SuggestRequestSchema,
  ConfirmRequestSchema,
}; 