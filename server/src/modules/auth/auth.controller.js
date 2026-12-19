import { z } from 'zod';
import { env } from '../../config/env.js';
import { SESSION_COOKIE_NAME } from '../../config/session.js';
import { AppError } from '../../utils/AppError.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { createCsrfToken } from '../../middleware/csrf.js';
import { resolveSingleSchool, safeUser } from './auth.middleware.js';

const MAX_PASSWORD_BYTES = 72;
const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(1).refine(
      (password) => Buffer.byteLength(password, 'utf8') <= MAX_PASSWORD_BYTES
    ),
  })
  .strict();

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1).refine(
      (password) => Buffer.byteLength(password, 'utf8') <= MAX_PASSWORD_BYTES
    ),
    newPassword: z.string().min(1).refine(
      (password) => Buffer.byteLength(password, 'utf8') <= MAX_PASSWORD_BYTES
    ),
  })
  .strict();

function parseBody(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new AppError(400, 'Invalid request body');
  }
  return result.data;
}

function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((error) => (error ? reject(error) : resolve()));
  });
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

export function createAuthController({ UserModel, SchoolModel }) {
  return {
    issueCsrfToken(req, res, next) {
      if (!req.session.csrfToken) {
        req.session.csrfToken = createCsrfToken();
      }

      req.session.save((error) => {
        if (error) {
          next(new AppError(503, 'Authentication service unavailable'));
          return;
        }
        res.json({
          success: true,
          message: 'CSRF token issued',
          data: { csrfToken: req.session.csrfToken },
        });
      });
    },

    async login(req, res) {
      const { email, password } = parseBody(loginSchema, req.body);
      let school;
      let user;

      try {
        school = await resolveSingleSchool(SchoolModel);
        user = await UserModel.findOne({ schoolId: school._id, email })
          .select('+passwordHash')
          .exec();
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        throw new AppError(503, 'Authentication service unavailable');
      }

      const passwordMatches =
        user && typeof user.passwordHash === 'string'
          ? await verifyPassword(password, user.passwordHash)
          : false;
      if (!user || !user.isActive || !passwordMatches) {
        throw new AppError(401, 'Invalid email or password');
      }

      await regenerateSession(req);
      req.session.userId = String(user._id);
      req.session.authVersion = Number(user.authVersion ?? 0);
      req.session.csrfToken = createCsrfToken();
      await saveSession(req);

      res.json({
        success: true,
        message: 'Login successful',
        data: {
          user: safeUser(user),
          csrfToken: req.session.csrfToken,
        },
      });
    },

    async logout(req, res) {
      await destroySession(req);
      clearSessionCookie(res);
      res.json({ success: true, message: 'Logout successful', data: null });
    },

    currentUser(req, res) {
      res.json({
        success: true,
        message: 'Current user retrieved',
        data: { user: req.user },
      });
    },

    async changePassword(req, res) {
      const { currentPassword, newPassword } = parseBody(passwordSchema, req.body);
      let user;
      try {
        user = await UserModel.findById(req.auth.userId).select('+passwordHash').exec();
      } catch {
        throw new AppError(503, 'Authentication service unavailable');
      }
      if (!user || !user.isActive) {
        throw new AppError(401, 'Authentication required');
      }

      if (!(await verifyPassword(currentPassword, user.passwordHash))) {
        throw new AppError(400, 'Current password is incorrect');
      }

      let passwordHash;
      try {
        passwordHash = await hashPassword(newPassword);
      } catch (error) {
        if (error instanceof RangeError || error instanceof TypeError) {
          throw new AppError(400, 'New password does not meet the password policy');
        }
        throw error;
      }

      const currentVersion = Number(user.authVersion ?? 0);
      const versionCondition =
        currentVersion === 0
          ? { $or: [{ authVersion: 0 }, { authVersion: { $exists: false } }] }
          : { authVersion: currentVersion };
      const result = await UserModel.updateOne(
        { _id: user._id, ...versionCondition },
        {
          $set: {
            passwordHash,
            mustChangePassword: false,
            authVersion: currentVersion + 1,
          },
        },
        { runValidators: true }
      );

      if (result.matchedCount !== 1) {
        throw new AppError(409, 'Password changed concurrently; sign in again');
      }

      await destroySession(req);
      clearSessionCookie(res);
      res.json({
        success: true,
        message: 'Password changed; sign in again',
        data: null,
      });
    },
  };
}
