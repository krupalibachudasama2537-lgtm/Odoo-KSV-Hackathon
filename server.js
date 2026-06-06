const express = require('express');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');

// Import Mongoose Models
const { User, Vendor, Rfq, Quotation, PurchaseOrder, Log } = require('./models');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'db.json');
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vendorbridge';

let useMongo = false;

app.use(express.json());

// Content Security Policy middleware to authorize assets and restrict arbitrary code injection
app.use((req, res, next) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self';"
  );
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// GST Validation Helper (15 character Alphanumeric starting with State Code)
function isValidGST(gst) {
  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  return gstRegex.test(gst);
}

// File DB Helpers
function readDB() {
  try {
    const data = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error("Error reading database file:", err);
    return { users: [], vendors: [], rfqs: [], quotations: [], purchaseOrders: [], logs: [] };
  }
}

function writeDB(data) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error("Error writing database file:", err);
  }
}

// Log Helper
async function addLog(user, action, details) {
  if (useMongo) {
    try {
      const totalLogs = await Log.countDocuments({});
      const logId = 'LOG' + String(totalLogs + 1).padStart(3, '0');
      await Log.create({
        id: logId,
        user,
        action,
        details,
        timestamp: new Date()
      });
    } catch (err) {
      console.error("Error writing Mongo audit log:", err);
    }
  } else {
    const db = readDB();
    const logId = 'LOG' + String(db.logs.length + 1).padStart(3, '0');
    db.logs.unshift({
      id: logId,
      user,
      action,
      details,
      timestamp: new Date().toISOString()
    });
    writeDB(db);
  }
}

// DB Seeder logic to migrate seed data from db.json on fresh start
async function seedDB() {
  try {
    const userCount = await User.countDocuments({});
    if (userCount === 0) {
      console.log("MongoDB collections are empty. Seeding initial data from db.json...");
      const db = readDB();
      
      await User.insertMany(db.users);
      await Vendor.insertMany(db.vendors);
      await Rfq.insertMany(db.rfqs);
      await Quotation.insertMany(db.quotations);
      await PurchaseOrder.insertMany(db.purchaseOrders);
      await Log.insertMany(db.logs);
      
      console.log("Database seeded successfully with initial ERP mock records.");
    }
  } catch (err) {
    console.error("Error running DB seeder:", err);
  }
}

// REST API Endpoints

