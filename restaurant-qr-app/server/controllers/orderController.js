const Order = require('../models/Order');
const Branch = require('../models/Branch');
const Cafe = require('../models/Cafe');
const OperationalConfig = require('../models/OperationalConfig');
const PaymentConfig = require('../models/PaymentConfig');
const MenuItem = require('../models/MenuItem');
const User = require('../models/User');
const mongoose = require('mongoose');
const { deductInventoryForOrder, restoreInventoryForOrder, updateMenuItemAvailabilityFromInventory } = require('./inventoryController');
const { printReceipt } = require('../services/printerService');

// Active branches in-memory cache with 60s TTL
const branchCache = new Map();
const CACHE_TTL = 60000; // 60 seconds

const getCachedBranch = async (cacheKey, queryFn) => {
  const now = Date.now();
  if (branchCache.has(cacheKey)) {
    const entry = branchCache.get(cacheKey);
    if (now - entry.timestamp < CACHE_TTL) {
      return entry.data;
    }
  }
  const result = await queryFn();
  branchCache.set(cacheKey, { data: result, timestamp: now });
  return result;
};

// Global in-memory order submission lock cache to prevent duplicate orders within 15 seconds
const orderSubmissionLockCache = new Map();

// helper to emit order updates over Socket.io
const emitOrderUpdated = async (order, branchMap = null) => {
  if (!order) return;
  try {
    const { getIO } = require('../config/socket');
    const io = getIO();
    if (!io) {
      console.warn('[SOCKET] io not initialized, skipping real-time emit');
      return;
    }

    let branchStr = String(order.branchId || '');
    if (mongoose.isValidObjectId(branchStr)) {
      let branchDoc;
      if (branchMap && branchMap.has(branchStr)) {
        branchDoc = branchMap.get(branchStr);
      } else {
        branchDoc = await getCachedBranch(`id:${branchStr}`, () => Branch.findById(branchStr).lean());
        if (branchMap && branchDoc) branchMap.set(branchStr, branchDoc);
      }
      if (branchDoc) {
        branchStr = branchDoc.branchId;
      }
    }
    const orderIdStr = String(order._id || '');
    const cafeId = order.cafeId;

    // Broadcast standard events (camelCase & snake_case) to all rooms
    if (branchStr) {
      io.to(`cafe:${cafeId}:branch:${branchStr}`).emit('orderCreated', order);
      io.to(`cafe:${cafeId}:branch:${branchStr}`).emit('orderUpdated', order);
      io.to(`cafe:${cafeId}:branch:${branchStr}`).emit('order_created', order);
      io.to(`cafe:${cafeId}:branch:${branchStr}`).emit('order_updated', order);
      io.to(`branch_${cafeId}_${branchStr}`).emit('orderCreated', order);
      io.to(`branch_${cafeId}_${branchStr}`).emit('orderUpdated', order);
      io.to(`branch_${cafeId}_${branchStr}`).emit('order_created', order);
      io.to(`branch_${cafeId}_${branchStr}`).emit('order_updated', order);
    }
    io.to(`cafe:${cafeId}`).emit('orderCreated', order);
    io.to(`cafe:${cafeId}`).emit('orderUpdated', order);
    io.to(`cafe:${cafeId}`).emit('order_created', order);
    io.to(`cafe:${cafeId}`).emit('order_updated', order);
    io.to(`cafe_${cafeId}`).emit('orderCreated', order);
    io.to(`cafe_${cafeId}`).emit('orderUpdated', order);
    io.to(`cafe_${cafeId}`).emit('order_created', order);
    io.to(`cafe_${cafeId}`).emit('order_updated', order);

    io.to(`cafe:${cafeId}:owner`).emit('orderCreated', order);
    io.to(`cafe:${cafeId}:owner`).emit('orderUpdated', order);
    io.to(`cafe:${cafeId}:owner`).emit('order_created', order);
    io.to(`cafe:${cafeId}:owner`).emit('order_updated', order);
    io.to(`cafe_${cafeId}_owner`).emit('orderCreated', order);
    io.to(`cafe_${cafeId}_owner`).emit('orderUpdated', order);
    io.to(`cafe_${cafeId}_owner`).emit('order_created', order);
    io.to(`cafe_${cafeId}_owner`).emit('order_updated', order);

    io.to(`order:${orderIdStr}`).emit('orderUpdated', order);
    io.to(`order:${orderIdStr}`).emit('order_updated', order);
    io.to(`order_${orderIdStr}`).emit('orderUpdated', order);
    io.to(`order_${orderIdStr}`).emit('order_updated', order);

    // Dashboard Realtime Sync Event
    const syncPayload = { cafeId, branchId: branchStr || 'all', model: 'Order', action: 'update', orderId: orderIdStr };
    io.to(`cafe:${cafeId}`).emit('dashboard_realtime_sync', syncPayload);
    io.to(`cafe_${cafeId}`).emit('dashboard_realtime_sync', syncPayload);
    io.to(`cafe:${cafeId}:owner`).emit('dashboard_realtime_sync', syncPayload);
    io.to(`cafe_${cafeId}_owner`).emit('dashboard_realtime_sync', syncPayload);

    // If order payment is paid, broadcast payment events
    if (order.paymentStatus === 'Paid') {
      if (branchStr) {
        io.to(`cafe:${cafeId}:branch:${branchStr}`).emit('paymentCompleted', order);
        io.to(`branch_${cafeId}_${branchStr}`).emit('payment_completed', order);
      }
      io.to(`cafe:${cafeId}:owner`).emit('paymentCompleted', order);
      io.to(`cafe_${cafeId}_owner`).emit('payment_completed', order);
      io.to(`order:${orderIdStr}`).emit('paymentCompleted', order);
      io.to(`order_${orderIdStr}`).emit('payment_completed', order);
    }
    console.log(`[SOCKET] Broadcasted updates for order ${orderIdStr}`);
  } catch (err) {
    console.error('[SOCKET] Error emitting order updates:', err.message);
  }
};

