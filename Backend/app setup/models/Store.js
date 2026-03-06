// src/models/Store.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const storeSchema = new mongoose.Schema(
  {
    // ── Basic Info ──────────────────────────────
    storeName: {
      type: String,
      required: [true, 'Store name is required'],
      trim: true,
      maxlength: [100, 'Store name cannot exceed 100 characters'],
    },
    ownerName: {
      type: String,
      required: [true, 'Owner/Pharmacist name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      match: [/^[6-9]\d{9}$/, 'Please provide a valid 10-digit Indian mobile number'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },

    // ── Licence & Compliance ──────────────────────
    drugLicenceNumber: {
      type: String,
      required: [true, 'Drug Licence Number is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    drugLicenceType: {
      type: String,
      enum: ['Form 20', 'Form 21', 'Form 20 & 21', 'Form 20B', 'Form 21B'],
      required: true,
    },
    drugLicenceExpiry: {
      type: Date,
      required: [true, 'Drug Licence expiry date is required'],
    },
    drugLicenceFile: {
      type: String, // file path
      required: [true, 'Drug Licence document is required'],
    },
    gstin: {
      type: String,
      required: [true, 'GSTIN is required'],
      uppercase: true,
      match: [
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
        'Please provide a valid 15-digit GSTIN',
      ],
    },
    panNumber: {
      type: String,
      uppercase: true,
      match: [/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Please provide a valid PAN number'],
    },

    // ── Verification Status ───────────────────────
    verificationStatus: {
      type: String,
      enum: ['pending', 'under_review', 'verified', 'rejected', 'suspended'],
      default: 'pending',
    },
    verificationNotes: String,
    verifiedAt: Date,
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    rejectionReason: String,

    // ── Address ────────────────────────────────────
    address: {
      line1: { type: String, required: true },
      line2: String,
      city: { type: String, required: true },
      state: {
        type: String,
        required: true,
        enum: [
          'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
          'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
          'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
          'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
          'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
          'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Chandigarh', 'Puducherry',
          'Dadra and Nagar Haveli and Daman and Diu', 'Lakshadweep', 'Andaman and Nicobar Islands'
        ],
      },
      pincode: {
        type: String,
        required: true,
        match: [/^[1-9][0-9]{5}$/, 'Invalid pincode'],
      },
    },

    // ── Account Settings ───────────────────────────
    isEmailVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    role: { type: String, default: 'store', enum: ['store', 'admin', 'superadmin'] },

    // ── Financial ──────────────────────────────────
    creditLimit: { type: Number, default: 0 },
    outstandingBalance: { type: Number, default: 0 },
    totalOrderValue: { type: Number, default: 0 },
    totalOrders: { type: Number, default: 0 },

    // ── OTP ────────────────────────────────────────
    emailOtp: String,
    emailOtpExpiry: Date,
    phoneOtp: String,
    phoneOtpExpiry: Date,

    // ── Password Reset ─────────────────────────────
    passwordResetToken: String,
    passwordResetExpiry: Date,

    // ── Refresh Token ──────────────────────────────
    refreshToken: String,

    lastLogin: Date,
    loginAttempts: { type: Number, default: 0 },
    lockUntil: Date,
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ── Indexes ──────────────────────────────────────
storeSchema.index({ email: 1 });
storeSchema.index({ drugLicenceNumber: 1 });
storeSchema.index({ gstin: 1 });
storeSchema.index({ verificationStatus: 1 });
storeSchema.index({ 'address.state': 1 });

// ── Virtual: isLocked ─────────────────────────────
storeSchema.virtual('isLocked').get(function () {
  return !!(this.lockUntil && this.lockUntil > Date.now());
});

// ── Hash password before save ─────────────────────
storeSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// ── Compare password ──────────────────────────────
storeSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// ── Generate Password Reset Token ─────────────────
storeSchema.methods.createPasswordResetToken = function () {
  const resetToken = crypto.randomBytes(32).toString('hex');
  this.passwordResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  this.passwordResetExpiry = Date.now() + 10 * 60 * 1000; // 10 minutes
  return resetToken;
};

// ── Generate OTP ──────────────────────────────────
storeSchema.methods.generateEmailOtp = function () {
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  this.emailOtp = otp;
  this.emailOtpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 min
  return otp;
};

// ── Increment login attempts ──────────────────────
storeSchema.methods.incLoginAttempts = async function () {
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({ $set: { loginAttempts: 1 }, $unset: { lockUntil: 1 } });
  }
  const updates = { $inc: { loginAttempts: 1 } };
  if (this.loginAttempts + 1 >= 5 && !this.isLocked) {
    updates.$set = { lockUntil: Date.now() + 30 * 60 * 1000 }; // 30 min lock
  }
  return this.updateOne(updates);
};

module.exports = mongoose.model('Store', storeSchema);