const router = require('express').Router();
const { PrismaClient } = require('@prisma/client');
const { auth } = require('../middleware/auth');
const { findAccessibleBusiness } = require('../middleware/businessAccess');
const prisma = new PrismaClient();
router.use(auth);

router.get('/', async (req, res) => {
  const { businessId } = req.query;
  if (!businessId) return res.status(400).json({ message: 'businessId is required' });

  const dateFilter = {};
  if (from) {
    const startDate = new Date(from);
    if (Number.isNaN(startDate.getTime())) return res.status(400).json({ message: 'from must be a valid date' });
    dateFilter.gte = startDate;
  }
  if (to) {
    const endDate = new Date(to);
    if (Number.isNaN(endDate.getTime())) return res.status(400).json({ message: 'to must be a valid date' });
    endDate.setHours(23, 59, 59, 999);
    dateFilter.lte = endDate;
  }
  if (dateFilter.gte && dateFilter.lte && dateFilter.gte > dateFilter.lte) {
    return res.status(400).json({ message: 'from must be on or before to' });
  }
  let take;
  if (limitParam !== undefined) {
    take = Number(limitParam);
    if (!Number.isInteger(take) || take < 1 || take > 100) {
      return res.status(400).json({ message: 'limit must be an integer between 1 and 100' });
    }
  }
  const owned = await prisma.business.findFirst({ where: { id: businessId, ownerId: req.user.id } });
  if (!owned) return res.status(404).json({ message: 'Business not found' });
  const rows = await prisma.transaction.findMany({
    where: { businessId, ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}) },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    ...(take ? { take } : {})
  });
  res.json(rows.map(({ amountInPaise, ...row }) => ({ ...row, amount: amountInPaise / 100 })));

  try {
    const business = await findAccessibleBusiness(businessId, req.user.id);
    if (!business) return res.status(404).json({ message: 'Business not found' });
    const rows = await prisma.transaction.findMany({ where: { businessId }, orderBy: { date: 'desc' } });
    res.json(rows);
  } catch {
    res.status(500).json({ message: 'Could not load transactions' });
  }

});

router.post('/', async (req, res) => {
  try {
    const { businessId, type, category, amount, description, date } = req.body;
    if (!businessId || !['INCOME', 'EXPENSE'].includes(type) || !category?.trim() ||
        !Number.isFinite(Number(amount)) || Number(amount) <= 0)
      return res.status(400).json({ message: 'Business, type, category and positive amount are required' });
    const business = await findAccessibleBusiness(businessId, req.user.id);
    if (!business) return res.status(404).json({ message: 'Business not found' });
    const row = await prisma.transaction.create({ data: {
      businessId, type, category: category.trim(), amount: Number(amount),
      description: description?.trim() || null, ...(date ? { date: new Date(date) } : {})
    }});
    res.status(201).json(row);
  } catch { res.status(500).json({ message: 'Could not save transaction' }); }
});
module.exports = router;
