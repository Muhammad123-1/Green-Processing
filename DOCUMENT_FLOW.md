# DOCUMENT_FLOW.md — Green Processing ERP

## 1. Yagona Elektron Zanjir (Qayta Kiritmasdan)

`Production Plan` → `Material Demand` → `Purchase Request (PR)` → `Purchase Order (PO)` → `Elektron Nakladnoy (INCOMING_WAYBILL)` → `QC Tasdig‘i` → `ShopArrival (Accepted Only)` → `Ombor (FIFO)` → `Ishlab Chiqarish` → `Direktor Drill-Down`.

## 2. Hujjat Lifecycle Statuslari

```text
DRAFT → SUBMITTED → APPROVED → POSTED
  │         │          │          │
  ▼         ▼          ▼          ▼
CANCELLED REJECTED  CANCELLED  REVERSED (faqat sabab va audit bilan)
```

- `DRAFT / SUBMITTED / APPROVED`: Haqiqiy ombor qoldig‘iga ta’sir qilmaydi.
- `POSTED`: Omborga/PO qabuliga ta’sir qiladi (idempotent `DOCPOST:<docId>:L<lineNo>`); bevosita `UPDATE` va `DELETE` bloklanadi (`409` / `405`).
- `REVERSED`: Ikkinchi marta bajarish bloklanadi (`ALREADY_REVERSED`), asl yozuv o‘chirilmasdan audit izi qoldiriladi.

## 3. Elektron Nakladnoy (`INCOMING_WAYBILL`) va QR Kod
- `POST /api/documents` (`fromPoId` bilan) tanlangan PO dan ta’minotchi, ombor, mahsulot IDlari, reja miqdori va kelishilgan narxni avtomatik ko‘chiradi.
- `/documents/[id]` (HTML Print) va `/api/documents/[id]/pdf` (`pdf-lib` PDF + `qrcode`) auth sessiyasi (`getSession()`) talab qiladi.
- QR kod skaneri hujjat tasdiqlanganini anglatmaydi; status va tasdiqlovchi (`approvedByName`) serverdan ko‘rsatiladi.