// A helper to append fallback values to legacy orders
const appendLegacyFallback = async (order, branchMap = null) => {
  if (!order) return order;
  const orderObj = order.toObject ? order.toObject() : order;

  // Resolve the branch code string if it's an ObjectId in the DB
  if (orderObj.branchId && mongoose.isValidObjectId(orderObj.branchId)) {
    let branchDoc;
    const branchIdStr = String(orderObj.branchId);
    if (branchMap && branchMap.has(branchIdStr)) {
      branchDoc = branchMap.get(branchIdStr);
    } else {
      branchDoc = await getCachedBranch(`id:${branchIdStr}`, () => Branch.findById(orderObj.branchId).lean());
      if (branchMap && branchDoc) branchMap.set(branchIdStr, branchDoc);
    }
    if (branchDoc) {
      orderObj.branchObjectId = branchIdStr;
      orderObj.branchId = branchDoc.branchId; // e.g. "BR002"
    }
  }

  if (!orderObj.branchId || !orderObj.branchName) {
    // Legacy fallback
    // Find the default branch or first branch of the cafe
    let defaultBranch;
    const targetCafeId = orderObj.cafeId;
    if (branchMap && branchMap.has(targetCafeId)) {
      defaultBranch = branchMap.get(targetCafeId);
    } else {
      defaultBranch = await getCachedBranch(`cafe:${targetCafeId}`, () => Branch.findOne({ cafeId: targetCafeId }).lean()) || {
        _id: null,
        branchName: 'Primary Location',
        address: ''
      };
      if (branchMap) branchMap.set(targetCafeId, defaultBranch);
    }
    orderObj.branchId = orderObj.branchId || defaultBranch.branchId || 'default';
    orderObj.branchName = orderObj.branchName || defaultBranch.branchName;
    orderObj.branchAddress = orderObj.branchAddress || defaultBranch.address;
  }

  if (!orderObj.cafeName || !orderObj.cafeLogo || !orderObj.cafeGstNumber) {
    const targetCafeId = orderObj.cafeId;
    const defaultCafe = await getCachedBranch(`cafeInfo:${targetCafeId}`, () => Cafe.findOne({ cafeId: targetCafeId }).lean());
    if (defaultCafe) {
      orderObj.cafeName = orderObj.cafeName || defaultCafe.name || 'Our Cafe';
      orderObj.cafeLogo = orderObj.cafeLogo || defaultCafe.logoUrl || '';
      orderObj.cafeGstNumber = orderObj.cafeGstNumber || defaultCafe.gstNumber || '';
      orderObj.cafeSupportNumber = orderObj.cafeSupportNumber || defaultCafe.supportNumber || '';
    } else {
      orderObj.cafeName = orderObj.cafeName || 'Our Cafe';
      orderObj.cafeLogo = orderObj.cafeLogo || '';
      orderObj.cafeGstNumber = orderObj.cafeGstNumber || '';
      orderObj.cafeSupportNumber = orderObj.cafeSupportNumber || '';
    }
  }

  if (!orderObj.invoiceId || !orderObj.receiptId || !orderObj.kotId || !orderObj.potId) {
    const hexId = String(orderObj._id).slice(-6).toUpperCase();
    orderObj.invoiceId = orderObj.invoiceId || 'INV-' + hexId;
    orderObj.receiptId = orderObj.receiptId || 'REC-' + hexId;
    orderObj.kotId = orderObj.kotId || 'KOT-' + hexId;
    orderObj.potId = orderObj.potId || 'POT-' + hexId;
  }

  if (!orderObj.grandTotal) {
    orderObj.grandTotal = orderObj.totalAmount || 0;
    orderObj.subtotal = orderObj.subtotal !== undefined ? orderObj.subtotal : orderObj.grandTotal;
    orderObj.tax = orderObj.tax !== undefined ? orderObj.tax : 0;
  }

  return orderObj;
};

