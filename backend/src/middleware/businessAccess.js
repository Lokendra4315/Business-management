const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function findAccessibleBusiness(businessId, userId) {
  return prisma.business.findFirst({
    where: {
      id: businessId,
      OR: [{ ownerId: userId }, { members: { some: { userId } } }]
    }
  });
}

module.exports = { findAccessibleBusiness };
