// src/utils/seeder.js
require('dotenv').config();
const mongoose = require('mongoose');
const Medicine = require('../models/Medicine');
const Store = require('../models/Store');
const logger = require('./logger');

const connectDB = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/medisupply_pro');
  console.log('Connected to MongoDB for seeding...');
};

const medicines = [
  {
    name: 'Amoxicillin 500mg Capsules',
    genericName: 'Amoxicillin Trihydrate',
    brand: 'Novamox',
    category: 'Antibiotics',
    schedule: 'Schedule H',
    dcgiApprovalNumber: 'DCGI/2019/AB/0012',
    manufacturer: { name: 'Cipla Ltd.', state: 'Maharashtra', licenceNo: 'MFG/MH/2018/01' },
    form: 'Capsule',
    strength: '500mg',
    packSize: 10,
    packType: 'Strip',
    mrp: 85,
    wholesalePrice: 48,
    gstRate: 12,
    hsnCode: '30041010',
    stock: 10000,
    moq: 100,
    isGovernmentApproved: true,
    storageCondition: 'Room Temperature',
    description: 'Broad-spectrum penicillin antibiotic for bacterial infections.',
  },
  {
    name: 'Atenolol 50mg Tablets',
    genericName: 'Atenolol',
    brand: 'Tenormin',
    category: 'Cardiac Care',
    schedule: 'Schedule H',
    dcgiApprovalNumber: 'DCGI/2017/CC/0034',
    manufacturer: { name: "Dr. Reddy's Laboratories", state: 'Telangana', licenceNo: 'MFG/TS/2016/07' },
    form: 'Tablet',
    strength: '50mg',
    packSize: 14,
    packType: 'Strip',
    mrp: 95,
    wholesalePrice: 54,
    gstRate: 12,
    hsnCode: '30049099',
    stock: 8000,
    moq: 50,
    isGovernmentApproved: true,
    storageCondition: 'Room Temperature',
  },
  {
    name: 'Metformin 850mg Tablets',
    genericName: 'Metformin Hydrochloride',
    brand: 'Glycomet',
    category: 'Antidiabetics',
    schedule: 'Schedule H',
    dcgiApprovalNumber: 'DCGI/2018/AD/0056',
    manufacturer: { name: 'Sun Pharmaceutical Industries', state: 'Gujarat', licenceNo: 'MFG/GJ/2017/03' },
    form: 'Tablet',
    strength: '850mg',
    packSize: 15,
    packType: 'Strip',
    mrp: 58,
    wholesalePrice: 32,
    gstRate: 5,
    hsnCode: '30046020',
    stock: 15000,
    moq: 200,
    isGovernmentApproved: true,
    storageCondition: 'Room Temperature',
  },
  {
    name: 'Gabapentin 300mg Capsules',
    genericName: 'Gabapentin',
    brand: 'Gabantin',
    category: 'Neurology',
    schedule: 'Schedule H',
    dcgiApprovalNumber: 'DCGI/2016/NE/0088',
    manufacturer: { name: 'Intas Pharmaceuticals', state: 'Gujarat', licenceNo: 'MFG/GJ/2015/11' },
    form: 'Capsule',
    strength: '300mg',
    packSize: 10,
    packType: 'Strip',
    mrp: 120,
    wholesalePrice: 72,
    gstRate: 12,
    hsnCode: '30049099',
    stock: 5000,
    moq: 30,
    isGovernmentApproved: true,
    storageCondition: 'Room Temperature',
  },
  {
    name: 'Vitamin D3 60000 IU Capsules',
    genericName: 'Cholecalciferol',
    brand: 'Uprise D3',
    category: 'Supplements & Vitamins',
    schedule: 'OTC',
    dcgiApprovalNumber: 'DCGI/2019/SV/0102',
    manufacturer: { name: 'Abbott Healthcare Pvt Ltd', state: 'Maharashtra', licenceNo: 'MFG/MH/2018/21' },
    form: 'Capsule',
    strength: '60000 IU',
    packSize: 4,
    packType: 'Strip',
    mrp: 55,
    wholesalePrice: 28,
    gstRate: 5,
    hsnCode: '29369090',
    stock: 20000,
    moq: 500,
    isGovernmentApproved: true,
    storageCondition: 'Cool & Dry',
  },
  {
    name: 'Azithromycin 500mg Tablets',
    genericName: 'Azithromycin Dihydrate',
    brand: 'Azithral',
    category: 'Antibiotics',
    schedule: 'Schedule H',
    dcgiApprovalNumber: 'DCGI/2020/AB/0145',
    manufacturer: { name: 'Lupin Pharmaceuticals', state: 'Maharashtra', licenceNo: 'MFG/MH/2019/08' },
    form: 'Tablet',
    strength: '500mg',
    packSize: 3,
    packType: 'Strip',
    mrp: 150,
    wholesalePrice: 88,
    gstRate: 12,
    hsnCode: '30041010',
    stock: 7500,
    moq: 100,
    isGovernmentApproved: true,
    storageCondition: 'Room Temperature',
  },
  {
    name: 'Paracetamol 650mg Tablets',
    genericName: 'Paracetamol (Acetaminophen)',
    brand: 'Calpol',
    category: 'Antipyretics & Analgesics',
    schedule: 'OTC',
    dcgiApprovalNumber: 'DCGI/2015/PA/0009',
    manufacturer: { name: 'GlaxoSmithKline Pharmaceuticals', state: 'Haryana', licenceNo: 'MFG/HR/2014/04' },
    form: 'Tablet',
    strength: '650mg',
    packSize: 15,
    packType: 'Strip',
    mrp: 28,
    wholesalePrice: 14,
    gstRate: 5,
    hsnCode: '30049099',
    stock: 50000,
    moq: 500,
    isGovernmentApproved: true,
    storageCondition: 'Room Temperature',
  },
  {
    name: 'Insulin Glargine 100 IU/mL Injection',
    genericName: 'Insulin Glargine',
    brand: 'Lantus',
    category: 'Antidiabetics',
    schedule: 'Schedule H',
    dcgiApprovalNumber: 'DCGI/2018/AD/0072',
    manufacturer: { name: 'Sanofi India Ltd', state: 'Goa', licenceNo: 'MFG/GA/2017/02' },
    form: 'Injection',
    strength: '100 IU/mL',
    packSize: 1,
    packType: 'Vial',
    mrp: 980,
    wholesalePrice: 650,
    gstRate: 12,
    hsnCode: '30043900',
    stock: 2000,
    moq: 10,
    requiresColdChain: true,
    storageCondition: 'Refrigerated (2-8°C)',
    isGovernmentApproved: true,
  },
];