// @desc    Create a new order
// @route   POST /api/orders
// @access  Public
const createOrder = async (req, res, next) => {
  try {
    console.log(`[ORDER CONTROLLER] Body entering createOrder controller:`, req.body);
    const { 
      cafeId, 
      branchId, 
      tableNumber, 
      items, 
      totalAmount, 
      customerName, 
      customerEmail, 
      customerPhone, 
      specialInstructions, 
      source, 
      staffId, 
      paymentStatus, 
      paymentMethod, 
      orderSource, 
      createdBy, 
      createdByRole,
      subtotal,
      tax,
      grandTotal,
      razorpayPaymentId
    } = req.body;

    const targetCafeId = cafeId;
    if (!targetCafeId) {
      return res.status(400).json({ success: false, message: 'Missing cafeId' });
    }
    const Cafe = require('../models/Cafe');
    const targetCafe = await Cafe.findOne({ cafeId: targetCafeId });
    if (targetCafe && targetCafe.isDeleted) {
      return res.status(403).json({ success: false, message: 'This cafe has been deleted. Order placement is disabled.' });
    }

    // 1. Simple validation
    if (!tableNumber) {
      return res.status(400).json({ success: false, message: 'Table number is required' });
    }
    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Order must contain at least one item' });
    }
    if (totalAmount === undefined || totalAmount === null) {
      return res.status(400).json({ success: false, message: 'Total amount is required' });
    }
    if (!branchId) {
      return res.status(400).json({ success: false, message: 'Branch information missing' });
    }

    const activeCafeId = cafeId;
    if (!activeCafeId) {
      return res.status(400).json({ success: false, message: 'Missing cafeId' });
    }

    // 2. Cafe Validation
    const resolvedCafe = await Cafe.findOne({ cafeId: activeCafeId }).lean();
    if (!resolvedCafe) {
      return res.status(400).json({ success: false, message: 'Cafe not found' });
    }
    if (resolvedCafe.isActive === false) {
      return res.status(403).json({ success: false, message: 'This cafe is currently inactive' });
    }
    if (resolvedCafe.subscriptionStatus !== 'Active') {
      return res.status(403).json({ success: false, message: 'This cafe subscription is suspended or expired' });
    }

    // 3. Branch Validation
    let resolvedBranch = null;
    if (branchId && branchId !== 'default') {
      resolvedBranch = await Branch.findOne({
        $or: [
          { branchId: branchId },
          { _id: mongoose.isValidObjectId(branchId) ? branchId : undefined }
        ],
        cafeId: activeCafeId
      }).lean();
    }

    // Fallback: search for any active branch of this cafe
    if (!resolvedBranch) {
      resolvedBranch = await Branch.findOne({ cafeId: activeCafeId, isActive: { $ne: false } }).sort({ isMain: -1, createdAt: 1 }).lean()
                    || await Branch.findOne({ cafeId: activeCafeId }).lean();
    }

    // If still no branch exists for this cafe, auto-create a default one
    if (!resolvedBranch) {
      const newBranch = new Branch({
        name: 'Main Branch',
        branchId: 'default',
        cafeId: activeCafeId,
        isActive: true,
        isMain: true
      });
      const savedB = await newBranch.save();
      resolvedBranch = savedB.toObject();
    }

    if (resolvedBranch.isActive === false) {
      return res.status(403).json({ success: false, message: 'This branch is currently inactive' });
    }

    // 4. Table Validation
    const isExtraSale = (String(orderSource).toUpperCase() === 'EXTRA_SALE' || String(source).toUpperCase() === 'EXTRA_SALE');
    const activeTableNumber = isExtraSale ? 'EXTRA-SALE' : String(tableNumber || 'Takeaway').trim();
    let validatedTable = req.resolvedTable;
    if (!isExtraSale && activeTableNumber !== 'Takeaway' && activeTableNumber !== 'Walk-in') {
      if (!validatedTable) {
        const { resolveAndSelfHealTable } = require('../utils/tableHelper');
        validatedTable = await resolveAndSelfHealTable(activeCafeId, resolvedBranch.branchId, activeTableNumber);
      }
      if (!validatedTable) {
        return res.status(400).json({ success: false, message: `Table ${activeTableNumber} does not exist in this branch` });
      }
    }

    // Extract customer details (handles both flat and nested 'customer' payload structure)
    const customerObj = req.body.customer || {};
    const isStaffOrder = isExtraSale || (source === 'STAFF' || orderSource === 'STAFF' || (req.user && ['admin', 'owner', 'manager', 'chef', 'waiter', 'cashier', 'waiter_cashier', 'staff'].includes(req.user.role)));
    const defaultName = isExtraSale ? 'Extra Sale' : (isStaffOrder ? (req.user?.name || 'Staff') : 'Guest Customer');
    const finalCustomerName = (customerName || customerObj.name || defaultName).trim();
    const finalCustomerEmail = (customerEmail || customerObj.email || (isStaffOrder ? 'staff@cafesystem.local' : '')).trim();
    const finalCustomerPhone = (customerPhone || customerObj.phone || '').trim();

    // 6. Menu and Cart Item Validation
    let computedTotal = 0;
    const validatedItems = [];

    if (isExtraSale) {
      const extraSaleAmount = Number(totalAmount) || 0;
      computedTotal = extraSaleAmount;
      validatedItems.push({
        id: String(new mongoose.Types.ObjectId()),
        name: (items && items[0]?.name) || specialInstructions || 'Extra Sale / Tip',
        price: extraSaleAmount,
        quantity: 1,
        image: '/images/default-food.png'
      });
    } else {
      for (const item of items) {
        const itemId = item.id || item._id;
        if (!mongoose.isValidObjectId(itemId)) {
          return res.status(400).json({ success: false, message: `Invalid item ID: ${itemId}` });
        }
        if (!item.quantity || Number(item.quantity) <= 0) {
          return res.status(400).json({ success: false, message: `Invalid quantity for item ${item.name || 'Unnamed'}` });
        }

        // Find the menu item bypassing branch filter
        let dbItem = await MenuItem.findOne({ _id: itemId, cafeId: activeCafeId }, null, { bypassBranchFilter: true }).lean();

        if (!dbItem) {
          return res.status(400).json({ success: false, message: `Menu item "${item.name || itemId}" not found` });
        }

        if (dbItem.available === false || dbItem.isHidden === true) {
          return res.status(400).json({ success: false, message: `Menu item "${dbItem.name}" is currently out of stock or unavailable` });
        }

        const itemPrice = dbItem.price;
        const itemQty = Number(item.quantity);
        computedTotal += itemPrice * itemQty;

        validatedItems.push({
          id: String(dbItem._id),
          name: dbItem.name,
          price: itemPrice,
          quantity: itemQty,
          image: dbItem.image || dbItem.imageUrl || '/images/default-food.png'
        });
      }
    }

    // 7. Payment Config tax and platformCharge
    const paymentConfig = await PaymentConfig.findOne({ cafeId: activeCafeId, branchId: resolvedBranch.branchId }).lean()
      || await PaymentConfig.findOne({ cafeId: activeCafeId }).lean();
    const taxRate = (!isExtraSale && paymentConfig && paymentConfig.taxRate !== undefined) ? Number(paymentConfig.taxRate) : 0;
    const platformCharge = (!isExtraSale && paymentConfig && paymentConfig.platformCharge !== undefined) ? Number(paymentConfig.platformCharge) : 0;

    const finalSubtotal = computedTotal;
    const finalTax = Number((finalSubtotal * (taxRate / 100)).toFixed(2));
    const finalGrandTotal = Number((finalSubtotal + finalTax + platformCharge).toFixed(2));

    // Resolve ownerId
    let resolvedOwnerId = null;
    if (resolvedCafe) {
      if (resolvedCafe.ownerId) {
        resolvedOwnerId = resolvedCafe.ownerId;
      } else if (resolvedCafe.ownerEmail) {
        const ownerUser = await User.findOne({ email: resolvedCafe.ownerEmail, role: { $in: ['admin', 'owner', 'ADMIN', 'OWNER'] } }).lean();
        if (ownerUser) {
          resolvedOwnerId = ownerUser._id;
        }
      }
    }

    // 8. Unique ID and Sequence Generation
    const newOrderId = new mongoose.Types.ObjectId();
    const uniqueId = String(newOrderId).slice(-8).toUpperCase();

    // Normalize source and orderSource to keep them perfectly synchronized
    let normalizedSource = 'QR';
    let normalizedOrderSource = 'QR';
    if (isExtraSale) {
      normalizedSource = 'STAFF';
      normalizedOrderSource = 'EXTRA_SALE';
    } else if (String(orderSource).toUpperCase() === 'STAFF_CONSUMPTION' || req.body.isStaffMeal || String(activeTableNumber).toLowerCase().includes('staff') || String(activeTableNumber).toLowerCase().includes('owner')) {
      normalizedSource = 'STAFF';
      normalizedOrderSource = 'STAFF_CONSUMPTION';
    } else {
      const staffSourceValues = ['STAFF', 'MANUAL', 'TAKEAWAY', 'WALK_IN', 'DINE_IN', 'STAFF_CONSUMPTION'];
      if (staffSourceValues.includes(String(source).toUpperCase()) || staffSourceValues.includes(String(orderSource).toUpperCase())) {
        normalizedSource = 'STAFF';
        normalizedOrderSource = orderSource ? String(orderSource).toUpperCase() : 'STAFF';
        if (!['QR', 'MANUAL', 'TAKEAWAY', 'WALK_IN', 'DINE_IN', 'STAFF', 'STAFF_CONSUMPTION'].includes(normalizedOrderSource)) {
          normalizedOrderSource = 'STAFF';
        }
      }
    }

    console.log(`[ORDER CONTROLLER] About to instantiate and save Order. Payload:`, {
      cafeId: activeCafeId,
      branchId: resolvedBranch ? resolvedBranch.branchId : (branchId || 'default'),
      tableNumber: activeTableNumber,
      customerName: finalCustomerName,
      customerPhone: finalCustomerPhone,
      items: validatedItems,
      totalAmount: finalGrandTotal
    });

    // 8b. Duplicate Order De-duplication Guard (prevents rapid double-clicks / retries within 15 seconds)
    const orderBranchKey = resolvedBranch ? resolvedBranch.branchId : (branchId || 'default');
    const itemsFingerprint = validatedItems
      .map(i => `${i.id || i._id}:${i.quantity}`)
      .sort()
      .join('|');
    const orderFingerprint = `${activeCafeId}:${orderBranchKey}:${activeTableNumber}:${finalGrandTotal}:${itemsFingerprint}`;
    const nowMs = Date.now();

    // Check in-memory debounce lock (15s window)
    if (orderSubmissionLockCache.has(orderFingerprint)) {
      const lockEntry = orderSubmissionLockCache.get(orderFingerprint);
      if (nowMs - lockEntry.timestamp < 15000 && lockEntry.order) {
        console.log(`[ORDER CONTROLLER] ⚠️ Suppressed in-memory duplicate order submission for Table ${activeTableNumber} (₹${finalGrandTotal})`);
        return res.status(200).json({ success: true, data: lockEntry.order, duplicatePrevented: true });
      }
    }

    // Check recent database record (within last 20 seconds) for this table and amount
    const recentDuplicate = await Order.findOne({
      cafeId: activeCafeId,
      branchId: orderBranchKey,
      tableNumber: activeTableNumber,
      totalAmount: finalGrandTotal,
      createdAt: { $gte: new Date(Date.now() - 20000) }
    }).sort({ createdAt: -1 });

    if (recentDuplicate) {
      const recentItemsFingerprint = (recentDuplicate.items || [])
        .map(i => `${i.id || i._id}:${i.quantity}`)
        .sort()
        .join('|');
      if (recentItemsFingerprint === itemsFingerprint) {
        console.log(`[ORDER CONTROLLER] ⚠️ Suppressed DB duplicate order submission for Table ${activeTableNumber} (₹${finalGrandTotal}) - ID: ${recentDuplicate._id}`);
        const formattedExisting = await appendLegacyFallback(recentDuplicate);
        return res.status(200).json({ success: true, data: formattedExisting, duplicatePrevented: true });
      }
    }

    // Build the order document
    const newOrder = new Order({
      _id: newOrderId,
      cafeId: activeCafeId,
      branchId: resolvedBranch ? resolvedBranch.branchId : (branchId || 'default'),
      branchObjectId: resolvedBranch ? resolvedBranch._id : null,
      branchName: resolvedBranch ? resolvedBranch.branchId : (branchId || 'default'),
      branchAddress: resolvedBranch ? resolvedBranch.address : '',
      cafeName: resolvedCafe ? resolvedCafe.name : 'Our Cafe',
      cafeLogo: resolvedCafe ? resolvedCafe.logoUrl : '',
      cafeGstNumber: resolvedCafe ? resolvedCafe.gstNumber : '',
      cafeSupportNumber: resolvedCafe ? resolvedCafe.supportNumber : '',
      ownerId: resolvedOwnerId,
      customerId: finalCustomerPhone || finalCustomerEmail || '',
      invoiceId: 'INV-' + uniqueId,
      receiptId: 'REC-' + uniqueId,
      kotId: 'KOT-' + uniqueId,
      potId: 'POT-' + uniqueId,
      razorpayPaymentId: razorpayPaymentId || '',
      tableNumber: activeTableNumber,
      items: validatedItems,
      totalAmount: finalGrandTotal,
      status: isExtraSale ? 'Completed' : (normalizedOrderSource === 'STAFF_CONSUMPTION' ? 'Completed' : 'Placed'),
      customerName: normalizedOrderSource === 'STAFF_CONSUMPTION' ? (createdBy || req.user?.name || 'Owner / Staff') : finalCustomerName,
      customerEmail: finalCustomerEmail,
      customerPhone: finalCustomerPhone,
      specialInstructions: specialInstructions || (normalizedOrderSource === 'STAFF_CONSUMPTION' ? 'Owner / Staff Consumption (Complimentary)' : ''),
      paymentStatus: isExtraSale ? 'Paid' : (normalizedOrderSource === 'STAFF_CONSUMPTION' ? 'Complimentary' : (paymentStatus || 'Pending')),
      paymentMethod: normalizedOrderSource === 'STAFF_CONSUMPTION' ? 'Staff_Meal' : (paymentMethod || (isExtraSale ? 'Cash' : 'Pending')),
      paidAmount: normalizedOrderSource === 'STAFF_CONSUMPTION' ? 0 : (req.body.paidAmount || 0),
      cashAmount: normalizedOrderSource === 'STAFF_CONSUMPTION' ? 0 : (req.body.cashAmount || 0),
      onlineAmount: normalizedOrderSource === 'STAFF_CONSUMPTION' ? 0 : (req.body.onlineAmount || 0),
      orderSource: normalizedOrderSource,
      createdBy: normalizedOrderSource === 'STAFF_CONSUMPTION' ? (createdBy || req.user?.name || 'Staff') : (createdBy || ''),
      createdByRole: normalizedOrderSource === 'STAFF_CONSUMPTION' ? (createdByRole || req.user?.role || 'Staff') : (createdByRole || ''),
      subtotal: finalSubtotal,
      tax: finalTax,
      grandTotal: finalGrandTotal,
      source: normalizedSource,
      staffId: staffId || null
    });

    const savedOrder = await newOrder.save();

    // 10. Auto update menu availability from inventory (run asynchronously in background)
    const activeBId = resolvedBranch ? resolvedBranch.branchId : 'default';
    updateMenuItemAvailabilityFromInventory(activeCafeId, null, activeBId)
      .catch(invErr => console.warn('Background menu availability update warning during order creation:', invErr.message));

    const formattedOrder = await appendLegacyFallback(savedOrder);

    // Cache this order fingerprint to debounce duplicate submissions for 15s
    orderSubmissionLockCache.set(orderFingerprint, {
      timestamp: nowMs,
      order: formattedOrder
    });
    if (orderSubmissionLockCache.size > 200) {
      const oldestKey = orderSubmissionLockCache.keys().next().value;
      orderSubmissionLockCache.delete(oldestKey);
    }

    // Broadcast the new order over socket
    await emitOrderUpdated(formattedOrder);

    return res.status(201).json({ success: true, data: formattedOrder });
  } catch (error) {
    error.controllerName = 'orderController';
    error.serviceName = 'createOrder';
    next(error);
  }
};