// 1. Auth APIs
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  try {
    if (useMongo) {
      const user = await User.findOne({ email: email.toLowerCase(), password });
      if (!user) {
        return res.status(401).json({ error: "Invalid email or password." });
      }
      return res.json({
        email: user.email,
        name: user.name,
        role: user.role,
        vendorId: user.vendorId || null
      });
    } else {
      const db = readDB();
      const user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
      if (!user) {
        return res.status(401).json({ error: "Invalid email or password." });
      }
      return res.json({
        email: user.email,
        name: user.name,
        role: user.role,
        vendorId: user.vendorId || null
      });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/signup', async (req, res) => {
  const { email, password, name, role, vendorId } = req.body;
  if (!email || !password || !name || !role) {
    return res.status(400).json({ error: "All fields are required." });
  }

  try {
    if (useMongo) {
      const exists = await User.findOne({ email: email.toLowerCase() });
      if (exists) {
        return res.status(400).json({ error: "Email is already registered." });
      }

      const newUser = { email, password, name, role };
      if (role === 'Vendor') {
        if (!vendorId) {
          return res.status(400).json({ error: "Vendor mapping ID is required for Vendor signup." });
        }
        newUser.vendorId = vendorId;
      }

      const created = await User.create(newUser);
      await addLog(email, "User Registered", `New user registered with role: ${role}`);
      return res.json({ email: created.email, name: created.name, role: created.role, vendorId: created.vendorId });
    } else {
      const db = readDB();
      const exists = db.users.some(u => u.email.toLowerCase() === email.toLowerCase());
      if (exists) {
        return res.status(400).json({ error: "Email is already registered." });
      }

      const newUser = { email, password, name, role };
      if (role === 'Vendor') {
        if (!vendorId) {
          return res.status(400).json({ error: "Vendor mapping ID is required for Vendor signup." });
        }
        newUser.vendorId = vendorId;
      }

      db.users.push(newUser);
      await addLog(email, "User Registered", `New user registered with role: ${role}`);
      writeDB(db);
      return res.json({ email: newUser.email, name: newUser.name, role: newUser.role, vendorId: newUser.vendorId || null });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Vendor Registry APIs
app.get('/api/vendors', async (req, res) => {
  try {
    if (useMongo) {
      const vendors = await Vendor.find({});
      res.json(vendors);
    } else {
      const db = readDB();
      res.json(db.vendors);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vendors', async (req, res) => {
  const { name, category, gstNumber, contact, email } = req.body;

  if (!name || !category || !gstNumber || !contact || !email) {
    return res.status(400).json({ error: "All fields are required to onboard a vendor." });
  }

  if (!isValidGST(gstNumber)) {
    return res.status(400).json({ error: "Invalid GST format. Must be a valid 15-character Indian GSTIN pattern (e.g., 27AAAAA1111A1Z1)." });
  }

  try {
    if (useMongo) {
      const gstExists = await Vendor.findOne({ gstNumber });
      if (gstExists) {
        return res.status(400).json({ error: "GST Number is already registered." });
      }
      const emailExists = await Vendor.findOne({ email: email.toLowerCase() });
      if (emailExists) {
        return res.status(400).json({ error: "Vendor email is already registered." });
      }

      const totalVendors = await Vendor.countDocuments({});
      const nextId = 'VND' + String(totalVendors + 1).padStart(3, '0');
      
      const newVendor = await Vendor.create({
        id: nextId,
        name,
        category,
        gstNumber,
        contact,
        email: email.toLowerCase(),
        status: 'Pending Verification',
        rating: 5.0,
        reliability: '100%',
        onboardedAt: new Date()
      });

      await User.create({
        email: email.toLowerCase(),
        password: "password",
        name: name,
        role: "Vendor",
        vendorId: nextId
      });

      await addLog("System", "Vendor Onboarded", `Vendor ${name} onboarded with ID ${nextId}. Login account created.`);
      return res.status(201).json(newVendor);
    } else {
      const db = readDB();
      if (db.vendors.some(v => v.gstNumber === gstNumber)) {
        return res.status(400).json({ error: "GST Number is already registered." });
      }
      if (db.vendors.some(v => v.email.toLowerCase() === email.toLowerCase())) {
        return res.status(400).json({ error: "Vendor email is already registered." });
      }

      const nextId = 'VND' + String(db.vendors.length + 1).padStart(3, '0');
      const newVendor = {
        id: nextId,
        name,
        category,
        gstNumber,
        contact,
        email: email.toLowerCase(),
        status: 'Pending Verification',
        rating: 5.0,
        reliability: '100%',
        onboardedAt: new Date().toISOString()
      };

      db.vendors.push(newVendor);
      db.users.push({
        email: email.toLowerCase(),
        password: "password",
        name: name,
        role: "Vendor",
        vendorId: nextId
      });

      await addLog("System", "Vendor Onboarded", `Vendor ${name} onboarded with ID ${nextId}. Login account created.`);
      writeDB(db);
      return res.status(201).json(newVendor);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/vendors/:id/verify', async (req, res) => {
  const { id } = req.params;
  const { requesterRole, status } = req.body;

  if (requesterRole !== 'Admin') {
    return res.status(403).json({ error: "Unauthorized. Only Admin can update vendor verification status." });
  }

  try {
    if (useMongo) {
      const vendor = await Vendor.findOneAndUpdate({ id }, { status }, { new: true });
      if (!vendor) {
        return res.status(404).json({ error: "Vendor not found." });
      }
      await addLog("Admin", "Vendor Verification Status Changed", `Vendor ${vendor.name} (${id}) status set to: ${status}`);
      return res.json(vendor);
    } else {
      const db = readDB();
      const vendor = db.vendors.find(v => v.id === id);
      if (!vendor) {
        return res.status(404).json({ error: "Vendor not found." });
      }
      vendor.status = status;
      await addLog("Admin", "Vendor Verification Status Changed", `Vendor ${vendor.name} (${id}) status set to: ${status}`);
      writeDB(db);
      return res.json(vendor);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. RFQ Engine APIs
app.get('/api/rfqs', async (req, res) => {
  const { role, userEmail, vendorId } = req.query;

  try {
    if (useMongo) {
      if (role === 'Vendor') {
        if (!vendorId) {
          return res.status(400).json({ error: "Missing vendor mapping ID." });
        }
        const assignedRfqs = await Rfq.find({
          assignedVendors: vendorId,
          status: { $ne: 'Draft' }
        });
        return res.json(assignedRfqs);
      }
      const rfqs = await Rfq.find({});
      return res.json(rfqs);
    } else {
      const db = readDB();
      if (role === 'Vendor') {
        if (!vendorId) {
          return res.status(400).json({ error: "Missing vendor mapping ID." });
        }
        const assignedRfqs = db.rfqs.filter(r => r.assignedVendors.includes(vendorId) && r.status !== 'Draft');
        return res.json(assignedRfqs);
      }
      return res.json(db.rfqs);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfqs', async (req, res) => {
  const { title, description, deadline, items, assignedVendors, userEmail } = req.body;

  if (!title || !deadline || !items || !items.length || !assignedVendors || !assignedVendors.length) {
    return res.status(400).json({ error: "Title, Deadline, Line items, and Assigned Vendors are required." });
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadlineDate = new Date(deadline);
  if (deadlineDate < today) {
    return res.status(400).json({ error: "Submission deadline cannot be in the past." });
  }

  for (const item of items) {
    if (!item.name || item.name.trim() === '') {
      return res.status(400).json({ error: "Line item names cannot be blank." });
    }
    if (item.qty <= 0) {
      return res.status(400).json({ error: "Line item quantities must be greater than zero." });
    }
  }

  try {
    if (useMongo) {
      const totalRfqs = await Rfq.countDocuments({});
      const nextSeq = String(totalRfqs + 1).padStart(3, '0');
      const rfqId = `RFQ-2026-${nextSeq}`;

      const newRfq = await Rfq.create({
        id: rfqId,
        title,
        description,
        deadline,
        targetQty: items.reduce((sum, item) => sum + parseInt(item.qty), 0),
        items,
        assignedVendors,
        createdBy: userEmail || "officer@vendorbridge.com",
        createdAt: new Date(),
        status: "Draft",
        remarks: ""
      });

      await addLog(userEmail || "Procurement Officer", "RFQ Created", `Created draft ${rfqId}: ${title}`);
      return res.status(201).json(newRfq);
    } else {
      const db = readDB();
      const nextSeq = String(db.rfqs.length + 1).padStart(3, '0');
      const rfqId = `RFQ-2026-${nextSeq}`;

      const newRfq = {
        id: rfqId,
        title,
        description,
        deadline,
        targetQty: items.reduce((sum, item) => sum + parseInt(item.qty), 0),
        items,
        assignedVendors,
        createdBy: userEmail || "officer@vendorbridge.com",
        createdAt: new Date().toISOString(),
        status: "Draft",
        remarks: ""
      };

      db.rfqs.push(newRfq);
      await addLog(userEmail || "Procurement Officer", "RFQ Created", `Created draft ${rfqId}: ${title}`);
      writeDB(db);
      return res.status(201).json(newRfq);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfqs/:id/publish', async (req, res) => {
  const { id } = req.params;
  const { userEmail } = req.body;

  try {
    if (useMongo) {
      const rfq = await Rfq.findOne({ id });
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      if (rfq.status !== 'Draft') {
        return res.status(400).json({ error: "Only Draft RFQs can be published." });
      }
      rfq.status = 'Published';
      await rfq.save();
      await addLog(userEmail || "Procurement Officer", "RFQ Published", `Published RFQ ${id} to assigned vendors.`);
      return res.json(rfq);
    } else {
      const db = readDB();
      const rfq = db.rfqs.find(r => r.id === id);
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      if (rfq.status !== 'Draft') {
        return res.status(400).json({ error: "Only Draft RFQs can be published." });
      }
      rfq.status = 'Published';
      await addLog(userEmail || "Procurement Officer", "RFQ Published", `Published RFQ ${id} to assigned vendors.`);
      writeDB(db);
      return res.json(rfq);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Quotation APIs
app.get('/api/quotations', async (req, res) => {
  const { role, vendorId, rfqId } = req.query;

  try {
    if (useMongo) {
      if (role === 'Vendor') {
        if (!vendorId) {
          return res.status(400).json({ error: "Vendor ID required." });
        }
        const filtered = await Quotation.find({ vendorId });
        return res.json(filtered);
      }
      if (rfqId) {
        const filtered = await Quotation.find({ rfqId });
        return res.json(filtered);
      }
      const quotations = await Quotation.find({});
      return res.json(quotations);
    } else {
      const db = readDB();
      if (role === 'Vendor') {
        if (!vendorId) {
          return res.status(400).json({ error: "Vendor ID required." });
        }
        const filtered = db.quotations.filter(q => q.vendorId === vendorId);
        return res.json(filtered);
      }
      if (rfqId) {
        const filtered = db.quotations.filter(q => q.rfqId === rfqId);
        return res.json(filtered);
      }
      return res.json(db.quotations);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/quotations', async (req, res) => {
  const { rfqId, vendorId, vendorName, items, deliveryDays, terms, userEmail } = req.body;

  if (!rfqId || !vendorId || !items || !deliveryDays) {
    return res.status(400).json({ error: "RFQ ID, Vendor ID, Bidding items, and Delivery timeline are required." });
  }

  if (deliveryDays <= 0) {
    return res.status(400).json({ error: "Delivery days must be greater than zero." });
  }

  for (const item of items) {
    if (item.unitPrice <= 0) {
      return res.status(400).json({ error: "All bid unit prices must be positive values." });
    }
  }

  try {
    if (useMongo) {
      const rfq = await Rfq.findOne({ id: rfqId });
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      if (rfq.status !== 'Published' && rfq.status !== 'Quotations Received') {
        return res.status(400).json({ error: "Quotations window is closed for this RFQ." });
      }

      const today = new Date();
      today.setHours(0,0,0,0);
      const deadlineDate = new Date(rfq.deadline);
      if (deadlineDate < today) {
        return res.status(400).json({ error: "Cannot submit quotation. The deadline for this RFQ has already passed." });
      }

      await Quotation.deleteMany({ rfqId, vendorId });

      const totalQuotes = await Quotation.countDocuments({});
      const nextSeq = String(totalQuotes + 1).padStart(3, '0');
      const quoteId = `QTE-${nextSeq}`;

      const newQuote = await Quotation.create({
        id: quoteId,
        rfqId,
        vendorId,
        vendorName: vendorName || "Unknown Vendor",
        items,
        deliveryDays: parseInt(deliveryDays),
        terms: terms || "",
        submittedAt: new Date()
      });

      rfq.status = 'Quotations Received';
      await rfq.save();

      await addLog(userEmail || vendorName, "Quotation Submitted", `Submitted bid ${quoteId} for ${rfqId}`);
      return res.status(201).json(newQuote);
    } else {
      const db = readDB();
      const rfq = db.rfqs.find(r => r.id === rfqId);
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      if (rfq.status !== 'Published' && rfq.status !== 'Quotations Received') {
        return res.status(400).json({ error: "Quotations window is closed for this RFQ." });
      }

      const today = new Date();
      today.setHours(0,0,0,0);
      const deadlineDate = new Date(rfq.deadline);
      if (deadlineDate < today) {
        return res.status(400).json({ error: "Cannot submit quotation. The deadline for this RFQ has already passed." });
      }

      db.quotations = db.quotations.filter(q => !(q.rfqId === rfqId && q.vendorId === vendorId));

      const nextSeq = String(db.quotations.length + 1).padStart(3, '0');
      const quoteId = `QTE-${nextSeq}`;
      const newQuote = {
        id: quoteId,
        rfqId,
        vendorId,
        vendorName: vendorName || "Unknown Vendor",
        items,
        deliveryDays: parseInt(deliveryDays),
        terms: terms || "",
        submittedAt: new Date().toISOString()
      };

      db.quotations.push(newQuote);
      rfq.status = 'Quotations Received';

      await addLog(userEmail || vendorName, "Quotation Submitted", `Submitted bid ${quoteId} for ${rfqId}`);
      writeDB(db);
      return res.status(201).json(newQuote);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfqs/:id/select-quotation', async (req, res) => {
  const { id } = req.params;
  const { quotationId, userEmail } = req.body;

  if (!quotationId) {
    return res.status(400).json({ error: "Quotation ID is required to select." });
  }

  try {
    if (useMongo) {
      const rfq = await Rfq.findOne({ id });
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      const quotation = await Quotation.findOne({ id: quotationId });
      if (!quotation) {
        return res.status(404).json({ error: "Quotation not found." });
      }

      rfq.status = 'Pending Approval';
      rfq.selectedQuotation = quotationId;
      await rfq.save();

      await addLog(userEmail || "Procurement Officer", "Quotation Selected", `Selected ${quotationId} from ${quotation.vendorName} for ${id}. Status changed to Pending Approval.`);
      return res.json(rfq);
    } else {
      const db = readDB();
      const rfq = db.rfqs.find(r => r.id === id);
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      const quotation = db.quotations.find(q => q.id === quotationId);
      if (!quotation) {
        return res.status(404).json({ error: "Quotation not found." });
      }

      rfq.status = 'Pending Approval';
      rfq.selectedQuotation = quotationId;

      await addLog(userEmail || "Procurement Officer", "Quotation Selected", `Selected ${quotationId} from ${quotation.vendorName} for ${id}. Status changed to Pending Approval.`);
      writeDB(db);
      return res.json(rfq);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Manager Approvals Desk
app.post('/api/rfqs/:id/approve', async (req, res) => {
  const { id } = req.params;
  const { remarks, userEmail } = req.body;

  if (!remarks || remarks.trim() === '') {
    return res.status(400).json({ error: "Approval remarks are mandatory." });
  }

  try {
    if (useMongo) {
      const rfq = await Rfq.findOne({ id });
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      if (rfq.status !== 'Pending Approval') {
        return res.status(400).json({ error: "This RFQ does not require approval or is not pending." });
      }

      const selectedQte = await Quotation.findOne({ id: rfq.selectedQuotation });
      if (!selectedQte) {
        return res.status(400).json({ error: "Selected quotation is missing or invalid." });
      }

      rfq.status = 'Completed';
      rfq.remarks = remarks;

      const vendor = await Vendor.findOne({ id: selectedQte.vendorId });
      const vendorGst = vendor ? vendor.gstNumber : "27NOGST1234F1Z1";

      const totalPos = await PurchaseOrder.countDocuments({});
      const nextSeq = String(totalPos + 1).padStart(3, '0');
      const poId = `PO-2026-${nextSeq}`;
      rfq.purchaseOrderId = poId;
      await rfq.save();

      const poItems = rfq.items.map(rfqItem => {
        const quoteItem = selectedQte.items.find(qi => qi.name === rfqItem.name);
        const unitPrice = quoteItem ? quoteItem.unitPrice : 0;
        return {
          name: rfqItem.name,
          qty: rfqItem.qty,
          unitPrice: unitPrice,
          totalPrice: rfqItem.qty * unitPrice
        };
      });

      const subtotal = poItems.reduce((sum, item) => sum + item.totalPrice, 0);
      const gstRate = 0.18;
      const taxAmount = Math.round(subtotal * gstRate);
      const grandTotal = subtotal + taxAmount;

      const newPO = await PurchaseOrder.create({
        id: poId,
        rfqId: rfq.id,
        quotationId: selectedQte.id,
        vendorId: selectedQte.vendorId,
        vendorName: selectedQte.vendorName,
        vendorGst: vendorGst,
        items: poItems,
        subtotal,
        taxRate: gstRate,
        taxAmount,
        grandTotal,
        status: "Issued",
        createdAt: new Date(),
        emailSent: false
      });

      await addLog(userEmail || "Manager / Approver", "RFQ Approved & PO Issued", `Approved RFQ ${id}. Auto-generated ${poId} with Grand Total ₹${grandTotal}.`);
      return res.json({ rfq, purchaseOrder: newPO });
    } else {
      const db = readDB();
      const rfq = db.rfqs.find(r => r.id === id);
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      if (rfq.status !== 'Pending Approval') {
        return res.status(400).json({ error: "This RFQ does not require approval or is not pending." });
      }

      const selectedQte = db.quotations.find(q => q.id === rfq.selectedQuotation);
      if (!selectedQte) {
        return res.status(400).json({ error: "Selected quotation is missing or invalid." });
      }

      rfq.status = 'Completed';
      rfq.remarks = remarks;

      const vendor = db.vendors.find(v => v.id === selectedQte.vendorId);
      const vendorGst = vendor ? vendor.gstNumber : "27NOGST1234F1Z1";

      const nextSeq = String(db.purchaseOrders.length + 1).padStart(3, '0');
      const poId = `PO-2026-${nextSeq}`;
      rfq.purchaseOrderId = poId;

      const poItems = rfq.items.map(rfqItem => {
        const quoteItem = selectedQte.items.find(qi => qi.name === rfqItem.name);
        const unitPrice = quoteItem ? quoteItem.unitPrice : 0;
        return {
          name: rfqItem.name,
          qty: rfqItem.qty,
          unitPrice: unitPrice,
          totalPrice: rfqItem.qty * unitPrice
        };
      });

      const subtotal = poItems.reduce((sum, item) => sum + item.totalPrice, 0);
      const gstRate = 0.18;
      const taxAmount = Math.round(subtotal * gstRate);
      const grandTotal = subtotal + taxAmount;

      const newPO = {
        id: poId,
        rfqId: rfq.id,
        quotationId: selectedQte.id,
        vendorId: selectedQte.vendorId,
        vendorName: selectedQte.vendorName,
        vendorGst: vendorGst,
        items: poItems,
        subtotal,
        taxRate: gstRate,
        taxAmount,
        grandTotal,
        status: "Issued",
        createdAt: new Date().toISOString(),
        emailSent: false
      };

      db.purchaseOrders.push(newPO);
      await addLog(userEmail || "Manager / Approver", "RFQ Approved & PO Issued", `Approved RFQ ${id}. Auto-generated ${poId} with Grand Total ₹${grandTotal}.`);
      writeDB(db);
      return res.json({ rfq, purchaseOrder: newPO });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfqs/:id/reject', async (req, res) => {
  const { id } = req.params;
  const { remarks, userEmail } = req.body;

  if (!remarks || remarks.trim() === '') {
    return res.status(400).json({ error: "Rejection remarks are mandatory." });
  }

  try {
    if (useMongo) {
      const rfq = await Rfq.findOne({ id });
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      if (rfq.status !== 'Pending Approval') {
        return res.status(400).json({ error: "This RFQ is not pending approval." });
      }
      rfq.status = 'Rejected';
      rfq.remarks = remarks;
      await rfq.save();
      await addLog(userEmail || "Manager / Approver", "RFQ Rejected", `Rejected RFQ ${id}. Reason: ${remarks}`);
      return res.json(rfq);
    } else {
      const db = readDB();
      const rfq = db.rfqs.find(r => r.id === id);
      if (!rfq) {
        return res.status(404).json({ error: "RFQ not found." });
      }
      if (rfq.status !== 'Pending Approval') {
        return res.status(400).json({ error: "This RFQ is not pending approval." });
      }
      rfq.status = 'Rejected';
      rfq.remarks = remarks;
      await addLog(userEmail || "Manager / Approver", "RFQ Rejected", `Rejected RFQ ${id}. Reason: ${remarks}`);
      writeDB(db);
      return res.json(rfq);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Purchase Order & Billing Desk
app.get('/api/pos', async (req, res) => {
  const { role, vendorId } = req.query;

  try {
    if (useMongo) {
      if (role === 'Vendor') {
        if (!vendorId) {
          return res.status(400).json({ error: "Vendor ID required." });
        }
        const filtered = await PurchaseOrder.find({ vendorId });
        return res.json(filtered);
      }
      const pos = await PurchaseOrder.find({});
      return res.json(pos);
    } else {
      const db = readDB();
      if (role === 'Vendor') {
        if (!vendorId) {
          return res.status(400).json({ error: "Vendor ID required." });
        }
        const filtered = db.purchaseOrders.filter(p => p.vendorId === vendorId);
        return res.json(filtered);
      }
      return res.json(db.purchaseOrders);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pos/:id/send-email', async (req, res) => {
  const { id } = req.params;
  const { userEmail } = req.body;

  try {
    if (useMongo) {
      const po = await PurchaseOrder.findOneAndUpdate({ id }, { emailSent: true }, { new: true });
      if (!po) {
        return res.status(404).json({ error: "PO not found." });
      }
      await addLog(userEmail || "System", "Invoice Sent", `Simulated email delivery of PO Invoice ${id} to ${po.vendorName}.`);
      return res.json(po);
    } else {
      const db = readDB();
      const po = db.purchaseOrders.find(p => p.id === id);
      if (!po) {
        return res.status(404).json({ error: "PO not found." });
      }
      po.emailSent = true;
      await addLog(userEmail || "System", "Invoice Sent", `Simulated email delivery of PO Invoice ${id} to ${po.vendorName}.`);
      writeDB(db);
      return res.json(po);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Activity Feed Logs API
app.get('/api/logs', async (req, res) => {
  try {
    if (useMongo) {
      const logs = await Log.find({}).sort({ timestamp: -1 }).limit(30);
      res.json(logs);
    } else {
      const db = readDB();
      res.json(db.logs.slice(0, 30));
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Catch-all route to serve the SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Connect to MongoDB and Boot Server
console.log("Connecting to MongoDB at:", MONGODB_URI);
mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 2000 })
  .then(async () => {
    console.log("===============================================");
    console.log(" Connected to MongoDB successfully. Using MongoDB.");
    console.log("===============================================");
    useMongo = true;
    await seedDB();
  })
  .catch(err => {
    console.warn("===============================================");
    console.warn(" MongoDB connection failed. Falling back to db.json.");
    console.warn(" Reason:", err.message);
    console.warn("===============================================");
    useMongo = false;
  })
  .finally(() => {
    app.listen(PORT, () => {
      console.log(` VendorBridge Server running on http://localhost:${PORT}`);
      console.log(` Mode: Full-Stack ERP Server (Dual Storage Mode)`);
      console.log(`===============================================`);
    });
  });
