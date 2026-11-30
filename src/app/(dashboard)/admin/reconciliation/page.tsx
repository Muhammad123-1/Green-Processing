import { Metadata } from 'next'
import ReconciliationCenter from '@/components/admin/ReconciliationCenter'

export const metadata: Metadata = {
  title: 'Reconciliation Markazi | Green Processing ERP',
  description: 'Ombor ma\'lumotlari tafovutlari va hisobotlar auditi'
}

export default function ReconciliationPage() {
  return <ReconciliationCenter />
}
