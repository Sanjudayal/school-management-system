import { AppError } from '../../utils/AppError.js';
import { School } from '../schools/school.model.js';
import { User } from '../users/user.model.js';

function unauthorized(res) {
  return res.status(401).json({ success: false, message: 'Authentication required' });
}

function safeUser(user) {
  return {
    _id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    schoolId: String(user.schoolId),
    mustChangePassword: user.mustChangePassword,
  };
}

export function resolveSingleSchool(SchoolModel = School) {
  return SchoolModel.find({})
    .select('_id')
    .limit(2)
    .lean()
    .then((schools) => {
      if (schools.length !== 1) {
        throw new AppError(503, 'School configuration must contain exactly one school');
      }
      return schools[0];
    });
}

export function createAuthenticate({ UserModel = User, SchoolModel = School } = {}) {
  return async function authenticate(req, res, next) {
    if (!req.session?.userId) {
      unauthorized(res);
      return;
    }

    try {
      const user = await UserModel.findById(req.session.userId);
      const sessionVersion =
        typeof req.session.authVersion === 'number' ? req.session.authVersion : Number.NaN;
      const userVersion = Number(user?.authVersion ?? 0);
      if (
        !user ||
        !user.isActive ||
        !Number.isInteger(sessionVersion) ||
        sessionVersion !== userVersion
      ) {
        await new Promise((resolve, reject) => {
          req.session.destroy((error) => (error ? reject(error) : resolve()));
        });
        unauthorized(res);
        return;
      }

      const school = await resolveSingleSchool(SchoolModel);
      if (String(school._id) !== String(user.schoolId)) {
        await new Promise((resolve, reject) => {
          req.session.destroy((error) => (error ? reject(error) : resolve()));
        });
        unauthorized(res);
        return;
      }

      req.user = safeUser(user);
      req.authVersion = userVersion;
      req.auth = Object.freeze({
        userId: req.user._id,
        schoolId: req.user.schoolId,
        role: req.user.role,
      });
      next();
    } catch (error) {
      if (error instanceof AppError) {
        next(error);
        return;
      }
      next(new AppError(503, 'Authentication service unavailable'));
    }
  };
}

export function requireSchoolContext(req, res, next) {
  if (!req.auth?.userId || !req.auth?.schoolId || !req.auth?.role) {
    unauthorized(res);
    return;
  }
  next();
}

export function authorizeRoles(...allowedRoles) {
  if (
    allowedRoles.length === 0 ||
    allowedRoles.some((role) => typeof role !== 'string' || role.length === 0)
  ) {
    throw new TypeError('authorizeRoles requires one or more role names');
  }

  return function roleAuthorization(req, res, next) {
    if (!req.auth) {
      unauthorized(res);
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({ success: false, message: 'Insufficient permissions' });
      return;
    }
    next();
  };
}

export function enforcePasswordChange(req, res, next) {
  if (!req.auth) {
    unauthorized(res);
    return;
  }
  if (req.user?.mustChangePassword) {
    res.status(403).json({ success: false, message: 'Password change required' });
    return;
  }
  next();
}

export { safeUser };
