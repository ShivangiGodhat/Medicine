// src/routes/adminRoutes.js
const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const orderController = require('../controllers/orderController');
const { protect, requireAdmin } = require('../middleware/auth');

// All admin routes require authentication + admin role
router.use(protect, requireAdmin);

// Dashboard
router.get('/dashboard', adminController.getDashboard);

// Store management
router.get('/stores', adminController.getAllStores);
router.get('/stores/:id', adminController.getStore);
router.patch('/stores/:id/verify', adminController.verifyStore);
router.patch('/stores/:id/toggle-active', adminController.toggleStoreActive);

// Order management
router.get('/orders', orderController.getAllOrders);
router.get('/orders/stats', orderController.getOrderStats);
router.patch('/orders/:id/status', orderController.updateOrderStatus);

// Reports
router.get('/reports/sales', adminController.getSalesReport);

module.exports = router;