const express = require('express');
const {
  register,
  login,
  setupAdmin,
  resetAdmin
} = require('../controllers/authController');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/admin-setup', setupAdmin);
router.post('/admin-reset', resetAdmin);

module.exports = router;