// @desc    Get all orders
// @route   GET /api/orders
// @access  Public (Owner/Staff Dashboards)
const getOrders = async (req, res, next) => {
  try {
    const filterQuery = {};
    const cafeId = req.cafeId || req.query.cafeId || (req.user && req.user.cafeId);
    if (!cafeId) {
      return res.status(400).json({ success: false, message: 'Missing cafeId' });
    }
    if (cafeId) filterQuery.cafeId = cafeId;

    const isStaff = ['manager', 'chef', 'waiter', 'cashier', 'staff'].includes((req.user?.role || '').toLowerCase());
    const queryBranch = req.query.branchId || req.headers['x-branch-id'];
    const activeBranchId = isStaff ? req.user?.assignedBranch : queryBranch;
    
    if (activeBranchId && activeBranchId !== 'all') {
      const branchDoc = await getCachedBranch(`mode:${activeBranchId}:${cafeId}`, () => Branch.findOne({
        $or: [
          { branchId: activeBranchId },
          { _id: mongoose.isValidObjectId(activeBranchId) ? activeBranchId : undefined }
        ],
        cafeId
      }).lean());

      if (branchDoc) {
        filterQuery.branchId = {
          $in: [
            branchDoc.branchId,
            String(branchDoc._id),
            branchDoc._id
          ]
        };
      } else {
        filterQuery.branchId = activeBranchId;
      }
    }

    if (req.query.active === 'true') {
      filterQuery.status = { $nin: ['Completed', 'Cancelled'] };
      filterQuery.isDeleted = { $ne: true };
      // Limit live active orders to last 24 hours if no explicit date is provided
      if (!req.query.date && req.query.allTime !== 'true') {
        const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
        filterQuery.createdAt = { $gte: last24h };
      }
    } else if (!req.query.status && req.query.includeCancelled !== 'true') {
      // Exclude cancelled/deleted orders from general lists unless explicitly requested
      filterQuery.status = { $nin: ['Cancelled', 'cancelled'] };
      filterQuery.isDeleted = { $ne: true };
      if (!req.query.date && req.query.allTime !== 'true') {
        const last30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        filterQuery.createdAt = { $gte: last30Days };
      }
    }
    if (req.query.status) {
      filterQuery.status = req.query.status;
    }

    if (req.query.date && req.query.active !== 'true') {
      const parts = req.query.date.split('-');
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const startOfDay = new Date(Date.UTC(year, month, day) - (5.5 * 60 * 60 * 1000));
        const endOfDay = new Date(Date.UTC(year, month, day + 1) - (5.5 * 60 * 60 * 1000));
        filterQuery.createdAt = { $gte: startOfDay, $lt: endOfDay };
      }
    }

    const orders = await Order.find(filterQuery, null, { bypassBranchFilter: true }).sort({ createdAt: -1 }).limit(200).lean();
    const branchMap = new Map();
    const allBranches = await Branch.find({ cafeId }).lean();
    allBranches.forEach(b => {
      branchMap.set(String(b._id), b);
      branchMap.set(String(b.branchId), b);
    });

    const formattedOrders = [];
    for (const order of orders) {
      formattedOrders.push(await appendLegacyFallback(order, branchMap));
    }

    return res.status(200).json({ success: true, count: formattedOrders.length, data: formattedOrders });
  } catch (error) {
    error.controllerName = 'orderController';
    error.serviceName = 'getOrders';
    next(error);
  }
};

