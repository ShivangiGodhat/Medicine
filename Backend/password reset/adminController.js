// src/controllers/adminController.js
const Store = require('../models/Store');
const Medicine = require('../models/Medicine');
const Order = require('../models/Order');
const { sendSuccess, sendError, sendPaginated } = require('../utils/response');
const emailService = require('../utils/emailService');
const logger = require('../utils/logger');

// ────────────────────────────────────────────────────────────
// @route  GET /api/admin/stores
// @desc   Get all registered stores
// @access Admin
// ────────────────────────────────────────────────────────────
exports.getAllStores = async (req, res) => {
  try {
    const {
      page = 1, limit = 20,
      status, state, search,
    } = req.query;

    const filter = {};
    if (status) filter.verificationStatus = status;
    if (state) filter['address.state'] = state;
    if (search) {
      filter.$or = [
        { storeName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { drugLicenceNumber: { $regex: search, $options: 'i' } },
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Store.countDocuments(filter);
    const stores = await Store.find(filter)
      .select('-password -refreshToken -emailOtp -phoneOtp -passwordResetToken')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    return sendPaginated(res, stores, {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / parseInt(limit)),
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch stores.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  GET /api/admin/stores/:id
// @desc   Get single store with all details
// @access Admin
// ────────────────────────────────────────────────────────────
exports.getStore = async (req, res) => {
  try {
    const store = await Store.findById(req.params.id)
      .select('-password -refreshToken -emailOtp -passwordResetToken');

    if (!store) return sendError(res, 404, 'Store not found.');

    // Get recent orders
    const recentOrders = await Order.find({ store: store._id })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('orderNumber grandTotal status createdAt');

    return sendSuccess(res, 200, 'Store fetched.', { store, recentOrders });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch store.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  PATCH /api/admin/stores/:id/verify
// @desc   Verify or reject a store's drug licence
// @access Admin
// ────────────────────────────────────────────────────────────
exports.verifyStore = async (req, res) => {
  try {
    const { action, rejectionReason, notes } = req.body;
    // action: 'verify' | 'reject' | 'suspend' | 'under_review'

    if (!['verify', 'reject', 'suspend', 'under_review'].includes(action)) {
      return sendError(res, 400, 'Invalid action. Use: verify, reject, suspend, under_review');
    }

    const store = await Store.findById(req.params.id);
    if (!store) return sendError(res, 404, 'Store not found.');

    const statusMap = {
      verify: 'verified',
      reject: 'rejected',
      suspend: 'suspended',
      under_review: 'under_review',
    };

    store.verificationStatus = statusMap[action];
    store.verificationNotes = notes;
    store.verifiedBy = req.store._id;

    if (action === 'verify') {
      store.verifiedAt = new Date();
      await store.save();
      await emailService.sendLicenceVerified(store);
      logger.info(`Store verified: ${store.storeName} (${store.drugLicenceNumber}) by admin ${req.store._id}`);
    } else if (action === 'reject') {
      store.rejectionReason = rejectionReason;
      await store.save();
      await emailService.sendLicenceRejected(store, rejectionReason);
      logger.info(`Store rejected: ${store.storeName} — Reason: ${rejectionReason}`);
    } else {
      await store.save();
    }

    return sendSuccess(res, 200, `Store ${action}ed successfully.`, {
      store: {
        id: store._id,
        storeName: store.storeName,
        verificationStatus: store.verificationStatus,
      },
    });
  } catch (error) {
    logger.error('Verify store error:', error);
    return sendError(res, 500, 'Failed to update verification status.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  GET /api/admin/dashboard
// @desc   Admin dashboard summary
// @access Admin
// ────────────────────────────────────────────────────────────
exports.getDashboard = async (req, res) => {
  try {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    const [
      totalStores, pendingVerification, verifiedStores,
      totalMedicines, lowStockMedicines,
      totalOrders, pendingOrders, monthOrders,
      monthRevenue, recentOrders, recentStores,
    ] = await Promise.all([
      Store.countDocuments({ role: 'store' }),
      Store.countDocuments({ verificationStatus: 'pending' }),
      Store.countDocuments({ verificationStatus: 'verified' }),

      Medicine.countDocuments({ isActive: true }),
      Medicine.countDocuments({ $expr: { $lte: ['$stock', '$reorderLevel'] }, isActive: true }),

      Order.countDocuments(),
      Order.countDocuments({ status: { $in: ['pending', 'licence_check', 'confirmed', 'processing'] } }),
      Order.countDocuments({ createdAt: { $gte: startOfMonth } }),

      Order.aggregate([
        { $match: { createdAt: { $gte: startOfMonth }, status: { $nin: ['cancelled', 'returned'] } } },
        { $group: { _id: null, total: { $sum: '$grandTotal' } } },
      ]),

      Order.find()
        .populate('store', 'storeName')
        .sort({ createdAt: -1 })
        .limit(10)
        .select('orderNumber grandTotal status createdAt store'),

      Store.find({ verificationStatus: 'pending' })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('storeName ownerName email drugLicenceNumber createdAt'),
    ]);

    return sendSuccess(res, 200, 'Dashboard data fetched.', {
      stores: { total: totalStores, pendingVerification, verified: verifiedStores },
      medicines: { total: totalMedicines, lowStock: lowStockMedicines },
      orders: {
        total: totalOrders,
        pending: pendingOrders,
        thisMonth: monthOrders,
        monthRevenue: monthRevenue[0]?.total || 0,
      },
      recentOrders,
      recentPendingStores: recentStores,
    });
  } catch (error) {
    logger.error('Dashboard error:', error);
    return sendError(res, 500, 'Failed to fetch dashboard data.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  PATCH /api/admin/stores/:id/toggle-active
// @desc   Activate/deactivate a store account
// @access Admin
// ────────────────────────────────────────────────────────────
exports.toggleStoreActive = async (req, res) => {
  try {
    const store = await Store.findById(req.params.id);
    if (!store) return sendError(res, 404, 'Store not found.');

    store.isActive = !store.isActive;
    await store.save();

    return sendSuccess(res, 200, `Store ${store.isActive ? 'activated' : 'deactivated'}.`, {
      isActive: store.isActive,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to toggle store status.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  GET /api/admin/reports/sales
// @desc   Sales report (state-wise, category-wise)
// @access Admin
// ────────────────────────────────────────────────────────────
exports.getSalesReport = async (req, res) => {
  try {
    const { from, to } = req.query;
    const dateFilter = {};
    if (from) dateFilter.$gte = new Date(from);
    if (to) dateFilter.$lte = new Date(to);

    const matchStage = { status: { $nin: ['cancelled', 'returned'] } };
    if (Object.keys(dateFilter).length > 0) matchStage.createdAt = dateFilter;

    const [stateWise, topMedicines, dailySales] = await Promise.all([
      Order.aggregate([
        { $match: matchStage },
        { $group: { _id: '$deliveryAddress.state', orders: { $sum: 1 }, revenue: { $sum: '$grandTotal' } } },
        { $sort: { revenue: -1 } },
      ]),
      Order.aggregate([
        { $match: matchStage },
        { $unwind: '$items' },
        { $group: { _id: '$items.name', sold: { $sum: '$items.quantity' }, revenue: { $sum: '$items.total' } } },
        { $sort: { revenue: -1 } },
        { $limit: 10 },
      ]),
      Order.aggregate([
        { $match: matchStage },
        { $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          orders: { $sum: 1 },
          revenue: { $sum: '$grandTotal' },
        }},
        { $sort: { _id: 1 } },
        { $limit: 30 },
      ]),
    ]);

    return sendSuccess(res, 200, 'Sales report.', { stateWise, topMedicines, dailySales });
  } catch (error) {
    return sendError(res, 500, 'Failed to generate sales report.');
  }
};