import mongoose from 'mongoose';

const DEFAULT_SERVER_SELECTION_TIMEOUT_MS = 5000;
const DEFAULT_CONNECT_TIMEOUT_MS = 5000;
const DEFAULT_SOCKET_TIMEOUT_MS = 10000;
const DEFAULT_READINESS_TIMEOUT_MS = 3000;

let pendingConnectionPromise = null;

/**
 * Strips potential MongoDB connection URIs and credentials from error messages.
 */
export function sanitizeDatabaseError(error) {
  const rawMessage =
    error instanceof Error ? error.message : String(error || 'Unknown database error');
  return rawMessage.replace(/mongodb(\+srv)?:\/\/\S+/gi, '[redacted-mongodb-uri]');
}

/**
 * Establishes or reuses the Mongoose connection pool using the database specified in MONGODB_URI.
 */
export async function connectDatabase(uri, options = {}) {
  if (!uri || typeof uri !== 'string' || uri.trim() === '') {
    throw new Error('Database connection failed: MONGODB_URI is required');
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (mongoose.connection.readyState === 2 && pendingConnectionPromise) {
    return pendingConnectionPromise;
  }

  pendingConnectionPromise = mongoose
    .connect(uri, {
      serverSelectionTimeoutMS: DEFAULT_SERVER_SELECTION_TIMEOUT_MS,
      connectTimeoutMS: DEFAULT_CONNECT_TIMEOUT_MS,
      socketTimeoutMS: DEFAULT_SOCKET_TIMEOUT_MS,
      maxPoolSize: 10,
      ...options,
    })
    .then(() => mongoose.connection)
    .catch((error) => {
      const connectionError = new Error(
        `Database connection failed: ${sanitizeDatabaseError(error)}`
      );
      connectionError.name = error?.name || 'Error';
      connectionError.code = error?.code;
      connectionError.codeName = error?.codeName;
      connectionError.errorLabels = error?.errorLabels;
      throw connectionError;
    })
    .finally(() => {
      pendingConnectionPromise = null;
    });

  return pendingConnectionPromise;
}

/**
 * Gracefully closes the active Mongoose connection if open or connecting.
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Runs a bounded ping against MongoDB to confirm live database readiness.
 */
export async function checkDatabaseReadiness(timeoutMs = DEFAULT_READINESS_TIMEOUT_MS) {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return { ready: false, database: 'unavailable' };
  }

  let timeoutId;
  try {
    await Promise.race([
      mongoose.connection.db.admin().ping(),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error('Database readiness ping timed out'));
        }, timeoutMs);
      }),
    ]);

    return { ready: true, database: 'connected' };
  } catch {
    return { ready: false, database: 'unavailable' };
  } finally {
    clearTimeout(timeoutId);
  }
}