// @desc    Get order by ID
// @route   GET /api/orders/:id
// @access  Public
const getOrderById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const order = await Order.findById(id, null, { bypassBranchFilter: true }).lean();
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    const formattedOrder = await appendLegacyFallback(order);
    return res.status(200).json({ success: true, data: formattedOrder });
  } catch (error) {
    error.controllerName = 'orderController';
    error.serviceName = 'getOrderById';
    next(error);
  }
};

// Global in-memory print debounce cache to prevent duplicate triggers
const printLockCache = new Map();

// @desc    Print order receipt (POS or KOT) on-demand
// @route   POST /api/orders/:id/print
// @access  Private (Staff/Owner)
const printOrderReceipt = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { type } = req.body; // 'KOT' or 'POS' (default 'POS')
    const jobType = type || 'POS';

    const order = await Order.findOne({ _id: id }, null, { bypassBranchFilter: true }).lean();
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const orderKey = `${String(order._id || id)}_${jobType}`;
    const now = Date.now();
    if (printLockCache.has(orderKey) && (now - printLockCache.get(orderKey) < 4000)) {
      console.log(`[ORDER CONTROLLER] ⚠️ Debounced duplicate print request for order ${orderKey}`);
      return res.status(200).json({ success: true, message: `Print (${jobType}) already processing` });
    }
    printLockCache.set(orderKey, now);
    if (printLockCache.size > 200) {
      const oldest = printLockCache.keys().next().value;
      printLockCache.delete(oldest);
    }

    const formattedOrder = await appendLegacyFallback(order);

    // 1. Broadcast real-time print job event over Socket.io so the local bridge picks it up automatically
    try {
      const { getIO } = require('../config/socket');
      const io = getIO();
      if (io) {
        // Emit once to normalized room
        io.to(`cafe:${order.cafeId}`).emit('print:job', { order: formattedOrder, type: jobType });
        // Broadcast order update so owner monitor orders updates in real-time
        await emitOrderUpdated(order);
      }
    } catch (sockErr) {
      console.warn('Socket print event warning:', sockErr.message);
    }

    // 2. Direct local network printer (guarded with deduplication in printerService)
    printReceipt(formattedOrder, jobType).catch(err => {
      console.warn('Local printReceipt notice:', err.message);
    });

    return res.status(200).json({ success: true, message: `Receipt (${jobType}) sent to printer successfully` });
  } catch (error) {
    error.controllerName = 'orderController';
    error.serviceName = 'printOrderReceipt';
    next(error);
  }
};

