/**
 * Server-side RBAC policy helpers for Supply / Procurement workflows.
 * Uses existing ERP roles without granting new arbitrary production privileges.
 */

const normalizeRole = (role?: string | null) => String(role || '').trim().toUpperCase()

export function canViewSupply(role?: string | null): boolean {
  const r = normalizeRole(role)
  return [
    'ADMIN',
    'DIRECTOR',
    'SUPPLY',
    'WAREHOUSE',
    'QUALITY_CONTROL',
    'INSPECTOR',
    'ACCOUNTING',
    'ACCOUNTANT',
    'PRODUCTION',
    'TECHNOLOGY',
  ].includes(r)
}

export function canCreatePurchaseRequest(role?: string | null): boolean {
  const r = normalizeRole(role)
  return ['ADMIN', 'DIRECTOR', 'SUPPLY', 'WAREHOUSE', 'PRODUCTION', 'TECHNOLOGY'].includes(r)
}

export function canManagePurchaseOrders(role?: string | null): boolean {
  const r = normalizeRole(role)
  return ['ADMIN', 'DIRECTOR', 'SUPPLY'].includes(r)
}

export function canApproveSupplyDocuments(role?: string | null): boolean {
  const r = normalizeRole(role)
  return ['ADMIN', 'DIRECTOR'].includes(r)
}

export function canManagePlanningNorms(role?: string | null): boolean {
  const r = normalizeRole(role)
  return ['ADMIN', 'DIRECTOR', 'TECHNOLOGY', 'SUPPLY'].includes(r)
}

export function canManageSupplierCatalog(role?: string | null): boolean {
  const r = normalizeRole(role)
  return ['ADMIN', 'DIRECTOR', 'SUPPLY'].includes(r)
}

export function canManageSupplyBudget(role?: string | null): boolean {
  const r = normalizeRole(role)
  return ['ADMIN', 'DIRECTOR', 'ACCOUNTING', 'ACCOUNTANT'].includes(r)
}

export function canLinkSupplyReceipts(role?: string | null): boolean {
  const r = normalizeRole(role)
  return ['ADMIN', 'DIRECTOR', 'SUPPLY', 'WAREHOUSE', 'QUALITY_CONTROL', 'INSPECTOR'].includes(r)
}
