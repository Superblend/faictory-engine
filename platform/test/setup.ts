// Loaded before the tests (node --import): tests never call paid APIs, even when .env holds real keys.
// loadEnv() keeps values already in the environment, so empty strings here win over .env.
process.env.ANTHROPIC_API_KEY = '';
process.env.ELEVENLABS_API_KEY = '';
