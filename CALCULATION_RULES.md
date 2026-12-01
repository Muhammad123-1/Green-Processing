# CALCULATION_RULES.md — Green Processing ERP

Barcha moliyaviy va miqdoriy hisob-kitoblar backendda `Prisma.Decimal` bilan bajariladi:

1. **Vaznli o‘rtacha xarid narxi**:
   $$\text{WeightedAvgPrice} = \frac{\sum (\text{VerifiedPricedQty} \times \text{ActualUnitPrice})}{\sum \text{VerifiedPricedQty}}$$
   Narxsiz hujjatlar suratga ham, maxrajga ham kirmaydi (`priceCoveragePercent` alohida beriladi).
2. **Xomashyo ehtiyoji va Sof xarid**:
   $$\text{RequiredRawMaterial} = \frac{\text{PlannedFinishedQty}}{\text{ApprovedYieldFraction}} \quad (\text{tasdiqlanmagan bo‘lsa } \text{null})$$
   $$\text{NetPurchaseNeed} = \max(0,\ \text{GrossReq} + \text{SafetyStock} - \text{UsableStock} - \text{ConfirmedInboundDue})$$
3. **Safety Stock va Reorder Point (ROP)**:
   $$\text{DailyConsumption} = \frac{\text{VerifiedWeeklyConsumption}}{7}, \quad \text{ROP} = \text{DailyConsumption} \times \text{ApprovedLeadTimeDays} + \text{SafetyStock}$$
   Musbat qoldiq hech qachon `OUT_OF_STOCK` deb belgilanmaydi.
4. **Ochiq buyurtma qoldig‘i (PO)**:
   $$\text{OpenQty} = \max(0,\ \text{OrderedQty} - \text{AcceptedQty} - \text{CancelledQty})$$
   Rad etilgan miqdor (`RejectedQty`) buyurtmani yopilgan deb hisoblamaydi. Ortiqcha qabul kesilmaydi (`OVER_DELIVERED`).
5. **Brak, texnologik chiqindi va OTD/OTIF foizlari**:
   - Kiruvchi brak %: $\text{Rejected} / (\text{Accepted} + \text{Rejected}) \times 100$
   - Partiyalar o‘rtachasi (ratio-of-sums): $\sum \text{Defect} / \sum \text{Base} \times 100$
   - Nol maxrajda natija har doim `null` (`—`).
6. **Plan vs Actual**:
   `100%` dan yuqori bajarilish kesilmaydi (`110%` saqlanadi). Reja mavjud bo‘lmasa holat `NO_PLAN`, `achievementPercent = null`.
