// src/controllers/authController.js
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Store = require('../models/Store');
const { sendSuccess, sendError } = require('../utils/response');
const emailService = require('../utils/emailService');
const logger = require('../utils/logger');

// ── Generate tokens ───────────────────────────────
const generateAccessToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });

const generateRefreshToken = (id) =>
  jwt.sign({ id }, process.env.JWT_REFRESH_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN });

const setTokenCookies = (res, accessToken, refreshToken) => {
  res.cookie('accessToken', accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
  });
};

// ────────────────────────────────────────────────────────────
// @route  POST /api/auth/register
// @desc   Register a new medical store
// @access Public
// ────────────────────────────────────────────────────────────
exports.register = async (req, res) => {
  try {
    const {
      storeName, ownerName, email, phone, password,
      drugLicenceNumber, drugLicenceType, drugLicenceExpiry,
      gstin, panNumber, address,
    } = req.body;

    // Check existing
    const existing = await Store.findOne({
      $or: [{ email }, { drugLicenceNumber: drugLicenceNumber.toUpperCase() }, { gstin: gstin.toUpperCase() }],
    });

    if (existing) {
      let field = 'Email';
      if (existing.drugLicenceNumber === drugLicenceNumber.toUpperCase()) field = 'Drug Licence Number';
      if (existing.gstin === gstin.toUpperCase()) field = 'GSTIN';
      return sendError(res, 400, `${field} is already registered.`);
    }

    // Get uploaded file paths
    const files = req.files || {};
    if (!files.drugLicenceFile || !files.drugLicenceFile[0]) {
      return sendError(res, 400, 'Drug Licence document is required.');
    }

    const store = await Store.create({
      storeName, ownerName, email, phone, password,
      drugLicenceNumber: drugLicenceNumber.toUpperCase(),
      drugLicenceType,
      drugLicenceExpiry: new Date(drugLicenceExpiry),
      drugLicenceFile: files.drugLicenceFile[0].path,
      gstin: gstin.toUpperCase(),
      panNumber: panNumber ? panNumber.toUpperCase() : undefined,
      address,
    });

    // Send OTP
    const otp = store.generateEmailOtp();
    await store.save();
    await emailService.sendRegistrationOTP(store, otp);

    // Alert admin
    emailService.sendAdminNewRegistration(store).catch(() => {});

    logger.info(`New store registration: ${store.storeName} (${store.email})`);

    return sendSuccess(res, 201, 'Registration successful. Please verify your email with the OTP sent.', {
      storeId: store._id,
      email: store.email,
      verificationStatus: store.verificationStatus,
    });
  } catch (error) {
    logger.error('Register error:', error);
    if (error.code === 11000) {
      const field = Object.keys(error.keyValue)[0];
      return sendError(res, 400, `${field} already exists.`);
    }
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return sendError(res, 400, 'Validation failed.', messages);
    }
    return sendError(res, 500, 'Registration failed. Please try again.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  POST /api/auth/verify-email
// @desc   Verify email OTP
// @access Public
// ────────────────────────────────────────────────────────────
exports.verifyEmail = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const store = await Store.findOne({
      email,
      emailOtp: otp,
      emailOtpExpiry: { $gt: new Date() },
    });

    if (!store) {
      return sendError(res, 400, 'Invalid or expired OTP. Please request a new one.');
    }

    store.isEmailVerified = true;
    store.emailOtp = undefined;
    store.emailOtpExpiry = undefined;
    store.verificationStatus = 'under_review';
    await store.save();

    // Notify store that registration is under review
    await emailService.sendRegistrationSubmitted(store);

    return sendSuccess(res, 200, 'Email verified! Your drug licence is now under review by our compliance team.', {
      verificationStatus: store.verificationStatus,
    });
  } catch (error) {
    logger.error('Verify email error:', error);
    return sendError(res, 500, 'Email verification failed.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  POST /api/auth/resend-otp
// @access Public
// ────────────────────────────────────────────────────────────
exports.resendOtp = async (req, res) => {
  try {
    const { email } = req.body;
    const store = await Store.findOne({ email });

    if (!store) return sendError(res, 404, 'No account found with this email.');
    if (store.isEmailVerified) return sendError(res, 400, 'Email is already verified.');

    const otp = store.generateEmailOtp();
    await store.save();
    await emailService.sendRegistrationOTP(store, otp);

    return sendSuccess(res, 200, 'New OTP sent to your email.');
  } catch (error) {
    return sendError(res, 500, 'Failed to resend OTP.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  POST /api/auth/login
// @desc   Login medical store
// @access Public
// ────────────────────────────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return sendError(res, 400, 'Email and password are required.');
    }

    const store = await Store.findOne({ email }).select('+password');

    if (!store) {
      return sendError(res, 401, 'Invalid credentials.');
    }

    // Check account lock
    if (store.isLocked) {
      const minutesLeft = Math.ceil((store.lockUntil - Date.now()) / 60000);
      return sendError(res, 423, `Account locked due to too many failed attempts. Try again in ${minutesLeft} minutes.`);
    }

    const isMatch = await store.comparePassword(password);

    if (!isMatch) {
      await store.incLoginAttempts();
      return sendError(res, 401, 'Invalid credentials.');
    }

    if (!store.isEmailVerified) {
      return sendError(res, 403, 'Please verify your email before logging in.');
    }

    if (!store.isActive) {
      return sendError(res, 403, 'Your account has been suspended. Contact support.');
    }

    // Reset login attempts on success
    if (store.loginAttempts > 0) {
      await store.updateOne({ $set: { loginAttempts: 0 }, $unset: { lockUntil: 1 } });
    }

    // Generate tokens
    const accessToken = generateAccessToken(store._id);
    const refreshToken = generateRefreshToken(store._id);

    store.refreshToken = refreshToken;
    store.lastLogin = new Date();
    await store.save({ validateBeforeSave: false });

    setTokenCookies(res, accessToken, refreshToken);

    logger.info(`Login: ${store.email} (${store.storeName})`);

    return sendSuccess(res, 200, 'Login successful.', {
      accessToken,
      store: {
        id: store._id,
        storeName: store.storeName,
        ownerName: store.ownerName,
        email: store.email,
        phone: store.phone,
        drugLicenceNumber: store.drugLicenceNumber,
        verificationStatus: store.verificationStatus,
        role: store.role,
        address: store.address,
      },
    });
  } catch (error) {
    logger.error('Login error:', error);
    return sendError(res, 500, 'Login failed. Please try again.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  POST /api/auth/logout
// @access Private
// ────────────────────────────────────────────────────────────
exports.logout = async (req, res) => {
  try {
    await Store.findByIdAndUpdate(req.store._id, { $unset: { refreshToken: 1 } });
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');
    return sendSuccess(res, 200, 'Logged out successfully.');
  } catch (error) {
    return sendError(res, 500, 'Logout failed.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  POST /api/auth/refresh-token
// @access Public
// ────────────────────────────────────────────────────────────
exports.refreshToken = async (req, res) => {
  try {
    const token = req.cookies?.refreshToken || req.body.refreshToken;
    if (!token) return sendError(res, 401, 'No refresh token provided.');

    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const store = await Store.findOne({ _id: decoded.id, refreshToken: token });

    if (!store) return sendError(res, 401, 'Invalid refresh token.');

    const accessToken = generateAccessToken(store._id);
    const newRefreshToken = generateRefreshToken(store._id);

    store.refreshToken = newRefreshToken;
    await store.save({ validateBeforeSave: false });

    setTokenCookies(res, accessToken, newRefreshToken);

    return sendSuccess(res, 200, 'Token refreshed.', { accessToken });
  } catch (error) {
    return sendError(res, 401, 'Token refresh failed. Please login again.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  POST /api/auth/forgot-password
// @access Public
// ────────────────────────────────────────────────────────────
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const store = await Store.findOne({ email });

    // Always return success (don't reveal if email exists)
    if (!store) {
      return sendSuccess(res, 200, 'If this email is registered, you will receive a reset link shortly.');
    }

    const resetToken = store.createPasswordResetToken();
    await store.save({ validateBeforeSave: false });

    const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${resetToken}`;
    await emailService.sendPasswordReset(store, resetUrl);

    return sendSuccess(res, 200, 'If this email is registered, you will receive a reset link shortly.');
  } catch (error) {
    logger.error('Forgot password error:', error);
    return sendError(res, 500, 'Failed to process request.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  POST /api/auth/reset-password/:token
// @access Public
// ────────────────────────────────────────────────────────────
exports.resetPassword = async (req, res) => {
  try {
    const hashedToken = crypto
      .createHash('sha256')
      .update(req.params.token)
      .digest('hex');

    const store = await Store.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpiry: { $gt: Date.now() },
    });

    if (!store) {
      return sendError(res, 400, 'Password reset token is invalid or has expired.');
    }

    store.password = req.body.password;
    store.passwordResetToken = undefined;
    store.passwordResetExpiry = undefined;
    await store.save();

    return sendSuccess(res, 200, 'Password reset successful. Please login with your new password.');
  } catch (error) {
    return sendError(res, 500, 'Password reset failed.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  GET /api/auth/me
// @access Private
// ────────────────────────────────────────────────────────────
exports.getMe = async (req, res) => {
  try {
    const store = await Store.findById(req.store._id);
    return sendSuccess(res, 200, 'Profile fetched.', { store });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch profile.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  PUT /api/auth/change-password
// @access Private
// ────────────────────────────────────────────────────────────
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const store = await Store.findById(req.store._id).select('+password');

    const isMatch = await store.comparePassword(currentPassword);
    if (!isMatch) return sendError(res, 400, 'Current password is incorrect.');

    store.password = newPassword;
    await store.save();

    return sendSuccess(res, 200, 'Password changed successfully.');
  } catch (error) {
    return sendError(res, 500, 'Failed to change password.');
  }
};