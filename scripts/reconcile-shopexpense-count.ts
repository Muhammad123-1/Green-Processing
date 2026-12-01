import { prisma } from '../src/lib/prisma';

async function main() {
  const count = await prisma.shopExpense.count();
  console.log('Total ShopExpense count:', count);

  // Highest IDs
  const highest = await prisma.shopExpense.findMany({
    orderBy: { id: 'desc' },
    take: 5,
    select: { id: true, date: true, createdAt: true, updatedAt: true, isEdited: true, editReason: true, editedBy: true }
  });
  console.log('Highest ShopExpense by ID:', JSON.stringify(highest, null, 2));

  // Latest by date
  const latestByDate = await prisma.shopExpense.findMany({
    orderBy: { date: 'desc' },
    take: 5,
    select: { id: true, date: true, createdAt: true, updatedAt: true, isEdited: true }
  });
  console.log('Latest ShopExpense by date:', JSON.stringify(latestByDate, null, 2));

  // Earliest by date
  const earliestByDate = await prisma.shopExpense.findMany({
    orderBy: { date: 'asc' },
    take: 5,
    select: { id: true, date: true, createdAt: true }
  });
  console.log('Earliest ShopExpense by date:', JSON.stringify(earliestByDate, null, 2));

  // Find all records sorted by createdAt desc to see what was added recently
  const latestByCreated = await prisma.shopExpense.findMany({
    orderBy: { createdAt: 'desc' },
    take: 5,
    select: { id: true, date: true, createdAt: true, updatedAt: true }
  });
  console.log('Latest ShopExpense by createdAt:', JSON.stringify(latestByCreated, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
