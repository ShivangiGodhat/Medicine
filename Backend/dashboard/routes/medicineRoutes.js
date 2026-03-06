// src/routes/medicineRoutes.js
const express = require('express');
const router = express.Router();
const medicineController = require('../controllers/medicineController');
const { protect, requireVerified, requireAdmin } = require('../middleware/auth');
const { medicineImageUpload, handleUpload } = require('../middleware/upload');

// Public (verified stores)
router.get('/', protect, requireVerified, medicineController.getMedicines);
router.get('/search', protect, requireVerified, medicineController.searchMedicines);
router.get('/categories', protect, requireVerified, medicineController.getCategories);
router.get('/:id', protect, requireVerified, medicineController.getMedicine);

// Admin only
router.post('/', protect, requireAdmin, handleUpload(medicineImageUpload), medicineController.addMedicine);
router.put('/:id', protect, requireAdmin, handleUpload(medicineImageUpload), medicineController.updateMedicine);
router.patch('/:id/stock', protect, requireAdmin, medicineController.updateStock);
router.delete('/:id', protect, requireAdmin, medicineController.deleteMedicine);

module.exports = router;


// ─────────────────────────────────────────────────────────────
// src/routes/orderRoutes.js
// ─────────────────────────────────────────────────────────────
const orderRouter = express.Router();
const orderController = require('../controllers/orderController');
const { requireVerified, checkLicenceValidity } = require('../middleware/auth');

// Store routes
orderRouter.post('/', protect, requireVerified, checkLicenceValidity, orderController.placeOrder);
orderRouter.get('/', protect, orderController.getMyOrders);
orderRouter.get('/:id', protect, orderController.getOrder);
orderRouter.patch('/:id/cancel', protect, orderController.cancelOrder);

module.exports = { medicineRouter: router, orderRouter };