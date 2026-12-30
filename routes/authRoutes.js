const express = require('express');
const {
  register,
  login,
  setupAdmin
} = require('../controllers/authController');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/admin-setup', setupAdmin);

module.exports = router;
