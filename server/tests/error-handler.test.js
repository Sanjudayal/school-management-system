import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/middleware/errorHandler.js';

function invokeErrorHandler(error) {
  const response = {
    status: vi.fn(function setStatus(code) {
      this.statusCode = code;
      return this;
    }),
    json: vi.fn(function setJson(body) {
      this.body = body;
      return this;
    }),
  };
  errorHandler(error, {}, response, vi.fn());
  return response;
}

describe('API error sanitization', () => {
  it('does not expose unexpected MongoDB internals to the client', () => {
    const error = new Error(
      'Only servers in a sharded cluster can start a new transaction at the active transaction number'
    );
    error.name = 'MongoServerError';
    error.code = 117;
    error.codeName = 'ConflictingOperationInProgress';

    const response = invokeErrorHandler(error);

    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({
      success: false,
      message: 'A server error occurred. Please try again.',
    });
  });

  it('preserves application-level duplicate messages', () => {
    const error = new Error('Email already exists');
    error.isOperational = true;
    error.statusCode = 409;

    const response = invokeErrorHandler(error);

    expect(response.statusCode).toBe(409);
    expect(response.body.message).toBe('Email already exists');
  });
});
