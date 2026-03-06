// src/utils/emailService.js
const nodemailer = require('nodemailer');
const logger = require('./logger');

// ── Transporter ───────────────────────────────────
const createTransporter = () =>
  nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: parseInt(process.env.EMAIL_PORT),
    secure: process.env.EMAIL_PORT === '465',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

// ── Base HTML template ────────────────────────────
const baseTemplate = (title, content) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #f0f4f8; color: #1a202c; }
    .wrapper { max-width: 600px; margin: 30px auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #1a4fd6, #06b6d4); padding: 32px; text-align: center; }
    .header h1 { color: white; font-size: 24px; }
    .header p { color: rgba(255,255,255,0.8); font-size: 13px; margin-top: 6px; }
    .body { padding: 36px 32px; }
    .body h2 { font-size: 20px; margin-bottom: 12px; color: #0a1628; }
    .body p { font-size: 14px; line-height: 1.7; color: #475569; margin-bottom: 12px; }
    .otp-box { background: #f0f9ff; border: 2px dashed #06b6d4; border-radius: 12px; padding: 24px; text-align: center; margin: 20px 0; }
    .otp-code { font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #1a4fd6; font-family: monospace; }
    .info-box { background: #fffbeb; border-left: 4px solid #f59e0b; border-radius: 8px; padding: 16px; margin: 16px 0; }
    .info-box p { color: #92400e; font-size: 13px; margin: 0; }
    .btn { display: inline-block; padding: 14px 28px; background: linear-gradient(135deg, #1a4fd6, #06b6d4); color: white; text-decoration: none; border-radius: 10px; font-weight: 600; margin: 16px 0; font-size: 15px; }
    .detail-table { width: 100%; border-collapse: collapse; margin: 16px 0; }
    .detail-table td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    .detail-table td:first-child { color: #64748b; font-weight: 500; width: 40%; }
    .footer { background: #f8fafc; padding: 20px 32px; text-align: center; border-top: 1px solid #e2e8f0; }
    .footer p { font-size: 12px; color: #94a3b8; }
    .status-verified { color: #10b981; font-weight: 700; }
    .status-rejected { color: #ef4444; font-weight: 700; }
    .status-pending { color: #f59e0b; font-weight: 700; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>⚕️ MediSupply Pro</h1>
      <p>Government Approved Medicine Portal · B2B Wholesale Only</p>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      <p>MediSupply Pro | Licensed Stores Only | Registered under Drug & Cosmetics Act, 1940</p>
      <p style="margin-top:6px;">This email was sent to a verified medical store contact. Do not share credentials.</p>
    </div>
  </div>
</body>
</html>`;

// ── Send email helper ─────────────────────────────
const sendEmail = async ({ to, subject, html }) => {
  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      html,
    });
    logger.info(`Email sent: ${info.messageId} → ${to}`);
    return true;
  } catch (error) {
    logger.error(`Email send failed to ${to}:`, error);
    return false;
  }
};

// ── Email Templates ───────────────────────────────

// 1. Registration OTP
const sendRegistrationOTP = (store, otp) =>
  sendEmail({
    to: store.email,
    subject: '🔐 MediSupply Pro — Verify Your Email',
    html: baseTemplate('Email Verification', `
      <h2>Verify Your Email Address</h2>
      <p>Hi <strong>${store.ownerName}</strong>,</p>
      <p>Thank you for registering <strong>${store.storeName}</strong> on MediSupply Pro. Please verify your email address using the OTP below:</p>
      <div class="otp-box">
        <p style="font-size:13px;color:#64748b;margin-bottom:8px;">Your One-Time Password</p>
        <div class="otp-code">${otp}</div>
        <p style="font-size:12px;color:#94a3b8;margin-top:8px;">Expires in 10 minutes</p>
      </div>
      <div class="info-box">
        <p>⚠️ Do NOT share this OTP with anyone. MediSupply Pro will never ask for your OTP.</p>
      </div>
      <p>After email verification, our compliance team will verify your Drug Licence (Form 20/21) within 24 working hours.</p>
    `),
  });

// 2. Registration Submitted (waiting for verification)
const sendRegistrationSubmitted = (store) =>
  sendEmail({
    to: store.email,
    subject: '📋 MediSupply Pro — Registration Submitted for Review',
    html: baseTemplate('Registration Submitted', `
      <h2>Your Registration is Under Review</h2>
      <p>Hi <strong>${store.ownerName}</strong>,</p>
      <p>Thank you for registering <strong>${store.storeName}</strong>. Your details have been submitted and our compliance team will verify your drug licence within <strong>24 working hours</strong>.</p>
      <table class="detail-table">
        <tr><td>Store Name</td><td><strong>${store.storeName}</strong></td></tr>
        <tr><td>Drug Licence No.</td><td>${store.drugLicenceNumber}</td></tr>
        <tr><td>GSTIN</td><td>${store.gstin}</td></tr>
        <tr><td>Verification Status</td><td class="status-pending">PENDING</td></tr>
        <tr><td>Expected By</td><td>Within 24 working hours</td></tr>
      </table>
      <p>You will receive an email once your licence is verified and your account is activated for ordering.</p>
    `),
  });

// 3. Licence Verified — Account Activated
const sendLicenceVerified = (store) =>
  sendEmail({
    to: store.email,
    subject: '✅ MediSupply Pro — Account Verified & Activated!',
    html: baseTemplate('Account Verified', `
      <h2>🎉 Your Drug Licence is Verified!</h2>
      <p>Hi <strong>${store.ownerName}</strong>,</p>
      <p>Great news! Your drug licence for <strong>${store.storeName}</strong> has been verified by our compliance team. Your account is now fully activated.</p>
      <table class="detail-table">
        <tr><td>Store Name</td><td>${store.storeName}</td></tr>
        <tr><td>Drug Licence No.</td><td>${store.drugLicenceNumber}</td></tr>
        <tr><td>Verification Status</td><td class="status-verified">✓ VERIFIED</td></tr>
        <tr><td>Access</td><td>Full B2B Wholesale Access</td></tr>
      </table>
      <p>You can now browse our catalogue of 18,000+ DCGI-approved medicines and place wholesale orders.</p>
      <a href="${process.env.FRONTEND_URL}/login" class="btn">Login & Start Ordering →</a>
      <div class="info-box">
        <p>🔐 Remember: Medicines can only be ordered for dispensing at your licensed premises. Resale outside licence scope is prohibited under the Drugs & Cosmetics Act, 1940.</p>
      </div>
    `),
  });

// 4. Licence Rejected
const sendLicenceRejected = (store, reason) =>
  sendEmail({
    to: store.email,
    subject: '❌ MediSupply Pro — Licence Verification Failed',
    html: baseTemplate('Verification Failed', `
      <h2>Licence Verification Could Not Be Completed</h2>
      <p>Hi <strong>${store.ownerName}</strong>,</p>
      <p>We regret to inform you that your drug licence verification for <strong>${store.storeName}</strong> could not be completed.</p>
      <div class="info-box">
        <p><strong>Reason:</strong> ${reason}</p>
      </div>
      <p>To resolve this, please:</p>
      <ul style="padding-left:20px;margin:12px 0;">
        <li style="font-size:14px;margin-bottom:6px;">Re-upload a clear, valid copy of your Drug Licence (Form 20/21)</li>
        <li style="font-size:14px;margin-bottom:6px;">Ensure the licence is current and not expired</li>
        <li style="font-size:14px;margin-bottom:6px;">Contact us at support@medisupplypro.in for assistance</li>
      </ul>
      <a href="${process.env.FRONTEND_URL}/resubmit" class="btn">Resubmit Documents →</a>
    `),
  });

// 5. Order Confirmed
const sendOrderConfirmed = (store, order) =>
  sendEmail({
    to: store.email,
    subject: `🛒 MediSupply Pro — Order ${order.orderNumber} Confirmed`,
    html: baseTemplate('Order Confirmed', `
      <h2>Order Confirmed!</h2>
      <p>Hi <strong>${store.ownerName}</strong>,</p>
      <p>Your order has been confirmed and is being processed. Expected delivery within <strong>48 hours</strong>.</p>
      <table class="detail-table">
        <tr><td>Order Number</td><td><strong>${order.orderNumber}</strong></td></tr>
        <tr><td>Invoice Number</td><td>${order.invoiceNumber || 'Generating...'}</td></tr>
        <tr><td>Total Items</td><td>${order.items.length} SKUs</td></tr>
        <tr><td>Grand Total</td><td><strong>₹${order.grandTotal.toLocaleString('en-IN')}</strong></td></tr>
        <tr><td>GST Included</td><td>₹${order.totalGst.toLocaleString('en-IN')}</td></tr>
        <tr><td>Status</td><td class="status-verified">CONFIRMED</td></tr>
        <tr><td>Expected Delivery</td><td>Within 48 hours</td></tr>
      </table>
      <p>You will receive another email with tracking details once your order is dispatched.</p>
    `),
  });

// 6. Order Dispatched
const sendOrderDispatched = (store, order) =>
  sendEmail({
    to: store.email,
    subject: `🚚 MediSupply Pro — Order ${order.orderNumber} Dispatched`,
    html: baseTemplate('Order Dispatched', `
      <h2>Your Order is On the Way!</h2>
      <p>Hi <strong>${store.ownerName}</strong>,</p>
      <p>Order <strong>${order.orderNumber}</strong> has been dispatched to your store.</p>
      <table class="detail-table">
        <tr><td>Order Number</td><td>${order.orderNumber}</td></tr>
        <tr><td>Tracking Number</td><td><strong>${order.trackingNumber || 'To be updated'}</strong></td></tr>
        <tr><td>Logistics Partner</td><td>${order.logisticsPartner || 'MediExpress'}</td></tr>
        <tr><td>Expected Delivery</td><td>${order.expectedDelivery ? new Date(order.expectedDelivery).toDateString() : 'Within 48 hours'}</td></tr>
        <tr><td>Delivery Address</td><td>${order.deliveryAddress.line1}, ${order.deliveryAddress.city}</td></tr>
      </table>
      <p>Shipment will arrive with GST Invoice, Drug Purchase Invoice, and batch traceability documents.</p>
    `),
  });

// 7. Password Reset
const sendPasswordReset = (store, resetUrl) =>
  sendEmail({
    to: store.email,
    subject: '🔑 MediSupply Pro — Password Reset Request',
    html: baseTemplate('Password Reset', `
      <h2>Reset Your Password</h2>
      <p>Hi <strong>${store.ownerName}</strong>,</p>
      <p>A password reset was requested for your MediSupply Pro account. Click the button below to reset it:</p>
      <a href="${resetUrl}" class="btn">Reset My Password →</a>
      <div class="info-box">
        <p>⚠️ This link expires in <strong>10 minutes</strong>. If you did not request a password reset, please ignore this email and your password will remain unchanged.</p>
      </div>
    `),
  });

// 8. Admin — New Store Registration Alert
const sendAdminNewRegistration = (store) =>
  sendEmail({
    to: process.env.ADMIN_EMAIL,
    subject: `🆕 New Store Registration — ${store.storeName}`,
    html: baseTemplate('New Registration Alert', `
      <h2>New Store Registration for Review</h2>
      <p>A new medical store has registered and requires drug licence verification:</p>
      <table class="detail-table">
        <tr><td>Store Name</td><td><strong>${store.storeName}</strong></td></tr>
        <tr><td>Owner</td><td>${store.ownerName}</td></tr>
        <tr><td>Email</td><td>${store.email}</td></tr>
        <tr><td>Phone</td><td>${store.phone}</td></tr>
        <tr><td>Drug Licence No.</td><td>${store.drugLicenceNumber}</td></tr>
        <tr><td>Licence Type</td><td>${store.drugLicenceType}</td></tr>
        <tr><td>GSTIN</td><td>${store.gstin}</td></tr>
        <tr><td>State</td><td>${store.address.state}</td></tr>
      </table>
      <a href="${process.env.BASE_URL}/api/admin/stores/${store._id}" class="btn">Review in Admin Panel →</a>
    `),
  });

module.exports = {
  sendRegistrationOTP,
  sendRegistrationSubmitted,
  sendLicenceVerified,
  sendLicenceRejected,
  sendOrderConfirmed,
  sendOrderDispatched,
  sendPasswordReset,
  sendAdminNewRegistration,
};