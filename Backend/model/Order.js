// src/models/Order.js
const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  medicine: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Medicine',
    required: true,
  },
  name: String,         // snapshot at order time
  genericName: String,
  sku: String,
  batchNumber: String,
  expiryDate: Date,
  hsnCode: String,
  form: String,
  strength: String,
  packType: String,
  packSize: Number,
  quantity: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, required: true },   // wholesale price
  mrp: Number,
  gstRate: Number,
  gstAmount: Number,
  discount: { type: Number, default: 0 },
  subtotal: Number,     // qty * unitPrice
  total: Number,        // subtotal + gstAmount - discount
});

const orderSchema = new mongoose.Schema(
  {
    // ── IDs ─────────────────────────────────────────
    orderNumber: {
      type: String,
      unique: true,
      // generated in pre-save
    },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
    },
    // Snapshot of store info at order time
    storeSnapshot: {
      storeName: String,
      drugLicenceNumber: String,
      gstin: String,
      address: Object,
    },

    // ── Items ────────────────────────────────────────
    items: [orderItemSchema],

    // ── Financial Summary ────────────────────────────
    subtotal: { type: Number, required: true },
    totalGst: { type: Number, required: true },
    totalDiscount: { type: Number, default: 0 },
    deliveryCharge: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true },

    // ── Payment ──────────────────────────────────────
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'partial', 'refunded', 'failed'],
      default: 'pending',
    },
    paymentMethod: {
      type: String,
      enum: ['bank_transfer', 'upi', 'credit', 'cheque', 'cod'],
    },
    paymentReference: String,
    paidAt: Date,

    // ── Status ───────────────────────────────────────
    status: {
      type: String,
      enum: [
        'pending',         // just placed
        'licence_check',   // verifying licence
        'confirmed',       // approved & confirmed
        'processing',      // being packed
        'dispatched',      // shipped
        'delivered',       // delivered
        'cancelled',
        'returned',
      ],
      default: 'pending',
    },

    statusHistory: [
      {
        status: String,
        changedAt: { type: Date, default: Date.now },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
        note: String,
      },
    ],

    // ── Delivery ─────────────────────────────────────
    deliveryAddress: {
      line1: String,
      line2: String,
      city: String,
      state: String,
      pincode: String,
    },
    expectedDelivery: Date,
    deliveredAt: Date,
    trackingNumber: String,
    logisticsPartner: String,

    // ── Invoice ──────────────────────────────────────
    invoiceNumber: String,
    invoiceDate: Date,
    invoiceUrl: String,    // generated PDF path

    // ── Cancellation / Return ─────────────────────────
    cancellationReason: String,
    returnReason: String,
    refundAmount: Number,
    refundedAt: Date,

    notes: String,
    internalNotes: String,
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
  }
);

// ── Indexes ───────────────────────────────────────
orderSchema.index({ store: 1, createdAt: -1 });
orderSchema.index({ orderNumber: 1 });
orderSchema.index({ status: 1 });
orderSchema.index({ paymentStatus: 1 });

// ── Generate Order Number ─────────────────────────
orderSchema.pre('save', async function (next) {
  if (!this.orderNumber) {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const count = await this.constructor.countDocuments();
    this.orderNumber = `MSP-${year}${month}-${String(count + 1).padStart(5, '0')}`;
  }
  next();
});

// ── Push status to history ────────────────────────
orderSchema.methods.updateStatus = function (status, note, adminId) {
  this.status = status;
  this.statusHistory.push({ status, note, changedBy: adminId });
};

module.exports = mongoose.model('Order', orderSchema);