/** Settings the live site can't work without. The health check and `npm run setup` both use this list. */
export const REQUIRED = ["DATABASE_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "DEEPGRAM_API_KEY", "ANTHROPIC_API_KEY", "SESSION_SECRET"] as const;