// @desc    Update order status
// @route   PATCH /api/orders/:id/status
// @access  Private (Owner/Staff)
const updateOrderStatus = async (req, res, next) => {
  try {
    const { status, paymentStatus, paymentMethod } = req.body;
    const { id } = req.params;

    const order = await Order.findById(id, null, { bypassBranchFilter: true });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const activeBranchId = order.branchId || req.branchId || 'default';
    const branch = await getCachedBranch(`mode:${activeBranchId}:${order.cafeId || req.cafeId}`, () => Branch.findOne({ 
      $or: [
        { branchId: activeBranchId },
        { _id: mongoose.isValidObjectId(activeBranchId) ? activeBranchId : undefined }
      ],
      cafeId: order.cafeId || req.cafeId
    }).lean());

    const updateFields = {};

    if (status !== undefined) {
      const allowedStatuses = ['Placed', 'Preparing', 'Ready', 'Delivered', 'Completed'];
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ success: false, message: `Invalid status. Must be one of: ${allowedStatuses.join(', ')}` });
      }
      updateFields.status = status;

      // Permanent Audit Trail updates
      if (status === 'Preparing') {
        updateFields.preparingBy = req.user._id;
        updateFields.preparingByName = req.user.name;
        updateFields.preparingAt = new Date();
      } else if (status === 'Ready') {
        updateFields.readyBy = req.user._id;
        updateFields.readyByName = req.user.name;
        updateFields.readyAt = new Date();
      } else if (status === 'Delivered') {
        updateFields.servedBy = req.user._id;
        updateFields.servedByName = req.user.name;
        updateFields.servedAt = new Date();
      } else if (status === 'Completed') {
        updateFields.paidBy = req.user._id;
        updateFields.paidByName = req.user.name;
        updateFields.paidAt = new Date();
        updateFields.paymentStatus = 'Paid';
        if (paymentMethod) {
          updateFields.paymentMethod = paymentMethod;
        } else if (order.paymentMethod === 'Pending' || !order.paymentMethod) {
          updateFields.paymentMethod = 'Cash'; // Default fallback
        }
      }
    }

    if (paymentStatus !== undefined) {
      const allowedPaymentStatuses = ['Pending', 'Paid', 'Failed', 'Complimentary', 'Partially_Paid'];
      if (!allowedPaymentStatuses.includes(paymentStatus)) {
        return res.status(400).json({ success: false, message: `Invalid paymentStatus. Must be one of: ${allowedPaymentStatuses.join(', ')}` });
      }
      updateFields.paymentStatus = paymentStatus;
      if (paymentStatus === 'Paid' || paymentStatus === 'Complimentary') {
        updateFields.paidAt = new Date();
      }
      if (paymentMethod) {
        updateFields.paymentMethod = paymentMethod;
      }
    }

    if (req.body.paidAmount !== undefined) {
      updateFields.paidAmount = Number(req.body.paidAmount) || 0;
    }
    if (req.body.cashAmount !== undefined) {
      updateFields.cashAmount = Number(req.body.cashAmount) || 0;
    }
    if (req.body.onlineAmount !== undefined) {
      updateFields.onlineAmount = Number(req.body.onlineAmount) || 0;
    }

    if (paymentMethod !== undefined) {
      const allowedPaymentMethods = ['Online', 'Counter', 'Pending', 'Cash', 'UPI', 'Card', 'Staff_Meal', 'Complimentary', 'Split'];
      if (!allowedPaymentMethods.includes(paymentMethod)) {
        return res.status(400).json({ success: false, message: `Invalid paymentMethod. Must be one of: ${allowedPaymentMethods.join(', ')}` });
      }
      updateFields.paymentMethod = paymentMethod;
    }

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid fields provided for update. Must be status, paymentStatus, or paymentMethod.' });
    }

    const updatedOrder = await Order.findOneAndUpdate(
      { _id: id },
      { $set: updateFields },
      { returnDocument: 'after', runValidators: true, bypassBranchFilter: true }
    ).lean();

    if (!updatedOrder) {
      return res.status(404).json({ success: false, message: 'Order update failed or order not found' });
    }

    // Auto deduct inventory (run asynchronously in background to not block response)
    if (['Ready', 'Completed', 'Delivered'].includes(updatedOrder.status) && !updatedOrder.inventoryDeducted) {
      deductInventoryForOrder(updatedOrder._id, updatedOrder.cafeId, updatedOrder.items)
        .catch(err => console.warn('Background inventory deduction warning during status update:', err.message));
    }

    const branchMap = new Map();
    if (branch) {
      if (branch._id) branchMap.set(String(branch._id), branch);
      if (branch.branchId) branchMap.set(String(branch.branchId), branch);
    }

    const formattedOrder = await appendLegacyFallback(updatedOrder, branchMap);

    // Broadcast update events over sockets
    await emitOrderUpdated(formattedOrder, branchMap);

    return res.status(200).json({ success: true, data: formattedOrder });
  } catch (error) {
    error.controllerName = 'orderController';
    error.serviceName = 'updateOrderStatus';
    next(error);
  }
};

