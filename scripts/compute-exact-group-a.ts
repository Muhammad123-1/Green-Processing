import { prisma } from '../src/lib/prisma'

async function computeExactGroupA() {
  const groupA_IDs = [2637, 2638, 2643, 2650, 2657, 2664, 2671, 2678, 2686, 2701, 2707, 3238]

  const expenses = await prisma.shopExpense.findMany({
    where: { id: { in: groupA_IDs } },
    orderBy: { date: 'asc' }
  })

  console.log('| ShopExpense ID | Sana | Boshlang\'ich | Kirim | Chiqim | Hisoblangan Qoldiq | Yozilgan Qoldiq | Tafovut (kg) |')
  console.log('|---|---|---:|---:|---:|---:|---:|---:|')

  let sumDiff = 0
  for (const exp of expenses) {
    const balances = exp.balances as any
    const start = Number(balances?.start?.cabbage ?? 0)
    const income = Number(balances?.income?.cabbage ?? 0)
    const expense = Number(balances?.expense?.cabbage ?? 0)
    const writtenEnd = Number(balances?.end?.cabbage ?? 0)
    const calculatedEnd = Math.round((start + income - expense) * 100) / 100
    const diff = Math.round((calculatedEnd - writtenEnd) * 100) / 100
    sumDiff = Math.round((sumDiff + diff) * 100) / 100

    console.log(`| ${exp.id} | ${exp.date} | ${start} | ${income} | ${expense} | ${calculatedEnd} | ${writtenEnd} | ${diff} |`)
  }
  console.log(`| JAMI | | | | | | | **${sumDiff}** |`)

  await prisma.$disconnect()
}

computeExactGroupA().catch(console.error)
