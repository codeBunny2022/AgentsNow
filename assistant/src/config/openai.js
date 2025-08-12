const OpenAI = require('openai');

const openaiApiKey = process.env.OPENAI_API_KEY;
if (!openaiApiKey) {
  console.warn('[WARN] OPENAI_API_KEY not set. The agent will fail when invoked.');
}

const openai = new OpenAI({ apiKey: openaiApiKey });

module.exports = { openai }; 