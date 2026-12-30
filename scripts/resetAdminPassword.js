require('dotenv').config();

const mongoose = require('mongoose');
const User = require('../models/User');
const connectDatabase = require('../config/db');

async function resetAdminPassword() {
  const {
    ADMIN_NAME,
    ADMIN_EMAIL,
    ADMIN_PASSWORD,
    JWT_SECRET
  } = process.env;

  if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error('Set JWT_SECRET to at least 32 characters.');
  }
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD.');
  }
  if (ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD.length > 128) {
    throw new Error('ADMIN_PASSWORD must be between 12 and 128 characters.');
  }

  await connectDatabase();

  const email = ADMIN_EMAIL.trim().toLowerCase();
  let admin = await User.findOne({ email });

  if (admin && admin.role !== 'Admin') {
    throw new Error('The configured email belongs to a non-Admin account.');
  }

  if (!admin) {
    admin = await User.findOne({ role: 'Admin' });
  }

  if (admin) {
    const emailOwner = await User.findOne({ email, _id: { $ne: admin._id } });
    if (emailOwner) {
      throw new Error('The configured email belongs to another account.');
    }

    admin.name = ADMIN_NAME.trim();
    admin.email = email;
    admin.role = 'Admin';
    admin.password = ADMIN_PASSWORD;
  } else {
    admin = new User({
      name: ADMIN_NAME,
      email,
      password: ADMIN_PASSWORD,
      role: 'Admin'
    });
  }

  await admin.save();
  console.log(`Admin credentials reset for ${admin.email}.`);
}

if (require.main === module) {
  resetAdminPassword()
    .catch((error) => {
      console.error(`Could not reset admin credentials: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      await mongoose.disconnect();
    });
}

module.exports = resetAdminPassword;
