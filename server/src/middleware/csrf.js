import { randomBytes, timingSafeEqual } from 'node:crypto';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function createCsrfToken() {
  return randomBytes(32).toString('hex');
}

export function csrfProtection(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    next();
    return;
  }

  const expectedToken = req.session?.csrfToken;
  const suppliedToken = req.get('X-CSRF-Token');
  if (
    typeof expectedToken !== 'string' ||
    typeof suppliedToken !== 'string' ||
    expectedToken.length !== suppliedToken.length
  ) {
    res.status(403).json({ success: false, message: 'Invalid CSRF token' });
    return;
  }

  const expectedBytes = Buffer.from(expectedToken, 'utf8');
  const suppliedBytes = Buffer.from(suppliedToken, 'utf8');
  if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
    res.status(403).json({ success: false, message: 'Invalid CSRF token' });
    return;
  }

  next();
}
