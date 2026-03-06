// src/middleware/upload.js
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { sendError } = require('../utils/response');

// ── Ensure upload directories exist ───────────────
const uploadDirs = ['uploads/licences', 'uploads/documents', 'uploads/medicines'];
uploadDirs.forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ── Storage engine ────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const type = file.fieldname;
    let dest = 'uploads/documents';
    if (type === 'drugLicenceFile') dest = 'uploads/licences';
    else if (type === 'medicineImage') dest = 'uploads/medicines';
    cb(null, dest);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${uuidv4()}${ext}`;
    cb(null, uniqueName);
  },
});

// ── File filter ───────────────────────────────────
const fileFilter = (req, file, cb) => {
  const allowedTypes = {
    drugLicenceFile: ['.pdf', '.jpg', '.jpeg', '.png'],
    gstCertificate: ['.pdf', '.jpg', '.jpeg', '.png'],
    medicineImage: ['.jpg', '.jpeg', '.png', '.webp'],
  };

  const ext = path.extname(file.originalname).toLowerCase();
  const allowed = allowedTypes[file.fieldname] || ['.pdf', '.jpg', '.jpeg', '.png'];

  if (allowed.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid file type for ${file.fieldname}. Allowed: ${allowed.join(', ')}`), false);
  }
};

// ── Multer instance ───────────────────────────────
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024, // 5MB
    files: 5,
  },
});

// ── Upload fields for registration ───────────────
const registrationUpload = upload.fields([
  { name: 'drugLicenceFile', maxCount: 1 },
  { name: 'gstCertificate', maxCount: 1 },
]);

// ── Single medicine image ─────────────────────────
const medicineImageUpload = upload.single('medicineImage');

// ── Error handler wrapper ─────────────────────────
const handleUpload = (uploadFn) => (req, res, next) => {
  uploadFn(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return sendError(res, 400, 'File too large. Maximum size is 5MB.');
      }
      return sendError(res, 400, `Upload error: ${err.message}`);
    }
    if (err) {
      return sendError(res, 400, err.message);
    }
    next();
  });
};

module.exports = { registrationUpload, medicineImageUpload, handleUpload };