// @desc    Update order payment method (Public for customers)
// @route   PATCH /api/orders/:id/payment-method
// @access  Public
const updateOrderPaymentMethod = async (req, res, next) => {
  try {
    const { paymentMethod } = req.body;
    const { id } = req.params;

    const allowedPaymentMethods = ['Online', 'Counter', 'Pending', 'Cash', 'UPI', 'Card'];
    if (!paymentMethod || !allowedPaymentMethods.includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: `Invalid paymentMethod. Must be one of: ${allowedPaymentMethods.join(', ')}` });
    }

    const updatedOrder = await Order.findOneAndUpdate(
      { _id: id },
      { paymentMethod, paymentStatus: 'Paid', paidAt: new Date() },
      { returnDocument: 'after', runValidators: true, bypassBranchFilter: true }
    ).lean();

    if (!updatedOrder) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Deduct inventory (run asynchronously in background to not block response)
    deductInventoryForOrder(updatedOrder._id, updatedOrder.cafeId, updatedOrder.items)
      .catch(err => console.warn('Background inventory deduction warning during payment update:', err.message));

    const formattedOrder = await appendLegacyFallback(updatedOrder);

    // Broadcast socket updates
    await emitOrderUpdated(formattedOrder);

    return res.status(200).json({ success: true, data: formattedOrder });
  } catch (error) {
    error.controllerName = 'orderController';
    error.serviceName = 'updateOrderPaymentMethod';
    next(error);
  }
};


// @desc    Delete an order and restore inventory if deducted
// @route   DELETE /api/orders/:id
// @access  Protected (Owner/Admin/Manager/Staff)
const deleteOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // If inventory was already deducted for this order, restore it!
    if (order.inventoryDeducted || ['Ready', 'Delivered', 'Completed'].includes(order.status) || order.paymentStatus === 'Paid') {
      try {
        await restoreInventoryForOrder(order._id, order.cafeId, order.items, order.branchId);
      } catch (restErr) {
        console.warn('Inventory restore warning during order deletion:', restErr.message);
      }
    }

    // Soft-delete so Owner Dashboard retains complete audit history
    order.isDeleted = true;
    order.status = 'Cancelled';
    order.deletedBy = req.user ? (req.user.name || req.user.username || 'Staff') : 'Staff';
    order.deletedAt = new Date();
    order.deletedReason = req.body?.reason || 'Deleted by staff';
    await order.save();

    // Broadcast update & delete events over sockets to all branches and cafe rooms
    try {
      const { getIO } = require('../config/socket');
      const io = getIO();
      if (io) {
        const branchStr = String(order.branchId || '');
        const cafeId = order.cafeId;
        const deletePayload = { 
          orderId: id, 
          _id: id, 
          tableNumber: order.tableNumber, 
          cafeId, 
          branchId: branchStr,
          isDeleted: true,
          status: 'Cancelled',
          deletedBy: order.deletedBy,
          deletedAt: order.deletedAt,
          order: order.toObject ? order.toObject() : order
        };

        if (branchStr) {
          io.to(`cafe:${cafeId}:branch:${branchStr}`).emit('orderDeleted', deletePayload);
          io.to(`cafe:${cafeId}:branch:${branchStr}`).emit('order_deleted', deletePayload);
          io.to(`branch_${cafeId}_${branchStr}`).emit('orderDeleted', deletePayload);
          io.to(`branch_${cafeId}_${branchStr}`).emit('order_deleted', deletePayload);
        }
        io.to(`cafe:${cafeId}`).emit('orderDeleted', deletePayload);
        io.to(`cafe:${cafeId}`).emit('order_deleted', deletePayload);
        io.to(`cafe_${cafeId}`).emit('orderDeleted', deletePayload);
        io.to(`cafe_${cafeId}`).emit('order_deleted', deletePayload);
        io.to(`cafe:${cafeId}:owner`).emit('orderDeleted', deletePayload);
        io.to(`cafe:${cafeId}:owner`).emit('order_deleted', deletePayload);
        io.to(`cafe_${cafeId}_owner`).emit('orderDeleted', deletePayload);
        io.to(`cafe_${cafeId}_owner`).emit('order_deleted', deletePayload);
        io.to(`order:${id}`).emit('orderDeleted', deletePayload);
        io.to(`order_${id}`).emit('order_deleted', deletePayload);

        // Realtime sync notification
        const syncPayload = { cafeId, branchId: branchStr || 'all', model: 'Order', action: 'delete', orderId: id };
        io.to(`cafe:${cafeId}`).emit('dashboard_realtime_sync', syncPayload);
        io.to(`cafe_${cafeId}`).emit('dashboard_realtime_sync', syncPayload);
        io.to(`cafe:${cafeId}:owner`).emit('dashboard_realtime_sync', syncPayload);
        io.to(`cafe_${cafeId}_owner`).emit('dashboard_realtime_sync', syncPayload);
        // Broadcast order update so owner monitor orders updates in real-time
        await emitOrderUpdated(order);
      }
    } catch (sockErr) {
      console.warn('Socket broadcast error on order deletion:', sockErr.message);
    }

    return res.status(200).json({ success: true, message: 'Order deleted successfully and inventory restored' });
  } catch (error) {
    error.controllerName = 'orderController';
    error.serviceName = 'deleteOrder';
    next(error);
  }
};

