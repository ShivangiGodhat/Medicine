// src/routes/authRoutes.js
const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { registrationUpload, handleUpload } = require('../middleware/upload');
const validate = require('../middleware/validate');

// ── Validation rules ──────────────────────────────
const registerRules = [
  body('storeName').trim().notEmpty().withMessage('Store name is required'),
  body('ownerName').trim().notEmpty().withMessage('Owner name is required'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('phone').matches(/^[6-9]\d{9}$/).withMessage('Valid 10-digit Indian mobile required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('drugLicenceNumber').notEmpty().withMessage('Drug Licence Number required'),
  body('drugLicenceType').notEmpty().withMessage('Drug Licence Type required'),
  body('drugLicenceExpiry').isDate().withMessage('Valid licence expiry date required'),
  body('gstin').matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/).withMessage('Valid GSTIN required'),
  body('address.line1').notEmpty().withMessage('Address line 1 required'),
  body('address.city').notEmpty().withMessage('City required'),
  body('address.state').notEmpty().withMessage('State required'),
  body('address.pincode').matches(/^[1-9][0-9]{5}$/).withMessage('Valid pincode required'),
];

router.post('/register', handleUpload(registrationUpload), registerRules, validate, authController.register);
router.post('/verify-email', authController.verifyEmail);
router.post('/resend-otp', authController.resendOtp);
router.post('/login', [
  body('email').isEmail(),
  body('password').notEmpty(),
], validate, authController.login);
router.post('/logout', protect, authController.logout);
router.post('/refresh-token', authController.refreshToken);
router.post('/forgot-password', body('email').isEmail(), validate, authController.forgotPassword);
router.post('/reset-password/:token', body('password').isLength({ min: 8 }), validate, authController.resetPassword);
router.get('/me', protect, authController.getMe);
router.put('/change-password', protect, authController.changePassword);

module.exports = router;