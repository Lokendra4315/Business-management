const router = require('express').Router();
const { PrismaClient } = require('@prisma/client');
const { auth } = require('../middleware/auth');
const { findAccessibleBusiness } = require('../middleware/businessAccess');
const prisma = new PrismaClient();
const MAX_CO_OWNERS = 2;

router.use(auth);
router.get('/', async (req, res) => {
  try {
    const items = await prisma.business.findMany({
      where: { OR: [{ ownerId: req.user.id }, { members: { some: { userId: req.user.id } } }] },
      orderBy: { createdAt: 'desc' }
    });
    res.json(items.map(item => ({ ...item, isOwner: item.ownerId === req.user.id })));
  } catch {
    res.status(500).json({ message: 'Could not load businesses' });
  }
});
router.post('/', async (req, res) => {
  try {

    const { name, address } = req.body;
    const type = typeof req.body.type === 'string' ? req.body.type.trim() : '';
    if (!name?.trim() || !type) return res.status(400).json({ message: 'Business name and type are required' });
    if (!TYPES.includes(type.toUpperCase())) {
      const customType = await prisma.businessTypeOption.findFirst({
        where: { userId: req.user.id, name: { equals: type } }
      });
      if (!customType) return res.status(400).json({ message: 'Choose one of your business types' });
    }
    const normalizedType = TYPES.includes(type.toUpperCase()) ? type.toUpperCase() : type;
    const item = await prisma.business.create({ data: { name: name.trim(), type: normalizedType, address: address?.trim() || null, ownerId: req.user.id } });

    const { name, type, address } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || typeof type !== 'string' || !type.trim() || type.trim().length > 50)
      return res.status(400).json({ message: 'Business name and a type of up to 50 characters are required' });
    const item = await prisma.business.create({ data: { name: name.trim(), type: type.trim(), address: typeof address === 'string' ? address.trim() || null : null, ownerId: req.user.id } });

    
    res.status(201).json(item);
  } catch { res.status(500).json({ message: 'Could not create business' }); }
});

router.get('/:businessId/members', async (req, res) => {
  try {
    const business = await findAccessibleBusiness(req.params.businessId, req.user.id);
    if (!business) return res.status(404).json({ message: 'Business not found' });
    const [owner, members] = await Promise.all([
      prisma.user.findUnique({ where: { id: business.ownerId }, select: { id: true, name: true, email: true } }),
      prisma.businessMember.findMany({
        where: { businessId: business.id },
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: 'asc' }
      })
    ]);
    res.json({ owner, members: members.map(({ id, user, createdAt }) => ({ id, ...user, createdAt })) });
  } catch {
    res.status(500).json({ message: 'Could not load business owners' });
  }
});

router.post('/:businessId/members', async (req, res) => {
  try {
    const business = await prisma.business.findFirst({ where: { id: req.params.businessId, ownerId: req.user.id } });
    if (!business) return res.status(404).json({ message: 'Business not found' });
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) return res.status(400).json({ message: 'A registered account email is required' });
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } });
    if (!user) return res.status(404).json({ message: 'No registered account found for this email' });
    if (user.id === business.ownerId) return res.status(400).json({ message: 'The business owner already has access' });
    const existing = await prisma.businessMember.findUnique({
      where: { businessId_userId: { businessId: business.id, userId: user.id } }
    });
    if (existing) return res.status(409).json({ message: 'This account already has access' });
    const count = await prisma.businessMember.count({ where: { businessId: business.id } });
    if (count >= MAX_CO_OWNERS) return res.status(409).json({ message: 'A business can have at most 2 additional co-owners' });
    const member = await prisma.businessMember.create({ data: { businessId: business.id, userId: user.id } });
    res.status(201).json({ id: member.id, ...user, createdAt: member.createdAt });
  } catch {
    res.status(500).json({ message: 'Could not add co-owner' });
  }
});

router.delete('/:businessId/members/:memberId', async (req, res) => {
  try {
    const business = await prisma.business.findFirst({ where: { id: req.params.businessId, ownerId: req.user.id } });
    if (!business) return res.status(404).json({ message: 'Business not found' });
    const deleted = await prisma.businessMember.deleteMany({
      where: { id: req.params.memberId, businessId: business.id }
    });
    if (!deleted.count) return res.status(404).json({ message: 'Co-owner not found' });
    res.status(204).end();
  } catch {
    res.status(500).json({ message: 'Could not remove co-owner' });
  }
});

router.get('/:businessId/messages', async (req, res) => {
  try {
    const business = await findAccessibleBusiness(req.params.businessId, req.user.id);
    if (!business) return res.status(404).json({ message: 'Business not found' });
    const messages = await prisma.chatMessage.findMany({
      where: { businessId: business.id },
      include: { sender: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    res.json(messages.reverse());
  } catch {
    res.status(500).json({ message: 'Could not load business chat' });
  }
});

router.post('/:businessId/messages', async (req, res) => {
  try {
    const business = await findAccessibleBusiness(req.params.businessId, req.user.id);
    if (!business) return res.status(404).json({ message: 'Business not found' });
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 2000) return res.status(400).json({ message: 'Message must be between 1 and 2000 characters' });
    const message = await prisma.chatMessage.create({
      data: { businessId: business.id, senderId: req.user.id, text },
      include: { sender: { select: { id: true, name: true } } }
    });
    res.status(201).json(message);
  } catch {
    res.status(500).json({ message: 'Could not send business chat message' });
  }
});

module.exports = router;
