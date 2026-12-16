const mongoose = require('mongoose');

const adminSetupLockSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true
    }
  },
  {
    collection: 'admin_setup_locks',
    versionKey: false
  }
);

module.exports = mongoose.model('AdminSetupLock', adminSetupLockSchema);
