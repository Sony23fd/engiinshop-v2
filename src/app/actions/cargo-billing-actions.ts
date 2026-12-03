"use server"

import { db } from "@/lib/db"
import { revalidatePath } from "next/cache"
import { getCurrentAdmin, logActivity } from "@/lib/auth"
import { logAdminActivity } from "@/lib/activity-logger"
import { getShopSettings } from "@/app/actions/settings-actions"
import {
  calculateBatchUnitCargo,
  calculateOrderCargo,
  hasCargoIncludedInName,
  hasPlusCargoInName,
  normalizeCargoCustomerKey,
} from "@/lib/cargo-utils"

const CARGO_ALLOWED_ROLES = new Set(["ADMIN", "CARGO_ADMIN"])

async function requireCargoAdmin() {
  const admin = await getCurrentAdmin()
  if (!admin || !CARGO_ALLOWED_ROLES.has(admin.role)) {
    return null
  }
  return admin
}

function toMongoliaDateStr(date: Date): string {
  const utc8 = new Date(date.getTime() + 8 * 60 * 60 * 1000)
  return utc8.toISOString().slice(0, 10)
}

function getDateBounds(period: string, dateFrom?: string, dateTo?: string) {
  const now = new Date()
  const todayStr = toMongoliaDateStr(now)

  if (period === "today") {
    return {
      gte: new Date(`${todayStr}T00:00:00.000+08:00`),
      lte: new Date(`${todayStr}T23:59:59.999+08:00`),
    }
  }
  if (period === "7d") {
    const startDate = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000)
    const startStr = toMongoliaDateStr(startDate)
    return { gte: new Date(`${startStr}T00:00:00.000+08:00`) }
  }
  if (period === "30d") {
    const startDate = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000)
    const startStr = toMongoliaDateStr(startDate)
    return { gte: new Date(`${startStr}T00:00:00.000+08:00`) }
  }
  if (period === "90d") {
    const startDate = new Date(now.getTime() - 89 * 24 * 60 * 60 * 1000)
    const startStr = toMongoliaDateStr(startDate)
    return { gte: new Date(`${startStr}T00:00:00.000+08:00`) }
  }
  if (period === "month") {
    const monthPrefix = todayStr.slice(0, 7)
    return { gte: new Date(`${monthPrefix}-01T00:00:00.000+08:00`) }
  }
  if (period === "custom" && (dateFrom || dateTo)) {
    return {
      ...(dateFrom ? { gte: new Date(`${dateFrom}T00:00:00.000+08:00`) } : {}),
      ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999+08:00`) } : {}),
    }
  }
  return null
}

function isReadyInUbStatus(status: { name?: string | null; isFinal?: boolean; isDeliverable?: boolean } | null | undefined) {
  if (!status || status.isFinal) return false
  if (status.isDeliverable) return true
  const name = (status.name || "").toLowerCase()
  return (
    name.includes("улаанбаатарт ирсэн") ||
    name.includes("монголд ирсэн") ||
    name.includes("ажилтанд өгсөн") ||
    name.includes("хүргэлтэд гарсан")
  )
}

export interface CargoBillingQueryParams {
  period?: string
  dateFrom?: string
  dateTo?: string
  statusBucket?: string
  paymentFilter?: string
  batchId?: string
  q?: string
}

export async function getCargoBillingData(params: CargoBillingQueryParams = {}) {
  try {
    const admin = await requireCargoAdmin()
    if (!admin) {
      return { success: false as const, error: "Хандах эрхгүй" }
    }

    const period = params.period || "active_and_30d"
    const settings = await getShopSettings()
    const defaultRatePerKg = Number(settings.cargo_rate_per_kg || 0)
    const defaultDeliveryFee = Number(settings.delivery_fee || 0)

    const validOrderWhere: any = {
      isRefunded: false,
      paymentStatus: { not: "REJECTED" },
      AND: [
        {
          OR: [{ paymentStatus: "CONFIRMED" }, { cargoFeePaid: true }],
        },
        {
          OR: [
            { statusId: null },
            {
              status: {
                name: { notIn: ["Цуцлагдсан", "Буцаагдсан", "Төлбөр хүлээгдэж байна."] },
              },
            },
          ],
        },
      ],
    }

    if (params.batchId && params.batchId !== "all") {
      validOrderWhere.batchId = params.batchId
    }

    const bounds = getDateBounds(period, params.dateFrom, params.dateTo)
    if (period === "active_and_30d") {
      const thirtyAgo = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000)
      const thirtyAgoDate = new Date(`${toMongoliaDateStr(thirtyAgo)}T00:00:00.000+08:00`)
      validOrderWhere.AND.push({
        OR: [
          { status: { isFinal: false } },
          { statusId: null },
          { createdAt: { gte: thirtyAgoDate } },
          { cargoPaidAt: { gte: thirtyAgoDate } },
        ],
      })
    } else if (bounds) {
      validOrderWhere.createdAt = bounds
    }

    const orderSelect = {
      id: true,
      orderNumber: true,
      customerName: true,
      customerPhone: true,
      accountNumber: true,
      quantity: true,
      cargoFee: true,
      cargoFeeIsTotal: true,
      cargoFeePaid: true,
      cargoPaidAt: true,
      cargoPaidAmount: true,
      cargoPaymentMethod: true,
      cargoCollectedBy: true,
      wantsDelivery: true,
      deliveryFeePaid: true,
      deliveryAddress: true,
      deliveryRequestedAt: true,
      transactionRef: true,
      selectedOptions: true,
      createdAt: true,
      updatedAt: true,
      statusId: true,
      batchId: true,
      shipmentId: true,
      status: {
        select: { id: true, name: true, color: true, isFinal: true, isDeliverable: true },
      },
      shipment: {
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          shippingCost: true,
          costCurrency: true,
          totalWeight: true,
        },
      },
      batch: {
        select: {
          id: true,
          batchNumber: true,
          cargoFeeStatus: true,
          deliveryFee: true,
          isFreeCargo: true,
          categoryId: true,
          productId: true,
          category: { select: { id: true, name: true } },
          product: {
            select: {
              id: true,
              name: true,
              weight: true,
              isFreeCargo: true,
              price: true,
              imageUrl: true,
            },
          },
        },
      },
    }

    const [ordersRaw, paidOrdersRaw, batchesRaw, statusesRaw] = await Promise.all([
      (db.order as any).findMany({
        where: validOrderWhere,
        select: orderSelect,
        orderBy: { createdAt: "desc" },
      }),
      // Also gather paid orders in the selected paid period for Tab 3 daily cashflow report
      (db.order as any).findMany({
        where: {
          cargoFeePaid: true,
          cargoPaidAt: bounds
            ? bounds
            : { gte: new Date(`${toMongoliaDateStr(new Date(Date.now() - 89 * 24 * 60 * 60 * 1000))}T00:00:00.000+08:00`) },
          isRefunded: false,
          paymentStatus: { not: "REJECTED" },
        },
        select: orderSelect,
        orderBy: { cargoPaidAt: "desc" },
      }),
      (db.batch as any).findMany({
        where: {
          OR: [
            { isArchived: false },
            { orders: { some: { isRefunded: false, paymentStatus: "CONFIRMED" } } },
          ],
        },
        select: {
          id: true,
          batchNumber: true,
          cargoFeeStatus: true,
          isFreeCargo: true,
          status: true,
          createdAt: true,
          category: { select: { id: true, name: true } },
          product: {
            select: {
              id: true,
              name: true,
              weight: true,
              isFreeCargo: true,
              price: true,
            },
          },
          _count: {
            select: {
              orders: {
                where: {
                  isRefunded: false,
                  paymentStatus: "CONFIRMED",
                  OR: [
                    { statusId: null },
                    { status: { name: { notIn: ["Цуцлагдсан", "Буцаагдсан"] } } },
                  ],
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 400,
      }),
      db.orderStatusType.findMany({ orderBy: { createdAt: "asc" } }),
    ])

    // Compute normalized orders + KPI totals (over all valid orders in the selected time range)
    const searchQ = (params.q || "").trim().toLowerCase()
    const statusBucket = params.statusBucket || "all"
    const paymentFilter = params.paymentFilter || "all"

    let totalWeightKg = 0
    let totalExpectedCargo = 0
    let totalCollectedCargo = 0
    let collectedBankCargo = 0
    let collectedCashCargo = 0
    let collectedQpayCargo = 0
    let collectedOtherCargo = 0
    let readyReceivableCargo = 0
    let inTransitExpectedCargo = 0
    let completedUnpaidCargo = 0
    let freeCargoOrderCount = 0
    let unpricedOrderCount = 0
    let validChargeableOrderCount = 0

    const readyCustomerKeys = new Set<string>()
    const statusAggMap = new Map<string, any>()
    const categoryAggMap = new Map<string, any>()
    const shipmentAggMap = new Map<string, any>()

    const deliveryFeeSeenGroups = new Set<string>()
    const deliveryFeePaidSeenGroups = new Set<string>()
    let deliveryFeeExpected = 0
    let deliveryFeePaidTotal = 0

    const serializedOrders: any[] = []

    for (const o of ordersRaw) {
      const calc = calculateOrderCargo(o, defaultRatePerKg)
      const customerKey = normalizeCargoCustomerKey(o)
      const readyInUb = isReadyInUbStatus(o.status)
      const isFinal = Boolean(o.status?.isFinal)
      const statusName = o.status?.name || "Тодорхойгүй"
      const categoryName = o.batch?.category?.name || "Ангилалгүй"

      totalWeightKg += calc.totalWeight
      totalExpectedCargo += calc.totalFee

      if (calc.isFreeCargo) {
        freeCargoOrderCount++
      } else {
        validChargeableOrderCount++
      }

      if (calc.needsPricing) {
        unpricedOrderCount++
      }

      if (calc.isPaid && !calc.isFreeCargo) {
        totalCollectedCargo += calc.paidAmount
        if (o.cargoPaymentMethod === "BANK_TRANSFER") collectedBankCargo += calc.paidAmount
        else if (o.cargoPaymentMethod === "CASH") collectedCashCargo += calc.paidAmount
        else if (o.cargoPaymentMethod === "QPAY") collectedQpayCargo += calc.paidAmount
        else collectedOtherCargo += calc.paidAmount
      } else if (!calc.isFreeCargo && calc.remainingFee > 0) {
        if (readyInUb) {
          readyReceivableCargo += calc.remainingFee
          readyCustomerKeys.add(customerKey)
        } else if (isFinal) {
          completedUnpaidCargo += calc.remainingFee
        } else {
          inTransitExpectedCargo += calc.remainingFee
        }
      }

      // Account 2 delivery fee tracking (separate from cargo fee!)
      if (o.wantsDelivery && !isFinal) {
        if (!deliveryFeeSeenGroups.has(customerKey)) {
          deliveryFeeSeenGroups.add(customerKey)
          deliveryFeeExpected += defaultDeliveryFee
          if (o.deliveryFeePaid && !deliveryFeePaidSeenGroups.has(customerKey)) {
            deliveryFeePaidSeenGroups.add(customerKey)
            deliveryFeePaidTotal += defaultDeliveryFee
          }
        }
      }

      // Status aggregate
      const sEntry = statusAggMap.get(statusName) || {
        statusName,
        orderCount: 0,
        totalQuantity: 0,
        weightKg: 0,
        expectedCargo: 0,
        collectedCargo: 0,
        remainingCargo: 0,
        freeCount: 0,
        unpricedCount: 0,
      }
      sEntry.orderCount += 1
      sEntry.totalQuantity += Number(o.quantity || 1)
      sEntry.weightKg += calc.totalWeight
      sEntry.expectedCargo += calc.totalFee
      sEntry.collectedCargo += calc.paidAmount
      sEntry.remainingCargo += calc.remainingFee
      if (calc.isFreeCargo) sEntry.freeCount += 1
      if (calc.needsPricing) sEntry.unpricedCount += 1
      statusAggMap.set(statusName, sEntry)

      // Category aggregate
      const cEntry = categoryAggMap.get(categoryName) || {
        categoryName,
        orderCount: 0,
        weightKg: 0,
        expectedCargo: 0,
        collectedCargo: 0,
        remainingCargo: 0,
        freeCount: 0,
        unpricedCount: 0,
      }
      cEntry.orderCount += 1
      cEntry.weightKg += calc.totalWeight
      cEntry.expectedCargo += calc.totalFee
      cEntry.collectedCargo += calc.paidAmount
      cEntry.remainingCargo += calc.remainingFee
      if (calc.isFreeCargo) cEntry.freeCount += 1
      if (calc.needsPricing) cEntry.unpricedCount += 1
      categoryAggMap.set(categoryName, cEntry)

      // Shipment aggregate
      const shpId = o.shipment?.id || "unassigned"
      const shpEntry = shipmentAggMap.get(shpId) || {
        shipmentId: shpId,
        code: o.shipment?.code || "—",
        name: o.shipment?.name || "Илгээмжид хуваарилаагүй",
        status: o.shipment?.status || "NONE",
        shippingCost: Number(o.shipment?.shippingCost || 0),
        costCurrency: o.shipment?.costCurrency || "KRW",
        totalWeight: Number(o.shipment?.totalWeight || 0),
        orderCount: 0,
        expectedCargo: 0,
        collectedCargo: 0,
        remainingCargo: 0,
      }
      shpEntry.orderCount += 1
      shpEntry.expectedCargo += calc.totalFee
      shpEntry.collectedCargo += calc.paidAmount
      shpEntry.remainingCargo += calc.remainingFee
      shipmentAggMap.set(shpId, shpEntry)

      serializedOrders.push({
        id: o.id,
        orderNumber: o.orderNumber,
        customerKey,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        accountNumber: o.accountNumber,
        quantity: Number(o.quantity || 1),
        cargoFee: Number(o.cargoFee || 0),
        cargoFeeIsTotal: Boolean(o.cargoFeeIsTotal),
        cargoFeePaid: Boolean(o.cargoFeePaid),
        cargoPaidAt: o.cargoPaidAt ? o.cargoPaidAt.toISOString() : null,
        cargoPaidAmount: o.cargoPaidAmount != null ? Number(o.cargoPaidAmount) : null,
        cargoPaymentMethod: o.cargoPaymentMethod || null,
        cargoCollectedBy: o.cargoCollectedBy || null,
        wantsDelivery: Boolean(o.wantsDelivery),
        deliveryFeePaid: Boolean(o.deliveryFeePaid),
        deliveryAddress: o.deliveryAddress || null,
        deliveryRequestedAt: o.deliveryRequestedAt ? o.deliveryRequestedAt.toISOString() : null,
        transactionRef: o.transactionRef || null,
        selectedOptions: o.selectedOptions || null,
        createdAt: o.createdAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
        statusId: o.statusId || null,
        statusName,
        statusColor: o.status?.color || "slate",
        isFinal,
        isDeliverable: Boolean(o.status?.isDeliverable),
        readyInUb,
        batchId: o.batchId,
        batchNumber: o.batch?.batchNumber || "—",
        categoryName,
        productId: o.batch?.product?.id || "",
        productName: o.batch?.product?.name || "Бараа",
        productImageUrl: o.batch?.product?.imageUrl || null,
        batchRatePerKg: Number(o.batch?.cargoFeeStatus || 0),
        cargoCalc: calc,
      })
    }

    // Apply search, statusBucket & paymentFilter for Tab 1 customer groups
    const filteredOrders = serializedOrders.filter((o) => {
      if (statusBucket === "ub_ready" && !o.readyInUb) return false
      if (statusBucket === "in_transit" && (o.readyInUb || o.isFinal)) return false
      if (statusBucket === "active_only" && o.isFinal) return false
      if (statusBucket === "picked_up" && o.statusName !== "Өөрөө ирж авсан") return false
      if (statusBucket === "delivered" && !o.statusName.toLowerCase().includes("хүргэгдсэн")) return false

      if (paymentFilter === "unpaid" && (o.cargoCalc.isPaid || o.cargoCalc.isFreeCargo || o.cargoCalc.needsPricing)) return false
      if (paymentFilter === "paid" && (!o.cargoCalc.isPaid || o.cargoCalc.isFreeCargo)) return false
      if (paymentFilter === "unpriced" && !o.cargoCalc.needsPricing) return false
      if (paymentFilter === "free" && !o.cargoCalc.isFreeCargo) return false

      if (searchQ) {
        const hay = [
          o.customerName,
          o.customerPhone,
          o.accountNumber,
          o.transactionRef,
          o.productName,
          o.batchNumber,
          String(o.orderNumber),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
        if (!hay.includes(searchQ)) return false
      }
      return true
    })

    // Group filtered orders by customerKey
    const groupMap = new Map<string, any>()
    for (const o of filteredOrders) {
      let g = groupMap.get(o.customerKey)
      if (!g) {
        g = {
          customerKey: o.customerKey,
          customerName: o.customerName,
          customerPhone: o.customerPhone,
          transactionRefs: new Set<string>(),
          accountNumbers: new Set<string>(),
          totalOrders: 0,
          totalQuantity: 0,
          totalWeightKg: 0,
          totalCargoFee: 0,
          paidCargoFee: 0,
          remainingCargoFee: 0,
          hasUnpriced: false,
          freeCount: 0,
          paidCount: 0,
          hasArrivedInUb: false,
          hasInTransit: false,
          wantsDelivery: false,
          deliveryFeePaid: true,
          deliveryAddress: null as string | null,
          latestOrderAt: o.createdAt,
          orders: [] as any[],
        }
        groupMap.set(o.customerKey, g)
      }
      if (o.customerName && (!g.customerName || g.customerName === "Харилцагч")) {
        g.customerName = o.customerName
      }
      if (o.transactionRef) g.transactionRefs.add(o.transactionRef)
      if (o.accountNumber) g.accountNumbers.add(o.accountNumber)
      g.totalOrders += 1
      g.totalQuantity += o.quantity
      g.totalWeightKg = Number((g.totalWeightKg + o.cargoCalc.totalWeight).toFixed(3))
      g.totalCargoFee += o.cargoCalc.totalFee
      g.paidCargoFee += o.cargoCalc.paidAmount
      g.remainingCargoFee += o.cargoCalc.remainingFee
      if (o.cargoCalc.needsPricing) g.hasUnpriced = true
      if (o.cargoCalc.isFreeCargo) g.freeCount += 1
      if (o.cargoCalc.isPaid) g.paidCount += 1
      if (o.readyInUb) g.hasArrivedInUb = true
      else if (!o.isFinal) g.hasInTransit = true
      if (o.wantsDelivery) {
        g.wantsDelivery = true
        if (!o.deliveryFeePaid) g.deliveryFeePaid = false
        if (o.deliveryAddress && !g.deliveryAddress) g.deliveryAddress = o.deliveryAddress
      }
      if (o.createdAt > g.latestOrderAt) g.latestOrderAt = o.createdAt
      g.orders.push(o)
    }

    const customerGroups = Array.from(groupMap.values())
      .map((g) => ({
        ...g,
        transactionRefs: Array.from(g.transactionRefs),
        accountNumbers: Array.from(g.accountNumbers),
        allFreeCargo: g.freeCount === g.totalOrders,
        allPaid: g.remainingCargoFee === 0 && !g.hasUnpriced && (g.paidCount > 0 || g.freeCount === g.totalOrders),
        deliveryFee: g.wantsDelivery ? defaultDeliveryFee : 0,
      }))
      .sort((a, b) => {
        // Prioritize customers in UB with unpaid cargo first, then by remaining amount desc, then latest date
        const aScore = (a.hasArrivedInUb && a.remainingCargoFee > 0 ? 4 : 0) + (a.remainingCargoFee > 0 ? 2 : 0) + (a.hasUnpriced ? 1 : 0)
        const bScore = (b.hasArrivedInUb && b.remainingCargoFee > 0 ? 4 : 0) + (b.remainingCargoFee > 0 ? 2 : 0) + (b.hasUnpriced ? 1 : 0)
        if (aScore !== bScore) return bScore - aScore
        if (b.remainingCargoFee !== a.remainingCargoFee) return b.remainingCargoFee - a.remainingCargoFee
        return b.latestOrderAt.localeCompare(a.latestOrderAt)
      })

    // Daily collection report grouped by cargoPaidAt (Mongolia UTC+8)
    const dailyMap = new Map<string, any>()
    for (const o of paidOrdersRaw) {
      if (!o.cargoPaidAt) continue
      const calc = calculateOrderCargo(o, defaultRatePerKg)
      if (calc.isFreeCargo || calc.paidAmount <= 0) continue

      const day = toMongoliaDateStr(o.cargoPaidAt)
      let row = dailyMap.get(day)
      if (!row) {
        row = {
          date: day,
          totalCollected: 0,
          bankAmount: 0,
          cashAmount: 0,
          qpayAmount: 0,
          otherAmount: 0,
          orderCount: 0,
          customerKeys: new Set<string>(),
          weightKg: 0,
        }
        dailyMap.set(day, row)
      }
      row.totalCollected += calc.paidAmount
      if (o.cargoPaymentMethod === "BANK_TRANSFER") row.bankAmount += calc.paidAmount
      else if (o.cargoPaymentMethod === "CASH") row.cashAmount += calc.paidAmount
      else if (o.cargoPaymentMethod === "QPAY") row.qpayAmount += calc.paidAmount
      else row.otherAmount += calc.paidAmount
      row.orderCount += 1
      row.customerKeys.add(normalizeCargoCustomerKey(o))
      row.weightKg = Number((row.weightKg + calc.totalWeight).toFixed(3))
    }

    const dailyCollections = Array.from(dailyMap.values())
      .map((d) => ({
        date: d.date,
        totalCollected: d.totalCollected,
        bankAmount: d.bankAmount,
        cashAmount: d.cashAmount,
        qpayAmount: d.qpayAmount,
        otherAmount: d.otherAmount,
        orderCount: d.orderCount,
        customerCount: d.customerKeys.size,
        weightKg: d.weightKg,
      }))
      .sort((a, b) => b.date.localeCompare(a.date))

    // Batches for Tab 2 editor (highlight unpriced & "карго орсон" suspects)
    const batchesForEditor = batchesRaw
      .map((b: any) => {
        const unitCalc = calculateBatchUnitCargo(b, defaultRatePerKg)
        const name = b.product?.name || ""
        return {
          id: b.id,
          batchNumber: b.batchNumber,
          productId: b.product?.id || "",
          productName: name,
          categoryName: b.category?.name || "Ангилалгүй",
          status: b.status,
          weight: Number(b.product?.weight || 0),
          cargoFeeStatus: b.cargoFeeStatus || "",
          batchIsFreeCargo: Boolean(b.isFreeCargo),
          productIsFreeCargo: Boolean(b.product?.isFreeCargo),
          isFreeCargo: unitCalc.isFreeCargo,
          effectiveUnitCargo: unitCalc.unitFee,
          rateSource: unitCalc.rateSource,
          needsPricing: unitCalc.needsPricing,
          hasCargoIncludedKeyword: hasCargoIncludedInName(name),
          hasPlusCargoKeyword: hasPlusCargoInName(name),
          orderCount: Number(b._count?.orders || 0),
          createdAt: b.createdAt.toISOString(),
        }
      })
      .sort((a: any, b: any) => {
        // Prioritize batches with active orders needing pricing
        const aUnpricedWithOrders = a.needsPricing && a.orderCount > 0 ? 1 : 0
        const bUnpricedWithOrders = b.needsPricing && b.orderCount > 0 ? 1 : 0
        if (aUnpricedWithOrders !== bUnpricedWithOrders) return bUnpricedWithOrders - aUnpricedWithOrders
        return b.orderCount - a.orderCount
      })

    return {
      success: true as const,
      settings: {
        defaultRatePerKg,
        deliveryFee: defaultDeliveryFee,
        cargoBankName: settings.cargo_bank_name || "",
        cargoBankAccount: settings.cargo_bank_account || "",
        cargoBankHolder: settings.cargo_bank_holder || "",
      },
      summary: {
        totalOrderCount: serializedOrders.length,
        validChargeableOrderCount,
        freeCargoOrderCount,
        unpricedOrderCount,
        totalWeightKg: Number(totalWeightKg.toFixed(2)),
        totalExpectedCargo,
        totalCollectedCargo,
        collectedBankCargo,
        collectedCashCargo,
        collectedQpayCargo,
        collectedOtherCargo,
        readyReceivableCargo,
        readyReceivableCustomerCount: readyCustomerKeys.size,
        inTransitExpectedCargo,
        completedUnpaidCargo,
        deliveryFeeExpected,
        deliveryFeePaidTotal,
      },
      customerGroups,
      batchesForEditor,
      reports: {
        dailyCollections,
        byStatus: Array.from(statusAggMap.values()).map((s) => ({
          ...s,
          weightKg: Number(s.weightKg.toFixed(2)),
        })),
        byCategory: Array.from(categoryAggMap.values())
          .map((c) => ({
            ...c,
            weightKg: Number(c.weightKg.toFixed(2)),
          }))
          .sort((a, b) => b.expectedCargo - a.expectedCargo),
        byShipment: Array.from(shipmentAggMap.values()),
      },
      statuses: statusesRaw.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color || "slate",
        isFinal: s.isFinal,
        isDeliverable: s.isDeliverable,
      })),
    }
  } catch (error: any) {
    console.error("getCargoBillingData error:", error)
    return { success: false as const, error: error.message || "Карго мэдээлэл ачаалахад алдаа гарлаа" }
  }
}

export async function markOrdersCargoPaid(input: {
  orderIds: string[]
  isPaid: boolean
  paymentMethod?: "BANK_TRANSFER" | "CASH" | "QPAY"
  paidAmountOverride?: number | null
  alsoMarkPickedUp?: boolean
  note?: string
}) {
  try {
    const admin = await requireCargoAdmin()
    if (!admin) return { success: false, error: "Хандах эрхгүй" }
    if (!input.orderIds || input.orderIds.length === 0) {
      return { success: false, error: "Захиалга сонгоно уу" }
    }

    const settings = await getShopSettings()
    const defaultRatePerKg = Number(settings.cargo_rate_per_kg || 0)

    const orders = await (db.order as any).findMany({
      where: { id: { in: input.orderIds } },
      include: {
        status: true,
        batch: { include: { product: true } },
      },
    })

    if (orders.length === 0) {
      return { success: false, error: "Захиалга олдсонгүй" }
    }

    let pickedUpStatusId: string | null = null
    if (input.isPaid && input.alsoMarkPickedUp) {
      const pickedUpStatus = await db.orderStatusType.findFirst({
        where: { name: "Өөрөө ирж авсан", isFinal: true },
      })
      if (!pickedUpStatus) {
        return { success: false, error: "\"Өөрөө ирж авсан\" төлөв олдсонгүй" }
      }
      pickedUpStatusId = pickedUpStatus.id
    }

    const now = new Date()
    const collectorLabel = admin.name || admin.email || "Админ"
    const method = input.paymentMethod || "BANK_TRANSFER"

    // Precompute per-order fees so optional group paidAmountOverride is distributed proportionally without rounding drift
    const orderCalcs = orders.map((o: any) => ({
      order: o,
      calc: calculateOrderCargo(o, defaultRatePerKg),
    }))
    const chargeableEntries = orderCalcs.filter((e: any) => !e.calc.isFreeCargo)
    const sumCalculated = chargeableEntries.reduce((acc: number, e: any) => acc + e.calc.totalFee, 0)

    const hasOverride =
      input.isPaid &&
      input.paidAmountOverride != null &&
      Number.isFinite(Number(input.paidAmountOverride)) &&
      Number(input.paidAmountOverride) >= 0

    let allocatedSum = 0

    await db.$transaction(async (tx) => {
      for (let i = 0; i < orderCalcs.length; i++) {
        const { order, calc } = orderCalcs[i]
        const updateData: any = {}

        if (input.isPaid) {
          if (calc.isFreeCargo) {
            updateData.cargoFeePaid = true
            updateData.cargoPaidAt = now
            updateData.cargoPaidAmount = 0
            updateData.cargoPaymentMethod = "FREE"
            updateData.cargoCollectedBy = collectorLabel
          } else {
            let finalPaidAmount = calc.totalFee
            if (hasOverride) {
              const targetTotal = Math.round(Number(input.paidAmountOverride))
              const idxInChargeable = chargeableEntries.indexOf(orderCalcs[i])
              const isLastChargeable = idxInChargeable === chargeableEntries.length - 1

              if (isLastChargeable) {
                finalPaidAmount = Math.max(0, targetTotal - allocatedSum)
              } else if (sumCalculated > 0) {
                finalPaidAmount = Math.round((calc.totalFee / sumCalculated) * targetTotal)
              } else {
                finalPaidAmount = Math.round(targetTotal / chargeableEntries.length)
              }
              allocatedSum += finalPaidAmount
            }

            updateData.cargoFeePaid = true
            updateData.cargoPaidAt = now
            updateData.cargoPaidAmount = finalPaidAmount
            updateData.cargoPaymentMethod = method
            updateData.cargoCollectedBy = collectorLabel

            // Keep order.cargoFee populated if it had no rate/weight so expected matches collected
            if (calc.status === "UNPRICED" && finalPaidAmount > 0) {
              updateData.cargoFee = finalPaidAmount
              updateData.cargoFeeIsTotal = true
            }
          }

          if (pickedUpStatusId && !order.status?.isFinal) {
            updateData.statusId = pickedUpStatusId
            updateData.wantsDelivery = false
          }
        } else {
          updateData.cargoFeePaid = false
          updateData.cargoPaidAt = null
          updateData.cargoPaidAmount = null
          updateData.cargoPaymentMethod = null
          updateData.cargoCollectedBy = null
        }

        await (tx.order as any).update({
          where: { id: order.id },
          data: updateData,
        })
      }
    })

    const totalLogged = hasOverride
      ? Math.round(Number(input.paidAmountOverride))
      : sumCalculated

    const methodLabel =
      method === "CASH" ? "Бэлнээр" : method === "QPAY" ? "QPay" : "Карго данс (Данс 2)"

    await logActivity({
      userId: admin.id,
      userName: collectorLabel,
      userRole: admin.role,
      type: "PAYMENT",
      action: input.isPaid ? "Карго төлбөр баталгаажуулав" : "Карго төлбөр буцаав",
      target: `${orders.length} захиалга`,
      targetUrl: "/admin/orders/cargo",
      detail: input.isPaid
        ? `${orders.length} захиалгын карго (${totalLogged.toLocaleString()}₮, ${methodLabel}) төлөгдсөн болгов.${input.alsoMarkPickedUp ? " + Өөрөө авсан болгов." : ""}${input.note ? ` Тэмдэглэл: ${input.note}` : ""}`
        : `${orders.length} захиалгын карго төлөлтийг төлөгдөөгүй төлөвт буцаав.`,
    })

    revalidatePath("/admin/orders/cargo")
    revalidatePath("/admin/orders/delivery")
    revalidatePath("/admin/orders/picked-up")
    revalidatePath("/admin/orders/search")
    revalidatePath("/admin/orders")
    revalidatePath("/track")

    return { success: true, count: orders.length }
  } catch (error: any) {
    console.error("markOrdersCargoPaid error:", error)
    return { success: false, error: error.message }
  }
}

export async function updateOrderCargoFee(input: {
  orderId: string
  cargoFee: number
  cargoFeeIsTotal: boolean
}) {
  try {
    const admin = await requireCargoAdmin()
    if (!admin) return { success: false, error: "Хандах эрхгүй" }

    const fee = Math.max(0, Math.round(Number(input.cargoFee || 0)))
    const order = await (db.order as any).findUnique({
      where: { id: input.orderId },
      select: { id: true, orderNumber: true, cargoFeePaid: true },
    })
    if (!order) return { success: false, error: "Захиалга олдсонгүй" }

    await (db.order as any).update({
      where: { id: input.orderId },
      data: {
        cargoFee: fee,
        cargoFeeIsTotal: Boolean(input.cargoFeeIsTotal),
      },
    })

    await logAdminActivity({
      userId: admin.id,
      userName: admin.name || "Админ",
      userRole: admin.role,
      type: "PAYMENT",
      action: "Захиалгын карго үнэ зассан",
      target: `#${order.orderNumber}`,
      targetUrl: "/admin/orders/cargo",
      detail: `Захиалга #${order.orderNumber} карго үнэ: ${fee.toLocaleString()}₮ (${input.cargoFeeIsTotal ? "Нийт дүн" : "1 ш үнэ"})`,
    })

    revalidatePath("/admin/orders/cargo")
    revalidatePath("/admin/orders/delivery")
    revalidatePath("/admin/orders/search")
    revalidatePath("/track")

    return { success: true }
  } catch (error: any) {
    console.error("updateOrderCargoFee error:", error)
    return { success: false, error: error.message }
  }
}

