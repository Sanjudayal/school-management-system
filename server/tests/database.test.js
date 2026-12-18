import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPing = vi.fn();
const mockConnect = vi.fn();
const mockDisconnect = vi.fn();

const mockConnection = {
  readyState: 0,
  db: {
    admin: () => ({
      ping: mockPing,
    }),
  },
};

vi.mock('mongoose', () => ({
  default: {
    connect: mockConnect,
    disconnect: mockDisconnect,
    connection: mockConnection,
  },
}));

const {
  checkDatabaseReadiness,
  connectDatabase,
  disconnectDatabase,
  sanitizeDatabaseError,
} = await import('../src/config/database.js');

describe('Database connection module (mocked)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConnection.readyState = 0;
    mockConnection.db = {
      admin: () => ({
        ping: mockPing,
      }),
    };
  });

  it('connects with bounded timeouts and without overriding dbName', async () => {
    mockConnect.mockImplementation(async () => {
      mockConnection.readyState = 1;
    });

    const conn = await connectDatabase('mongodb+srv://u:p@cluster.example.net/school_management_dev');

    expect(mockConnect).toHaveBeenCalledTimes(1);
    const [uri, options] = mockConnect.mock.calls[0];
    expect(uri).toBe('mongodb+srv://u:p@cluster.example.net/school_management_dev');
    expect(options).toMatchObject({
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 10000,
    });
    expect(options).not.toHaveProperty('dbName');
    expect(conn).toBe(mockConnection);
  });

  it('reuses existing connection when already connected', async () => {
    mockConnection.readyState = 1;

    const conn = await connectDatabase('mongodb://localhost:27017/school_management_dev');

    expect(mockConnect).not.toHaveBeenCalled();
    expect(conn).toBe(mockConnection);
  });

  it('sanitizes URIs and credentials from connection errors', async () => {
    const connectionFailure = new Error(
      'Failed connecting to mongodb+srv://admin:TopSecret123@cluster.example.net/school_management_dev'
    );
    connectionFailure.name = 'MongoServerSelectionError';
    connectionFailure.code = 'ETIMEDOUT';
    mockConnect.mockRejectedValue(connectionFailure);

    let caughtError;
    try {
      await connectDatabase('mongodb+srv://admin:TopSecret123@cluster.example.net/school_management_dev');
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect(caughtError.name).toBe('MongoServerSelectionError');
    expect(caughtError.code).toBe('ETIMEDOUT');
    expect(caughtError.message).toContain('[redacted-mongodb-uri]');
    expect(caughtError.message).not.toContain('TopSecret123');
    expect(sanitizeDatabaseError('mongodb://user:pass@localhost/db')).toBe('[redacted-mongodb-uri]');
  });

  it('disconnects only when Mongoose is not already disconnected', async () => {
    mockConnection.readyState = 0;
    await disconnectDatabase();
    expect(mockDisconnect).not.toHaveBeenCalled();

    mockConnection.readyState = 1;
    await disconnectDatabase();
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });

  it('reports unavailable when connection readyState is not connected', async () => {
    mockConnection.readyState = 0;
    const result = await checkDatabaseReadiness();

    expect(result).toEqual({ ready: false, database: 'unavailable' });
    expect(mockPing).not.toHaveBeenCalled();
  });

  it('reports connected when bounded ping succeeds', async () => {
    mockConnection.readyState = 1;
    mockPing.mockResolvedValue({ ok: 1 });

    const result = await checkDatabaseReadiness(500);

    expect(mockPing).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ready: true, database: 'connected' });
  });

  it('reports unavailable when ping fails or times out', async () => {
    mockConnection.readyState = 1;
    mockPing.mockRejectedValue(new Error('network error'));

    const failedResult = await checkDatabaseReadiness(500);
    expect(failedResult).toEqual({ ready: false, database: 'unavailable' });

    mockPing.mockImplementation(() => new Promise(() => {}));
    const timedOutResult = await checkDatabaseReadiness(20);
    expect(timedOutResult).toEqual({ ready: false, database: 'unavailable' });
  });
});
