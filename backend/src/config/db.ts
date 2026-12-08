import mongoose from 'mongoose';
import { config } from './env.js';

let isConnected = false;

function sanitizeDbError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // Strip any embedded connection-string credentials if echoed by driver
  return raw.replace(/(mongodb(?:\+srv)?:\/\/)([^@\s]+)@/gi, '$1***:***@');
}

export interface ConnectDatabaseOptions {
  env?: NodeJS.ProcessEnv;
  connectFn?: (uri: string, options?: mongoose.ConnectOptions) => Promise<unknown>;
}

export async function connectDatabase(options: ConnectDatabaseOptions = {}): Promise<boolean> {
  const targetEnv = options.env ?? process.env;
  const isProduction = targetEnv.NODE_ENV === 'production';
  const mongoUri = (
    options.env ? targetEnv.MONGODB_URI : config.MONGODB_URI || targetEnv.MONGODB_URI
  )?.trim() || '';

  if (!mongoUri) {
    if (isProduction) {
      isConnected = false;
      throw new Error('[CampusPulse DB] Fatal: MONGODB_URI is required in production. Memory fallback is disabled.');
    }
    console.warn('[CampusPulse DB] MONGODB_URI is not provided in environment. Running with in-memory storage fallback for local evaluation.');
    isConnected = false;
    return false;
  }

  try {
    mongoose.set('strictQuery', true);
    const connectImpl = options.connectFn ?? ((uri: string, opts?: mongoose.ConnectOptions) => mongoose.connect(uri, opts));
    await connectImpl(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    isConnected = true;
    console.log('[CampusPulse DB] Successfully connected to MongoDB Atlas');
    return true;
  } catch (err: unknown) {
    const safeMessage = sanitizeDbError(err);
    isConnected = false;
    if (isProduction) {
      console.error(`[CampusPulse DB] Fatal production connection failure: ${safeMessage}`);
      throw new Error(`[CampusPulse DB] Fatal: Unable to connect to MongoDB in production (${safeMessage})`);
    }
    console.error(`[CampusPulse DB] Connection failure: ${safeMessage}. Running with memory fallback.`);
    return false;
  }
}

export function isDbConnected(): boolean {
  return isConnected && mongoose.connection.readyState === 1;
}

export async function disconnectDatabase(): Promise<void> {
  if (isConnected) {
    await mongoose.disconnect();
    isConnected = false;
    console.log('[CampusPulse DB] Disconnected gracefully');
  }
}

// Graceful process shutdown handlers
process.on('SIGINT', async () => {
  await disconnectDatabase();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await disconnectDatabase();
  process.exit(0);
});