export async function bulkUpdateBatchCargoPricing(
  updates: Array<{
    batchId: string
    weight?: number
    cargoFeeStatus?: string
    isFreeCargo?: boolean
  }>
) {
  try {
    const admin = await requireCargoAdmin()
    if (!admin) return { success: false, error: "Хандах эрхгүй" }
    if (!updates || updates.length === 0) {
      return { success: false, error: "Шинэчлэх багц алга" }
    }

    const batchIds = updates.map((u) => u.batchId)
    const existingBatches = await (db.batch as any).findMany({
      where: { id: { in: batchIds } },
      select: {
        id: true,
        productId: true,
        product: { select: { id: true, isFreeCargo: true } },
      },
    })
    const batchMap = new Map<string, any>(existingBatches.map((b: any) => [b.id, b]))

    await db.$transaction(async (tx) => {
      const updatedProductWeights = new Map<string, number>()

      for (const u of updates) {
        const existing = batchMap.get(u.batchId)
        if (!existing) continue

        const batchData: any = {}
        if (u.cargoFeeStatus !== undefined) {
          batchData.cargoFeeStatus = String(u.cargoFeeStatus).trim()
        }
        if (u.isFreeCargo !== undefined) {
          batchData.isFreeCargo = Boolean(u.isFreeCargo)
        }

        if (Object.keys(batchData).length > 0) {
          await (tx.batch as any).update({
            where: { id: u.batchId },
            data: batchData,
          })
        }

        if (u.weight !== undefined && existing.productId) {
          const cleanWeight = Math.max(0, Number(u.weight || 0))
          updatedProductWeights.set(existing.productId, cleanWeight)
        }

        // Only clear Product.isFreeCargo if the admin explicitly turned free cargo OFF on a batch whose product had it true
        if (u.isFreeCargo === false && existing.product?.isFreeCargo && existing.productId) {
          await (tx.product as any).update({
            where: { id: existing.productId },
            data: { isFreeCargo: false },
          })
        }
      }

      for (const [productId, cleanWeight] of updatedProductWeights.entries()) {
        await (tx.product as any).update({
          where: { id: productId },
          data: { weight: cleanWeight },
        })
      }
    })

    await logAdminActivity({
      userId: admin.id,
      userName: admin.name || "Админ",
      userRole: admin.role,
      type: "PRODUCT",
      action: "Багцын карго жин/тариф шинэчлэв",
      target: `${updates.length} багц`,
      targetUrl: "/admin/orders/cargo",
      detail: `${updates.length} багцын карго жин, тариф болон үнэгүй карго төлөвийг шинэчиллээ.`,
    })

    revalidatePath("/admin/orders/cargo")
    revalidatePath("/admin/orders/delivery")
    revalidatePath("/admin/orders/search")
    revalidatePath("/admin/orders")
    revalidatePath("/admin/products")
    revalidatePath("/track")

    return { success: true, count: updates.length }
  } catch (error: any) {
    console.error("bulkUpdateBatchCargoPricing error:", error)
    return { success: false, error: error.message }
  }
}
