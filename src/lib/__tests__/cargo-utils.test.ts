import assert from "node:assert/strict"
import {
  calculateBatchUnitCargo,
  calculateOrderCargo,
  hasCargoIncludedInName,
  hasPlusCargoInName,
  normalizeCargoCustomerKey,
} from "../cargo-utils"

// 1. Free cargo takes top priority
{
  const res = calculateOrderCargo(
    {
      quantity: 3,
      cargoFee: 5000,
      batch: {
        isFreeCargo: true,
        cargoFeeStatus: "5000",
        product: { weight: 1.5, isFreeCargo: false },
      },
    },
    6000
  )
  assert.equal(res.status, "FREE")
  assert.equal(res.totalFee, 0)
  assert.equal(res.unitFee, 0)
  assert.equal(res.needsPricing, false)
  assert.equal(res.remainingFee, 0)
}

// 2. Weight * batch rate * quantity
{
  const res = calculateOrderCargo(
    {
      quantity: 2,
      cargoFee: 0,
      cargoFeePaid: false,
      batch: {
        isFreeCargo: false,
        cargoFeeStatus: "5000",
        product: { weight: 0.4, isFreeCargo: false },
      },
    },
    7000
  )
  assert.equal(res.status, "WEIGHT_BASED")
  assert.equal(res.rateSource, "BATCH")
  assert.equal(res.unitFee, 2000)
  assert.equal(res.totalFee, 4000)
  assert.equal(res.remainingFee, 4000)
  assert.equal(res.paidAmount, 0)
}

// 3. Fallback to global default rate when batch tariff missing
{
  const res = calculateBatchUnitCargo(
    {
      isFreeCargo: false,
      cargoFeeStatus: "",
      product: { weight: 1.2, isFreeCargo: false },
    },
    "5500"
  )
  assert.equal(res.status, "WEIGHT_BASED")
  assert.equal(res.rateSource, "GLOBAL")
  assert.equal(res.unitFee, 6600)
}

// 4. Custom per-unit vs total override
{
  const perUnit = calculateOrderCargo({
    quantity: 3,
    cargoFee: 2500,
    cargoFeeIsTotal: false,
    cargoFeePaid: false,
    batch: { isFreeCargo: false, product: { weight: 0, isFreeCargo: false } },
  })
  assert.equal(perUnit.status, "CUSTOM")
  assert.equal(perUnit.unitFee, 2500)
  assert.equal(perUnit.totalFee, 7500)

  const totalOverride = calculateOrderCargo({
    quantity: 3,
    cargoFee: 10000,
    cargoFeeIsTotal: true,
    cargoFeePaid: true,
    cargoPaidAmount: 9500,
    batch: { isFreeCargo: false, product: { weight: 0, isFreeCargo: false } },
  })
  assert.equal(totalOverride.status, "CUSTOM")
  assert.equal(totalOverride.totalFee, 10000)
  assert.equal(totalOverride.paidAmount, 9500)
  assert.equal(totalOverride.remainingFee, 0)
}

// 5. Unpriced alert detection
{
  const unpriced = calculateOrderCargo(
    {
      quantity: 2,
      cargoFee: 0,
      batch: { isFreeCargo: false, cargoFeeStatus: "", product: { weight: 0, isFreeCargo: false } },
    },
    ""
  )
  assert.equal(unpriced.status, "UNPRICED")
  assert.equal(unpriced.needsPricing, true)
  assert.equal(unpriced.totalFee, 0)
}

// 6. Paid on formerly unpriced fallback
{
  const paidManual = calculateOrderCargo({
    id: "ord_1",
    quantity: 2,
    cargoFee: 0,
    cargoFeePaid: true,
    cargoPaidAmount: 8000,
    batch: { isFreeCargo: false, product: { weight: 0, isFreeCargo: false } },
  })
  assert.equal(paidManual.totalFee, 8000)
  assert.equal(paidManual.paidAmount, 8000)
  assert.equal(paidManual.needsPricing, false)
  assert.equal(paidManual.remainingFee, 0)
}

// 7. Keyword and customer key helpers
{
  assert.equal(hasCargoIncludedInName("Olive lemon шот 30ш (карго орсон)"), true)
  assert.equal(hasPlusCargoInName("Damoda shampoo +КАРГО"), true)
  assert.equal(normalizeCargoCustomerKey({ customerPhone: "+976 8800-1697" }), "phone:88001697")
  assert.equal(
    normalizeCargoCustomerKey({ id: "1", customerPhone: "00000000", transactionRef: "ANR123" }),
    "ref:ANR123"
  )
}

console.log("ALL_CARGO_UTILS_TESTS_PASSED")
