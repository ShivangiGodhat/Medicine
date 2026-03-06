// src/models/Medicine.js
const mongoose = require('mongoose');

const medicineSchema = new mongoose.Schema(
  {
    // ── Identity ──────────────────────────────────
    name: {
      type: String,
      required: [true, 'Medicine name is required'],
      trim: true,
      index: 'text',
    },
    genericName: {
      type: String,
      required: [true, 'Generic/Salt name is required'],
      trim: true,
      index: 'text',
    },
    brand: { type: String, trim: true },
    sku: {
      type: String,
      unique: true,
      uppercase: true,
    },

    // ── Classification ─────────────────────────────
    category: {
      type: String,
      required: true,
      enum: [
        'Antibiotics', 'Cardiac Care', 'Antidiabetics', 'Oncology',
        'Neurology', 'Supplements & Vitamins', 'Antipyretics & Analgesics',
        'Paediatrics', 'Dermatology', 'Gastroenterology', 'Orthopaedics',
        'Ophthalmology', 'Gynaecology', 'Psychiatry', 'Respiratory',
        'Urology', 'ENT', 'Surgical', 'Vaccines', 'Hormones', 'Other'
      ],
    },
    schedule: {
      type: String,
      enum: ['OTC', 'Schedule H', 'Schedule H1', 'Schedule X', 'Schedule G', 'Schedule J'],
      required: true,
    },

    // ── Regulatory ─────────────────────────────────
    dcgiApprovalNumber: {
      type: String,
      required: [true, 'DCGI Approval Number is required'],
    },
    dcgiApprovedAt: Date,
    manufacturingLicenceNo: String,
    isGovernmentApproved: { type: Boolean, default: true },

    // ── Manufacturer ───────────────────────────────
    manufacturer: {
      name: { type: String, required: true },
      licenceNo: String,
      address: String,
      state: String,
    },

    // ── Formulation ────────────────────────────────
    form: {
      type: String,
      enum: ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Ointment',
             'Drops', 'Inhaler', 'Patch', 'Suppository', 'Powder', 'Gel', 'Lotion', 'Other'],
      required: true,
    },
    strength: { type: String, required: true }, // e.g. "500mg"
    packSize: { type: Number, required: true },  // units per strip/bottle
    packType: {
      type: String,
      enum: ['Strip', 'Bottle', 'Vial', 'Ampoule', 'Tube', 'Sachet', 'Box'],
      default: 'Strip',
    },

    // ── Pricing ────────────────────────────────────
    mrp: { type: Number, required: true },               // Max Retail Price
    wholesalePrice: { type: Number, required: true },    // B2B price per pack
    gstRate: {
      type: Number,
      enum: [0, 5, 12, 18],
      required: true,
    },
    hsnCode: { type: String, required: true },

    // ── Inventory ──────────────────────────────────
    stock: { type: Number, default: 0 },
    moq: { type: Number, default: 1, min: 1 },          // Minimum Order Qty (packs)
    reorderLevel: { type: Number, default: 100 },
    unit: { type: String, default: 'pack' },

    // ── Storage ────────────────────────────────────
    storageCondition: {
      type: String,
      enum: ['Room Temperature', 'Refrigerated (2-8°C)', 'Frozen (-20°C)', 'Cool & Dry'],
      default: 'Room Temperature',
    },
    requiresColdChain: { type: Boolean, default: false },

    // ── Batch Info ─────────────────────────────────
    batches: [
      {
        batchNumber: String,
        mfgDate: Date,
        expiryDate: Date,
        quantity: Number,
        location: String,
      },
    ],

    // ── Media ──────────────────────────────────────
    image: String,
    description: String,

    // ── Status ─────────────────────────────────────
    isActive: { type: Boolean, default: true },
    isDiscontinued: { type: Boolean, default: false },

    // ── Stats ──────────────────────────────────────
    totalSold: { type: Number, default: 0 },
    rating: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
  }
);

// ── Full-text search index ────────────────────────
medicineSchema.index({ name: 'text', genericName: 'text', brand: 'text' });
medicineSchema.index({ category: 1, isActive: 1 });
medicineSchema.index({ schedule: 1 });
medicineSchema.index({ wholesalePrice: 1 });

// ── Virtual: discount % off MRP ───────────────────
medicineSchema.virtual('discountPercent').get(function () {
  return Math.round(((this.mrp - this.wholesalePrice) / this.mrp) * 100);
});

// ── Virtual: is low stock ─────────────────────────
medicineSchema.virtual('isLowStock').get(function () {
  return this.stock <= this.reorderLevel;
});

// ── Auto-generate SKU ─────────────────────────────
medicineSchema.pre('save', function (next) {
  if (!this.sku) {
    const prefix = this.category.substring(0, 3).toUpperCase();
    const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
    this.sku = `${prefix}-${rand}`;
  }
  next();
});

module.exports = mongoose.model('Medicine', medicineSchema);