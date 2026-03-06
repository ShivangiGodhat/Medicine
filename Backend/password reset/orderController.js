// src/controllers/orderController.js
const Order = require('../models/Order');
const Medicine = require('../models/Medicine');
const Store = require('../models/Store');
const { sendSuccess, sendError, sendPaginated } = require('../utils/response');
const emailService = require('../utils/emailService');
const logger = require('../utils/logger');

// ────────────────────────────────────────────────────────────
// @route  POST /api/orders
// @desc   Place a new order (verified stores only)
// @access Private + requireVerified
// ────────────────────────────────────────────────────────────
exports.placeOrder = async (req, res) => {
  try {
    const { items, deliveryAddress, paymentMethod, notes } = req.body;
    const store = req.store;

    if (!items || items.length === 0) {
      return sendError(res, 400, 'Order must contain at least one medicine.');
    }

    // ── Validate & build order items ────────────────
    let subtotal = 0;
    let totalGst = 0;
    const orderItems = [];

    for (const item of items) {
      const medicine = await Medicine.findOne({
        _id: item.medicineId,
        isActive: true,
        isDiscontinued: false,
      });

      if (!medicine) {
        return sendError(res, 400, `Medicine ${item.medicineId} not found or unavailable.`);
      }

      // Schedule H/X — only verified stores can order (already checked by requireVerified)
      if (['Schedule X'].includes(medicine.schedule) && store.verificationStatus !== 'verified') {
        return sendError(res, 403, `Schedule X medicine "${medicine.name}" requires full licence verification.`);
      }

      // MOQ check
      if (item.quantity < medicine.moq) {
        return sendError(res, 400, `Minimum order quantity for ${medicine.name} is ${medicine.moq} ${medicine.packType}(s).`);
      }

      // Stock check
      if (medicine.stock < item.quantity) {
        return sendError(res, 400, `Insufficient stock for ${medicine.name}. Available: ${medicine.stock} ${medicine.unit}(s).`);
      }

      const itemSubtotal = medicine.wholesalePrice * item.quantity;
      const itemGst = (itemSubtotal * medicine.gstRate) / 100;
      const itemTotal = itemSubtotal + itemGst;

      subtotal += itemSubtotal;
      totalGst += itemGst;

      orderItems.push({
        medicine: medicine._id,
        name: medicine.name,
        genericName: medicine.genericName,
        sku: medicine.sku,
        hsnCode: medicine.hsnCode,
        form: medicine.form,
        strength: medicine.strength,
        packType: medicine.packType,
        packSize: medicine.packSize,
        quantity: item.quantity,
        unitPrice: medicine.wholesalePrice,
        mrp: medicine.mrp,
        gstRate: medicine.gstRate,
        gstAmount: Math.round(itemGst * 100) / 100,
        subtotal: Math.round(itemSubtotal * 100) / 100,
        total: Math.round(itemTotal * 100) / 100,
      });
    }

    const grandTotal = Math.round((subtotal + totalGst) * 100) / 100;

    // Resolve delivery address
    const resolvedAddress = deliveryAddress || store.address;

    // ── Create order ────────────────────────────────
    const order = await Order.create({
      store: store._id,
      storeSnapshot: {
        storeName: store.storeName,
        drugLicenceNumber: store.drugLicenceNumber,
        gstin: store.gstin,
        address: store.address,
      },
      items: orderItems,
      subtotal: Math.round(subtotal * 100) / 100,
      totalGst: Math.round(totalGst * 100) / 100,
      grandTotal,
      paymentMethod,
      deliveryAddress: resolvedAddress,
      expectedDelivery: new Date(Date.now() + 48 * 60 * 60 * 1000), // 48 hours
      notes,
      invoiceNumber: `INV-${Date.now()}`,
      invoiceDate: new Date(),
    });

    // ── Deduct stock ────────────────────────────────
    for (const item of orderItems) {
      await Medicine.findByIdAndUpdate(item.medicine, {
        $inc: { stock: -item.quantity, totalSold: item.quantity },
      });
    }

    // ── Update store stats ──────────────────────────
    await Store.findByIdAndUpdate(store._id, {
      $inc: { totalOrders: 1, totalOrderValue: grandTotal },
    });

    // ── Send confirmation email ─────────────────────
    const populatedStore = await Store.findById(store._id);
    emailService.sendOrderConfirmed(populatedStore, order).catch(() => {});

    logger.info(`Order placed: ${order.orderNumber} by ${store.storeName} — ₹${grandTotal}`);

    return sendSuccess(res, 201, 'Order placed successfully!', {
      order: {
        id: order._id,
        orderNumber: order.orderNumber,
        invoiceNumber: order.invoiceNumber,
        grandTotal: order.grandTotal,
        status: order.status,
        expectedDelivery: order.expectedDelivery,
        itemCount: order.items.length,
      },
    });
  } catch (error) {
    logger.error('Place order error:', error);
    return sendError(res, 500, 'Failed to place order. Please try again.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  GET /api/orders
// @desc   Get store's orders
// @access Private
// ────────────────────────────────────────────────────────────
exports.getMyOrders = async (req, res) => {
  try {
    const { page = 1, limit = 10, status } = req.query;
    const filter = { store: req.store._id };
    if (status) filter.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Order.countDocuments(filter);
    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .select('-items.batchNumber -statusHistory -internalNotes');

    return sendPaginated(res, orders, {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / parseInt(limit)),
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch orders.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  GET /api/orders/:id
// @desc   Get order detail
// @access Private
// ────────────────────────────────────────────────────────────
exports.getOrder = async (req, res) => {
  try {
    const order = await Order.findOne({
      _id: req.params.id,
      store: req.store._id,
    }).populate('items.medicine', 'name genericName sku category');

    if (!order) return sendError(res, 404, 'Order not found.');
    return sendSuccess(res, 200, 'Order fetched.', { order });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch order.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  PATCH /api/orders/:id/cancel
// @desc   Cancel an order (only if still pending/confirmed)
// @access Private
// ────────────────────────────────────────────────────────────
exports.cancelOrder = async (req, res) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, store: req.store._id });
    if (!order) return sendError(res, 404, 'Order not found.');

    const cancellableStatuses = ['pending', 'licence_check', 'confirmed'];
    if (!cancellableStatuses.includes(order.status)) {
      return sendError(res, 400, `Cannot cancel order in "${order.status}" status. Contact support.`);
    }

    order.status = 'cancelled';
    order.cancellationReason = req.body.reason || 'Cancelled by store';
    order.statusHistory.push({ status: 'cancelled', note: order.cancellationReason });

    // Restore stock
    for (const item of order.items) {
      await Medicine.findByIdAndUpdate(item.medicine, {
        $inc: { stock: item.quantity, totalSold: -item.quantity },
      });
    }

    await order.save();
    logger.info(`Order cancelled: ${order.orderNumber} by ${req.store.storeName}`);
    return sendSuccess(res, 200, 'Order cancelled successfully.', { order });
  } catch (error) {
    return sendError(res, 500, 'Failed to cancel order.');
  }
};

// ────────────────────────────────────────────────────────────
// ADMIN ROUTES
// ────────────────────────────────────────────────────────────

// @route  GET /api/admin/orders
// @desc   Get all orders (admin)
// @access Admin
exports.getAllOrders = async (req, res) => {
  try {
    const { page = 1, limit = 20, status, state, search } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (state) filter['deliveryAddress.state'] = state;
    if (search) filter.orderNumber = { $regex: search, $options: 'i' };

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Order.countDocuments(filter);
    const orders = await Order.find(filter)
      .populate('store', 'storeName email phone drugLicenceNumber')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    return sendPaginated(res, orders, { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch orders.');
  }
};

// @route  PATCH /api/admin/orders/:id/status
// @desc   Update order status
// @access Admin
exports.updateOrderStatus = async (req, res) => {
  try {
    const { status, note, trackingNumber, logisticsPartner } = req.body;
    const order = await Order.findById(req.params.id).populate('store');

    if (!order) return sendError(res, 404, 'Order not found.');

    order.updateStatus(status, note, req.store._id);
    if (trackingNumber) order.trackingNumber = trackingNumber;
    if (logisticsPartner) order.logisticsPartner = logisticsPartner;
    if (status === 'delivered') order.deliveredAt = new Date();

    await order.save();

    // Send email on dispatch
    if (status === 'dispatched') {
      emailService.sendOrderDispatched(order.store, order).catch(() => {});
    }

    logger.info(`Order ${order.orderNumber} status updated to "${status}" by admin ${req.store._id}`);
    return sendSuccess(res, 200, 'Order status updated.', { order });
  } catch (error) {
    return sendError(res, 500, 'Failed to update order status.');
  }
};

// @route  GET /api/admin/orders/stats
// @desc   Dashboard stats
// @access Admin
exports.getOrderStats = async (req, res) => {
  try {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    const [totalOrders, todayOrders, monthRevenue, pendingOrders, statusBreakdown] = await Promise.all([
      Order.countDocuments(),
      Order.countDocuments({ createdAt: { $gte: startOfDay } }),
      Order.aggregate([
        { $match: { createdAt: { $gte: startOfMonth }, status: { $nin: ['cancelled', 'returned'] } } },
        { $group: { _id: null, total: { $sum: '$grandTotal' } } },
      ]),
      Order.countDocuments({ status: { $in: ['pending', 'licence_check', 'confirmed', 'processing'] } }),
      Order.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    return sendSuccess(res, 200, 'Stats fetched.', {
      totalOrders,
      todayOrders,
      monthRevenue: monthRevenue[0]?.total || 0,
      pendingOrders,
      statusBreakdown,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch stats.');
  }
};