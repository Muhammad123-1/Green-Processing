import { redirect } from 'next/navigation'

// «Umumiy ma'lumotlar» is gone: a product's receipts, issues, production and brak are in its window on the
// director panel (owner's request 2026-12-10). Old links land there.
export default function DirectorOverviewPage() {
  redirect('/director')
}
