const mongoose = require('mongoose');

// User Schema
const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  name: { type: String, required: true },
  role: { type: String, required: true },
  vendorId: { type: String, default: null }
});

// Vendor Schema
const VendorSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  category: { type: String, required: true },
  gstNumber: { type: String, required: true },
  contact: { type: String, required: true },
  email: { type: String, required: true },
  status: { type: String, default: 'Pending Verification' },
  rating: { type: Number, default: 5.0 },
  reliability: { type: String, default: '100%' },
  onboardedAt: { type: Date, default: Date.now }
});

// RFQ Schema
const RfqItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  qty: { type: Number, required: true },
  notes: { type: String, default: '' }
}, { _id: false });

const RfqSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  deadline: { type: String, required: true },
  targetQty: { type: Number, required: true },
  items: [RfqItemSchema],
  assignedVendors: [{ type: String }],
  createdBy: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  status: { type: String, default: 'Draft' },
  remarks: { type: String, default: '' },
  selectedQuotation: { type: String, default: null },
  purchaseOrderId: { type: String, default: null }
});

// Quotation Schema
const QuotationItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  unitPrice: { type: Number, required: true }
}, { _id: false });

const QuotationSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  rfqId: { type: String, required: true },
  vendorId: { type: String, required: true },
  vendorName: { type: String, required: true },
  items: [QuotationItemSchema],
  deliveryDays: { type: Number, required: true },
  terms: { type: String, default: '' },
  submittedAt: { type: Date, default: Date.now }
});

// Purchase Order Schema
const PoItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  qty: { type: Number, required: true },
  unitPrice: { type: Number, required: true },
  totalPrice: { type: Number, required: true }
}, { _id: false });

const PurchaseOrderSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  rfqId: { type: String, required: true },
  quotationId: { type: String, required: true },
  vendorId: { type: String, required: true },
  vendorName: { type: String, required: true },
  vendorGst: { type: String, required: true },
  items: [PoItemSchema],
  subtotal: { type: Number, required: true },
  taxRate: { type: Number, default: 0.18 },
  taxAmount: { type: Number, required: true },
  grandTotal: { type: Number, required: true },
  status: { type: String, default: 'Issued' },
  createdAt: { type: Date, default: Date.now },
  emailSent: { type: Boolean, default: false }
});

// System Log Schema
const LogSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  user: { type: String, required: true },
  action: { type: String, required: true },
  details: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

// Export Models
module.exports = {
  User: mongoose.model('User', UserSchema),
  Vendor: mongoose.model('Vendor', VendorSchema),
  Rfq: mongoose.model('Rfq', RfqSchema),
  Quotation: mongoose.model('Quotation', QuotationSchema),
  PurchaseOrder: mongoose.model('PurchaseOrder', PurchaseOrderSchema),
  Log: mongoose.model('Log', LogSchema)
};