// ── Admin store ───────────────────────────────────
const adminStore = {
  storeName: 'MediSupply Admin',
  ownerName: 'Admin User',
  email: 'admin@medisupplypro.in',
  phone: '9000000001',
  password: 'Admin@12345',
  drugLicenceNumber: 'ADMIN-SYSTEM-001',
  drugLicenceType: 'Form 20 & 21',
  drugLicenceExpiry: new Date('2030-12-31'),
  drugLicenceFile: 'system/admin_licence.pdf',
  gstin: '27AABCA1234A1Z5',
  address: { line1: 'MediSupply HQ', city: 'Mumbai', state: 'Maharashtra', pincode: '400001' },
  verificationStatus: 'verified',
  isEmailVerified: true,
  role: 'superadmin',
  verifiedAt: new Date(),
};

const seed = async () => {
  try {
    await connectDB();

    // Clear existing
    await Medicine.deleteMany({});
    console.log('✅ Cleared medicines');

    // Check/create admin
    const existingAdmin = await Store.findOne({ email: adminStore.email });
    if (!existingAdmin) {
      await Store.create(adminStore);
      console.log(`✅ Admin created: ${adminStore.email} / Admin@12345`);
    } else {
      console.log('ℹ️  Admin already exists');
    }

    // Seed medicines
    await Medicine.insertMany(medicines);
    console.log(`✅ Seeded ${medicines.length} medicines`);

    console.log('\n🎉 Database seeded successfully!');
    console.log('━'.repeat(50));
    console.log('Admin Login:');
    console.log('  Email:    admin@medisupplypro.in');
    console.log('  Password: Admin@12345');
    console.log('━'.repeat(50));

    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
};

seed();