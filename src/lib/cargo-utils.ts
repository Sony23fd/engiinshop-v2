export type CargoPricingStatus = "FREE" | "CUSTOM" | "WEIGHT_BASED" | "UNPRICED"

export interface BatchCargoResult {
  status: "FREE" | "WEIGHT_BASED" | "UNPRICED"
  unitFee: number
  weight: number
  ratePerKg: number
  rateSource: "BATCH" | "GLOBAL" | "NONE"
  isFreeCargo: boolean
  needsPricing: boolean
}

export interface OrderCargoResult {
  status: CargoPricingStatus
  unitFee: number
  totalFee: number
  weight: number
  totalWeight: number
  ratePerKg: number
  rateSource: "BATCH" | "GLOBAL" | "NONE"
  isFreeCargo: boolean
  isCustom: boolean
  isTotalOverride: boolean
  needsPricing: boolean
  isPaid: boolean
  paidAmount: number
  remainingFee: number
}

export const CARGO_INCLUDED_KEYWORDS = ["карго орсон", "cargo orson", "үндсэн үнэд карго багтсан", "үнэгүй карго"]

export function hasCargoIncludedInName(name?: string | null): boolean {
  if (!name) return false
  const lower = name.toLowerCase()
  return CARGO_INCLUDED_KEYWORDS.some((kw) => lower.includes(kw))
}

export function hasPlusCargoInName(name?: string | null): boolean {
  if (!name) return false
  const lower = name.toLowerCase()
  return lower.includes("+карго") || lower.includes("+ карго") || lower.includes("+cargo")
}

export function calculateBatchUnitCargo(
  batch: any,
  defaultRatePerKg?: number | string | null
): BatchCargoResult {
  const isFreeCargo = Boolean(batch?.isFreeCargo || batch?.product?.isFreeCargo)
  const weight = Math.max(0, Number(batch?.product?.weight || 0))
  const batchRate = Math.max(0, Number(batch?.cargoFeeStatus || 0))
  const fallbackRate = Math.max(0, Number(defaultRatePerKg || 0))
  const ratePerKg = batchRate > 0 ? batchRate : fallbackRate
  const rateSource: "BATCH" | "GLOBAL" | "NONE" =
    batchRate > 0 ? "BATCH" : fallbackRate > 0 ? "GLOBAL" : "NONE"

  if (isFreeCargo) {
    return {
      status: "FREE",
      unitFee: 0,
      weight,
      ratePerKg: 0,
      rateSource: "NONE",
      isFreeCargo: true,
      needsPricing: false,
    }
  }

  if (weight > 0 && ratePerKg > 0) {
    return {
      status: "WEIGHT_BASED",
      unitFee: Math.round(weight * ratePerKg),
      weight,
      ratePerKg,
      rateSource,
      isFreeCargo: false,
      needsPricing: false,
    }
  }

  return {
    status: "UNPRICED",
    unitFee: 0,
    weight,
    ratePerKg,
    rateSource,
    isFreeCargo: false,
    needsPricing: true,
  }
}

export function calculateOrderCargo(
  order: any,
  defaultRatePerKg?: number | string | null
): OrderCargoResult {
  const batchInfo = calculateBatchUnitCargo(order?.batch, defaultRatePerKg)
  const qty = Math.max(1, Number(order?.quantity || 1))
  const totalWeight = Number((batchInfo.weight * qty).toFixed(3))
  const customFee = Math.max(0, Number(order?.cargoFee || 0))
  const isTotalOverride = Boolean(order?.cargoFeeIsTotal)
  const isPaid = Boolean(order?.cargoFeePaid)

  let status: CargoPricingStatus = batchInfo.status
  let unitFee = 0
  let totalFee = 0
  let needsPricing = batchInfo.needsPricing
  let isCustom = false

  if (batchInfo.isFreeCargo) {
    status = "FREE"
    unitFee = 0
    totalFee = 0
    needsPricing = false
  } else if (customFee > 0) {
    status = "CUSTOM"
    isCustom = true
    needsPricing = false
    if (isTotalOverride) {
      totalFee = Math.round(customFee)
      unitFee = Math.round(totalFee / qty)
    } else {
      unitFee = Math.round(customFee)
      totalFee = unitFee * qty
    }
  } else if (batchInfo.status === "WEIGHT_BASED") {
    status = "WEIGHT_BASED"
    unitFee = batchInfo.unitFee
    totalFee = unitFee * qty
    needsPricing = false
  } else {
    status = "UNPRICED"
    unitFee = 0
    totalFee = 0
    needsPricing = true
  }

  let paidAmount = 0
  let remainingFee = 0

  if (status === "FREE") {
    paidAmount = 0
    remainingFee = 0
  } else if (isPaid) {
    const rawPaid = order?.cargoPaidAmount != null ? Number(order.cargoPaidAmount) : NaN
    paidAmount = Number.isFinite(rawPaid) && rawPaid >= 0 ? Math.round(rawPaid) : totalFee
    if (status === "UNPRICED" && paidAmount > 0) {
      totalFee = paidAmount
      unitFee = Math.round(paidAmount / qty)
      needsPricing = false
    }
    remainingFee = 0
  } else {
    paidAmount = 0
    remainingFee = totalFee
  }

  return {
    status,
    unitFee,
    totalFee,
    weight: batchInfo.weight,
    totalWeight,
    ratePerKg: batchInfo.ratePerKg,
    rateSource: batchInfo.rateSource,
    isFreeCargo: batchInfo.isFreeCargo,
    isCustom,
    isTotalOverride,
    needsPricing,
    isPaid,
    paidAmount,
    remainingFee,
  }
}

export function normalizeCargoCustomerKey(order: any): string {
  const rawPhone = String(order?.customerPhone || "")
    .replace(/\+976/g, "")
    .replace(/[\s\-()]/g, "")
    .trim()

  if (rawPhone && rawPhone.length >= 6 && !/^0+$/.test(rawPhone)) {
    return `phone:${rawPhone}`
  }

  if (order?.transactionRef) {
    return `ref:${String(order.transactionRef).trim()}`
  }

  if (order?.customerName) {
    return `name:${String(order.customerName).trim().toLowerCase()}`
  }

  return `order:${order?.id || Math.random().toString(36).slice(2)}`
}
