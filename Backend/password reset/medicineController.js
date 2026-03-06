// src/controllers/medicineController.js
const Medicine = require('../models/Medicine');
const { sendSuccess, sendError, sendPaginated } = require('../utils/response');
const logger = require('../utils/logger');

// ────────────────────────────────────────────────────────────
// @route  GET /api/medicines
// @desc   Get all medicines with filters, search, pagination
// @access Private (verified stores only)
// ────────────────────────────────────────────────────────────
exports.getMedicines = async (req, res) => {
  try {
    const {
      page = 1, limit = 12,
      search, category, schedule, form,
      minPrice, maxPrice,
      requiresColdChain, isGovernmentApproved,
      sortBy = 'name', sortOrder = 'asc',
      inStock,
    } = req.query;

    // Build filter
    const filter = { isActive: true, isDiscontinued: false };

    if (search) {
      filter.$text = { $search: search };
    }
    if (category) filter.category = category;
    if (schedule) filter.schedule = schedule;
    if (form) filter.form = form;
    if (requiresColdChain === 'true') filter.requiresColdChain = true;
    if (isGovernmentApproved === 'true') filter.isGovernmentApproved = true;
    if (inStock === 'true') filter.stock = { $gt: 0 };

    if (minPrice || maxPrice) {
      filter.wholesalePrice = {};
      if (minPrice) filter.wholesalePrice.$gte = parseFloat(minPrice);
      if (maxPrice) filter.wholesalePrice.$lte = parseFloat(maxPrice);
    }

    // Sort
    const sortOptions = {};
    const sortMap = {
      name: 'name', price: 'wholesalePrice',
      stock: 'stock', sold: 'totalSold',
    };
    sortOptions[sortMap[sortBy] || 'name'] = sortOrder === 'desc' ? -1 : 1;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Medicine.countDocuments(filter);
    const medicines = await Medicine.find(filter)
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit))
      .select('-batches -__v');

    return sendPaginated(res, medicines, {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / parseInt(limit)),
    });
  } catch (error) {
    logger.error('Get medicines error:', error);
    return sendError(res, 500, 'Failed to fetch medicines.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  GET /api/medicines/:id
// @desc   Get single medicine
// @access Private
// ────────────────────────────────────────────────────────────
exports.getMedicine = async (req, res) => {
  try {
    const medicine = await Medicine.findOne({ _id: req.params.id, isActive: true });
    if (!medicine) return sendError(res, 404, 'Medicine not found.');
    return sendSuccess(res, 200, 'Medicine fetched.', { medicine });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch medicine.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  GET /api/medicines/categories
// @desc   Get category list with counts
// @access Private
// ────────────────────────────────────────────────────────────
exports.getCategories = async (req, res) => {
  try {
    const categories = await Medicine.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);
    return sendSuccess(res, 200, 'Categories fetched.', { categories });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch categories.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  POST /api/medicines  [Admin]
// @desc   Add a new medicine
// @access Admin
// ────────────────────────────────────────────────────────────
exports.addMedicine = async (req, res) => {
  try {
    const medicineData = { ...req.body };
    if (req.file) medicineData.image = req.file.path;

    const medicine = await Medicine.create(medicineData);
    logger.info(`Medicine added: ${medicine.name} (${medicine.sku}) by admin ${req.store._id}`);
    return sendSuccess(res, 201, 'Medicine added successfully.', { medicine });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return sendError(res, 400, 'Validation failed.', messages);
    }
    logger.error('Add medicine error:', error);
    return sendError(res, 500, 'Failed to add medicine.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  PUT /api/medicines/:id  [Admin]
// @desc   Update medicine
// @access Admin
// ────────────────────────────────────────────────────────────
exports.updateMedicine = async (req, res) => {
  try {
    if (req.file) req.body.image = req.file.path;

    const medicine = await Medicine.findByIdAndUpdate(
      req.params.id,
      { ...req.body },
      { new: true, runValidators: true }
    );
    if (!medicine) return sendError(res, 404, 'Medicine not found.');

    return sendSuccess(res, 200, 'Medicine updated.', { medicine });
  } catch (error) {
    return sendError(res, 500, 'Failed to update medicine.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  PATCH /api/medicines/:id/stock  [Admin]
// @desc   Update stock quantity
// @access Admin
// ────────────────────────────────────────────────────────────
exports.updateStock = async (req, res) => {
  try {
    const { quantity, operation = 'set', batchNumber, expiryDate, mfgDate } = req.body;

    const medicine = await Medicine.findById(req.params.id);
    if (!medicine) return sendError(res, 404, 'Medicine not found.');

    if (operation === 'add') medicine.stock += quantity;
    else if (operation === 'subtract') {
      if (medicine.stock < quantity) return sendError(res, 400, 'Insufficient stock.');
      medicine.stock -= quantity;
    } else {
      medicine.stock = quantity;
    }

    // Add batch if provided
    if (batchNumber) {
      medicine.batches.push({ batchNumber, mfgDate, expiryDate, quantity });
    }

    await medicine.save();
    return sendSuccess(res, 200, 'Stock updated.', { stock: medicine.stock });
  } catch (error) {
    return sendError(res, 500, 'Failed to update stock.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  DELETE /api/medicines/:id  [Admin]
// @desc   Soft-delete medicine
// @access Admin
// ────────────────────────────────────────────────────────────
exports.deleteMedicine = async (req, res) => {
  try {
    await Medicine.findByIdAndUpdate(req.params.id, { isActive: false });
    return sendSuccess(res, 200, 'Medicine removed from catalogue.');
  } catch (error) {
    return sendError(res, 500, 'Failed to remove medicine.');
  }
};

// ────────────────────────────────────────────────────────────
// @route  GET /api/medicines/search?q=...
// @desc   Autocomplete search
// @access Private
// ────────────────────────────────────────────────────────────
exports.searchMedicines = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 2) return sendSuccess(res, 200, 'Results', { results: [] });

    const results = await Medicine.find(
      { $text: { $search: q }, isActive: true },
      { score: { $meta: 'textScore' }, name: 1, genericName: 1, wholesalePrice: 1, sku: 1, form: 1, strength: 1 }
    )
      .sort({ score: { $meta: 'textScore' } })
      .limit(10);

    return sendSuccess(res, 200, 'Search results.', { results });
  } catch (error) {
    return sendError(res, 500, 'Search failed.');
  }
};