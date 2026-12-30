const bcrypt = require('bcryptjs');
const { timingSafeEqual } = require('crypto');
const jwt = require('jsonwebtoken');
const AdminSetupLock = require('../models/AdminSetupLock');
const User = require('../models/User');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readRegistrationData(body, minimumPasswordLength = 8) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = body.password;

  if (name.length < 2 || name.length > 100) {
    return { error: 'Name must be between 2 and 100 characters.' };
  }
  if (!emailPattern.test(email)) {
    return { error: 'Enter a valid email address.' };
  }
  if (
    typeof password !== 'string' ||
    password.length < minimumPasswordLength ||
    password.length > 128
  ) {
    return {
      error: `Password must be between ${minimumPasswordLength} and 128 characters.`
    };
  }

  return { data: { name, email, password } };
}

function createToken(user) {
  return jwt.sign(
    { role: user.role },
    process.env.JWT_SECRET,
    {
      subject: user._id.toString(),
      expiresIn: process.env.JWT_EXPIRES_IN || '1d'
    }
  );
}

async function register(req, res, next) {
  try {
    const result = readRegistrationData(req.body);
    if (result.error) {
      return res.status(400).json({ message: result.error });
    }

    const { name, email, password } = result.data;
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({ message: 'Email is already registered.' });
    }

    const user = await User.create({ name, email, password });
    return res.status(201).json({
      message: 'Registration successful.',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    return next(error);
  }
}

async function setupAdmin(req, res, next) {
  try {
    const setupSecret = process.env.ADMIN_SETUP_SECRET;
    if (!setupSecret || setupSecret.length < 32) {
      return res.status(503).json({ message: 'Initial Admin setup is not configured.' });
    }

    const providedSecret = typeof req.body.setupSecret === 'string'
      ? Buffer.from(req.body.setupSecret)
      : Buffer.alloc(0);
    const expectedSecret = Buffer.from(setupSecret);
    if (
      providedSecret.length !== expectedSecret.length ||
      !timingSafeEqual(providedSecret, expectedSecret)
    ) {
      return res.status(403).json({ message: 'The Admin setup secret is incorrect.' });
    }

    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      return res.status(503).json({ message: 'Admin authentication is not configured.' });
    }

    const result = readRegistrationData(req.body, 12);
    if (result.error) {
      return res.status(400).json({ message: result.error });
    }

    if (await User.exists({ role: 'Admin' })) {
      return res.status(409).json({ message: 'Initial Admin setup has already been completed.' });
    }

    try {
      await AdminSetupLock.create({ _id: 'initial-admin' });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ message: 'Initial Admin setup is already in progress or complete.' });
      }
      throw error;
    }

    try {
      const admin = await User.create({ ...result.data, role: 'Admin' });
      return res.status(201).json({
        message: 'Admin account created.',
        token: createToken(admin),
        user: {
          id: admin._id,
          name: admin.name,
          email: admin.email,
          role: admin.role
        }
      });
    } catch (error) {
      try {
        await AdminSetupLock.deleteOne({ _id: 'initial-admin' });
      } catch (cleanupError) {
        console.error('Could not release the initial Admin setup lock.', cleanupError);
      }
      return next(error);
    }
  } catch (error) {
    return next(error);
  }
}

async function resetAdmin(req, res, next) {
  try {
    const setupSecret = process.env.ADMIN_SETUP_SECRET;
    if (!setupSecret || setupSecret.length < 32) {
      return res.status(503).json({ message: 'Temporary Admin reset is not configured.' });
    }

    const providedSecret = typeof req.body.setupSecret === 'string'
      ? Buffer.from(req.body.setupSecret)
      : Buffer.alloc(0);
    const expectedSecret = Buffer.from(setupSecret);
    if (
      providedSecret.length !== expectedSecret.length ||
      !timingSafeEqual(providedSecret, expectedSecret)
    ) {
      return res.status(403).json({ message: 'The Admin setup secret is incorrect.' });
    }

    const result = readRegistrationData(req.body, 12);
    if (result.error) {
      return res.status(400).json({ message: result.error });
    }

    const email = result.data.email.toLowerCase();
    const existingAdmin = await User.findOne({ role: 'Admin' });
    const emailOwner = await User.findOne({ email });

    if (existingAdmin && emailOwner && emailOwner._id.toString() !== existingAdmin._id.toString()) {
      return res.status(409).json({ message: 'That email belongs to another account.' });
    }

    let admin = existingAdmin;
    if (!admin) {
      admin = new User({ ...result.data, role: 'Admin' });
    } else {
      admin.name = result.data.name;
      admin.email = email;
      admin.password = result.data.password;
    }

    await admin.save();
    return res.status(200).json({
      message: 'Admin credentials reset.',
      user: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role
      }
    });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = req.body.password;

    if (!email || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }

    return res.status(200).json({
      message: 'Login successful.',
      token: createToken(user),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { register, login, setupAdmin, resetAdmin };
