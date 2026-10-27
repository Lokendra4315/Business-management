require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const authRoutes = require('./routes/auth');
const businessRoutes = require('./routes/businesses');
const transactionRoutes = require('./routes/transactions');
const { findAccessibleBusiness } = require('./middleware/businessAccess');
const app = express();
const prisma = new PrismaClient();

app.use(cors());
app.use(express.json());
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, database: 'connected' });
  } catch (error) {
    console.error('Database health check failed:', error.message);
    res.status(503).json({ ok: false, database: 'unavailable' });
  }
});
app.use('/api/auth', authRoutes);
app.use('/api/businesses', businessRoutes);
app.use('/api/transactions', transactionRoutes);

app.get('/api/dashboard/:businessId', require('./middleware/auth').auth, async (req, res) => {
  try {
    const business = await findAccessibleBusiness(req.params.businessId, req.user.id);
    if (!business) return res.status(404).json({ message: 'Business not found' });
    const rows = await prisma.transaction.findMany({ where: { businessId: business.id } });
    const income = rows.filter(x => x.type === 'INCOME').reduce((s, x) => s + Number(x.amount), 0);
    const expenses = rows.filter(x => x.type === 'EXPENSE').reduce((s, x) => s + Number(x.amount), 0);
    res.json({ business, income, expenses, balance: income - expenses, transactionCount: rows.length });
  } catch (error) {
    console.error('Dashboard load failed:', error.message);
    res.status(500).json({ message: 'Could not load dashboard' });
  }
});

const port = process.env.PORT || 4000;


async function startServer() {
  await prisma.$connect();
  const server = app.listen(port, () => console.log(`API running on http://localhost:${port}`));

  const shutdown = signal => {
    console.log(`${signal} received. Closing API server.`);
    server.close(async error => {
      if (error) {
        console.error('Failed to close API server:', error);
        process.exitCode = 1;
      }
      try {
        await prisma.$disconnect();
      } catch (disconnectError) {
        console.error('Failed to disconnect Prisma:', disconnectError);
        process.exitCode = 1;
      }
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch(async error => {
  console.error('Backend startup failed:', error.message);
  try {
    await prisma.$disconnect();
  } catch (disconnectError) {
    console.error('Failed to disconnect Prisma after startup error:', disconnectError.message);
  }
  process.exitCode = 1;
});

app.listen(port, '0.0.0.0', () => console.log(`API listening on port ${port} on all network interfaces`));

