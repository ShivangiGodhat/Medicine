// src/middleware/auth.js
const jwt = require('jsonwebtoken');
const Store = require('../models/Store');
const { sendError } = require('../utils/response');
const logger = require('../utils/logger');

// ── Verify Access Token ───────────────────────────
const protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return sendError(res, 401, 'Access denied. No token provided.');
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const store = await Store.findById(decoded.id).select('-password -refreshToken');
    if (!store) {
      return sendError(res, 401, 'Account not found or has been deleted.');
    }

    if (!store.isActive) {
      return sendError(res, 403, 'Your account has been suspended. Contact support.');
    }

    req.store = store;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return sendError(res, 401, 'Invalid token.');
    }
    if (error.name === 'TokenExpiredError') {
      return sendError(res, 401, 'Token expired. Please login again.');
    }
    logger.error('Auth middleware error:', error);
    return sendError(res, 500, 'Authentication error.');
  }
};

// ── Require Verified Store (Drug Licence approved) ─
const requireVerified = (req, res, next) => {
  if (req.store.verificationStatus !== 'verified') {
    return sendError(
      res, 403,
      `Your store is not verified yet. Current status: ${req.store.verificationStatus}. ` +
      'Please wait for drug licence verification to complete before placing orders.'
    );
  }
  next();
};

// ── Require Admin ─────────────────────────────────
const requireAdmin = (req, res, next) => {
  if (!['admin', 'superadmin'].includes(req.store.role)) {
    return sendError(res, 403, 'Access denied. Admin privileges required.');
  }
  next();
};

// ── Require Superadmin ────────────────────────────
const requireSuperAdmin = (req, res, next) => {
  if (req.store.role !== 'superadmin') {
    return sendError(res, 403, 'Access denied. Superadmin privileges required.');
  }
  next();
};

// ── Check licence not expired ─────────────────────
const checkLicenceValidity = (req, res, next) => {
  const store = req.store;
  if (store.drugLicenceExpiry && new Date(store.drugLicenceExpiry) < new Date()) {
    return sendError(
      res, 403,
      'Your drug licence has expired. Please renew it and upload the updated document.'
    );
  }
  next();
};

module.exports = { protect, requireVerified, requireAdmin, requireSuperAdmin, checkLicenceValidity };