// @desc    Update order items, special instructions, or table
// @route   PUT /api/orders/:id
// @access  Protected (Owner/Admin/Manager/Staff)
const updateOrderDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { items, specialInstructions, tableNumber } = req.body;

    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (tableNumber) {
      order.tableNumber = String(tableNumber).trim();
      order.tableId = `T${String(tableNumber).replace(/^(table[- ]?|t)/i, '')}`;
    }

    if (specialInstructions !== undefined) {
      order.specialInstructions = specialInstructions;
    }

    if (items && Array.isArray(items) && items.length > 0) {
      const prevItems = order.items || [];
      const wasDeducted = order.inventoryDeducted;

      // Normalize each item to ensure id is always present
      const normalizedItems = items.map((it) => ({
        id: String(it.id || it._id || it.menuItemId || new mongoose.Types.ObjectId()),
        name: String(it.name || 'Item'),
        price: Number(it.price) || 0,
        quantity: Math.max(1, Number(it.quantity) || 1),
        image: it.image || '/images/default-food.png'
      }));

      // Recalculate totals
      const subtotal = normalizedItems.reduce((sum, it) => sum + (Number(it.price) * Number(it.quantity)), 0);
      
      // Determine tax rate accurately without arbitrary hardcoding
      let taxRate = 0;
      if (order.subtotal && order.subtotal > 0 && order.tax !== undefined && order.tax !== null) {
        taxRate = order.tax / order.subtotal;
      } else {
        const PaymentConfig = require('../models/PaymentConfig');
        const paymentConfig = await PaymentConfig.findOne({ cafeId: order.cafeId, branchId: order.branchId }).lean()
          || await PaymentConfig.findOne({ cafeId: order.cafeId }).lean();
        taxRate = paymentConfig && paymentConfig.taxRate !== undefined ? (Number(paymentConfig.taxRate) / 100) : 0;
      }

      const tax = Number((subtotal * taxRate).toFixed(2));
      const platformCharge = Number(order.platformCharge || 0);
      const grandTotal = Number((subtotal + tax + platformCharge).toFixed(2));

      order.items = normalizedItems;
      order.subtotal = subtotal;
      order.tax = tax;
      order.totalAmount = grandTotal;
      order.grandTotal = grandTotal;

      // If order was already Ready/Deducted, restore previous inventory deduction
      if (wasDeducted) {
        try {
          await restoreInventoryForOrder(order._id, order.cafeId, prevItems, order.branchId);
        } catch (restErr) {
          console.warn('Inventory restore warning during order edit:', restErr.message);
        }
      }

      // Reset status to Placed and inventoryDeducted to false so staff can click Order Ready & Mark Paid again
      order.status = 'Placed';
      order.inventoryDeducted = false;
    }

    const savedOrder = await order.save();

    const branchMap = new Map();
    const formattedOrder = await appendLegacyFallback(savedOrder.toObject(), branchMap);
    await emitOrderUpdated(formattedOrder, branchMap);

    return res.status(200).json({ success: true, data: formattedOrder, message: 'Order updated successfully' });
  } catch (error) {
    error.controllerName = 'orderController';
    error.serviceName = 'updateOrderDetails';
    next(error);
  }
};

// @desc    Cancel order by customer (Allowed strictly when status is 'Placed')
// @route   PATCH /api/orders/:id/cancel
// @access  Public (Customer)
const cancelOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body || {};

    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    if (order.status !== 'Placed') {
      return res.status(400).json({
        success: false,
        message: `Order cannot be cancelled because it is already ${order.status.toLowerCase()}.`
      });
    }

    order.status = 'Cancelled';
    order.cancelledBy = req.user ? (req.user.name || req.user.username || 'Staff') : 'Customer';
    order.cancelledAt = new Date();
    if (reason) {
      order.specialInstructions = order.specialInstructions
        ? `${order.specialInstructions} | Cancelled: ${reason}`
        : `Cancelled: ${reason}`;
    }
    await order.save();

    const branchMap = new Map();
    const formattedOrder = await appendLegacyFallback(order.toObject(), branchMap);

    // Broadcast cancel event across rooms
    try {
      const { getIO } = require('../config/socket');
      const io = getIO();
      if (io) {
        const branchStr = String(order.branchId || '');
        const cafeId = order.cafeId;
        const orderIdStr = String(order._id);

        if (branchStr) {
          io.to(`cafe:${cafeId}:branch:${branchStr}`).emit('orderCancelled', formattedOrder);
          io.to(`branch_${cafeId}_${branchStr}`).emit('order_cancelled', formattedOrder);
        }
        io.to(`cafe:${cafeId}:owner`).emit('orderCancelled', formattedOrder);
        io.to(`cafe_${cafeId}`).emit('order_cancelled', formattedOrder);
        io.to(`cafe_${cafeId}_owner`).emit('order_cancelled', formattedOrder);
        io.to(`order:${orderIdStr}`).emit('orderCancelled', formattedOrder);
        io.to(`order_${orderIdStr}`).emit('order_cancelled', formattedOrder);
      }
    } catch (e) {
      console.warn('Socket broadcast error on order cancel:', e.message);
    }

    await emitOrderUpdated(formattedOrder, branchMap);

    return res.status(200).json({
      success: true,
      message: 'Order cancelled successfully.',
      data: formattedOrder
    });
  } catch (error) {
    error.controllerName = 'orderController';
    error.serviceName = 'cancelOrder';
    next(error);
  }
};

module.exports = {
  createOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  updateOrderPaymentMethod,
  printOrderReceipt,
  deleteOrder,
  updateOrderDetails,
  cancelOrder
};

