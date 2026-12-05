import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/app/actions/auth'
import { canViewSupply } from '@/lib/supplyAuth'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  try {
    // the API is outside the page middleware: check the session here
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!canViewSupply(session.role)) return NextResponse.json({ error: 'Ruxsat etilmagan' }, { status: 403 })
    const { searchParams } = new URL(req.url)
    const period = searchParams.get('period') || 'all'
    const productId = searchParams.get('productId') || ''

    let dateFilter: any = {}
    if (period !== 'all') {
      const now = new Date()
      if (period === '1week') {
        dateFilter = { gte: new Date(now.setDate(now.getDate() - 7)) }
      } else if (period === '1month') {
        dateFilter = { gte: new Date(now.setMonth(now.getMonth() - 1)) }
      } else if (period === '1year') {
        dateFilter = { gte: new Date(now.setFullYear(now.getFullYear() - 1)) }
      }
    }

    const inspectionWhere: any = {}
    if (Object.keys(dateFilter).length > 0) {
      inspectionWhere.inspectionDate = dateFilter
    }
    if (productId) {
      inspectionWhere.productId = parseInt(productId)
    }

    // Fetch all active suppliers with inspections and defect logs
    const [suppliers, rawActs, selectedProduct] = await Promise.all([
      prisma.supplier.findMany({
        where: { isActive: true },
        include: {
          inspections: {
            where: inspectionWhere,
            select: {
              id: true,
              quantity: true,
              acceptedQuantity: true,
              rejectedQuantity: true,
              status: true,
              rating: true,
              conclusion: true,
              inspectionDate: true,
              product: { select: { id: true, name: true } }
            }
          },
          defects: {
            where: {
              ...(Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {}),
              ...(productId ? { productId: parseInt(productId) } : {})
            },
            select: {
              id: true,
              quantity: true,
              defectType: true,
              reason: true,
              createdAt: true
            }
          }
        }
      }),
      prisma.incomingRawMaterialAct.findMany({
        select: {
          supplierName: true,
          productName: true,
          warehouseKg: true,
          rejectionActNumber: true,
          decisionRating: true,
          actDate: true,
          notes: true
        }
      }),
      productId ? prisma.product.findUnique({ where: { id: parseInt(productId) } }) : null
    ])

    // Group raw acts by lowercase supplier name
    const actsBySup = new Map<string, any[]>()
    rawActs.forEach(act => {
      // Filter by product if selected
      if (selectedProduct && act.productName) {
        if (!act.productName.toLowerCase().includes(selectedProduct.name.toLowerCase()) &&
            !selectedProduct.name.toLowerCase().includes(act.productName.toLowerCase())) {
          return
        }
      }
      const sName = (act.supplierName || '').trim().toLowerCase()
      if (!actsBySup.has(sName)) actsBySup.set(sName, [])
      actsBySup.get(sName)!.push(act)
    })

    const scores = suppliers.map((sup: any) => {
      let totalDeliveries = sup.inspections.length
      let totalDeliveredKg = 0
      let totalAcceptedKg = 0
      let totalRejectedKg = 0
      let totalRating = 0
      let ratedDeliveries = 0

      // Map to hold what products they brought
      const productsMap: Record<string, number> = {}

      sup.inspections.forEach((ins: any) => {
        if (ins.status === 'PENDING') return
        const acc = ins.acceptedQuantity ?? (ins.status === 'REJECTED' ? 0 : ins.quantity || 0)
        const rej = ins.rejectedQuantity ?? (ins.status === 'REJECTED' ? ins.quantity || 0 : 0)
        const qty = (ins.acceptedQuantity != null || ins.rejectedQuantity != null) ? (acc + rej) : (ins.quantity || 0)
        totalDeliveredKg += qty
        totalAcceptedKg += acc
        totalRejectedKg += rej

        if (ins.product?.name) {
          productsMap[ins.product.name] = (productsMap[ins.product.name] || 0) + qty
        }
        if (ins.rating) {
          totalRating += ins.rating
          ratedDeliveries++
        }
      })

      const supActs = actsBySup.get(sup.name.trim().toLowerCase()) ||
                      actsBySup.get((sup.shortName || '').trim().toLowerCase()) || []

      if (supActs.length > 0) {
        totalDeliveries += supActs.length
        supActs.forEach((act: any) => {
          const qty = act.warehouseKg || 0
          // Only verified accepted (rating >= 4) or verified rejected (rating === 2); skip conditional/unverified ratings from numerator/denominator guesses
          if (act.decisionRating === 2) {
            totalDeliveredKg += qty
            totalRejectedKg += qty
          } else if (act.decisionRating >= 4) {
            totalDeliveredKg += qty
            totalAcceptedKg += qty
          }
          if (act.productName && qty > 0) {
            productsMap[act.productName] = (productsMap[act.productName] || 0) + qty
          }
          if (act.decisionRating) {
            totalRating += act.decisionRating
            ratedDeliveries++
          }
        })
      }

      const avgRating = ratedDeliveries > 0 ? totalRating / ratedDeliveries : null

      // Compute qualityScore strictly on verifiable inspected incoming denominator (no fake 100% fallback!)
      const comparableDenom = totalAcceptedKg + totalRejectedKg
      const qualityScore = comparableDenom > 0
        ? parseFloat(Math.max(0, Math.min(100, (totalAcceptedKg / comparableDenom) * 100)).toFixed(2))
        : null

      let grade: 'EXCELLENT' | 'GOOD' | 'WARNING' | 'INSUFFICIENT_DATA' = 'INSUFFICIENT_DATA'
      if (qualityScore !== null) {
        if (qualityScore < 85) grade = 'WARNING'
        else if (qualityScore < 95) grade = 'GOOD'
        else grade = 'EXCELLENT'
      }

      return {
        supplierId: sup.id,
        name: sup.name,
        shortName: sup.shortName,
        phone: sup.phone,
        category: sup.category,
        totalDeliveries,
        totalDeliveredKg: Math.round(totalDeliveredKg),
        totalAcceptedKg: Math.round(totalAcceptedKg),
        totalRejectedKg: Math.round(totalRejectedKg),
        defectCount: (sup.defects?.length || 0),
        qualityScore,
        avgRating,
        products: Object.keys(productsMap).join(', '),
        grade
      }
    })

    // Sort by totalDeliveredKg descending
    scores.sort((a, b) => b.totalDeliveredKg - a.totalDeliveredKg)
    const ratedSuppliers = scores.filter((s) => s.qualityScore !== null)

    return NextResponse.json({
      data: scores,
      summary: {
        totalSuppliers: suppliers.length,
        ratedSuppliersCount: ratedSuppliers.length,
        trustedCount: scores.filter(s => s.grade === 'EXCELLENT').length,
        warningCount: scores.filter(s => s.grade === 'WARNING').length,
        unratedCount: scores.filter(s => s.grade === 'INSUFFICIENT_DATA').length,
        avgScore: ratedSuppliers.length > 0
          ? parseFloat((ratedSuppliers.reduce((acc, s) => acc + (s.qualityScore || 0), 0) / ratedSuppliers.length).toFixed(2))
          : null
      }
    })
  } catch (error) {
    console.error('Error computing supplier quality scores:', error)
    return NextResponse.json({ error: 'Yetkazib beruvchilar sifat reytingini hisoblashda xatolik' }, { status: 500 })
  }
}
