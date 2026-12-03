"use server"

import { db } from "@/lib/db"
import { revalidatePath } from "next/cache"
import { BatchStatus } from "@prisma/client"
import { logAdminActivity } from "@/lib/activity-logger"

export async function getBatches() {
  try {
    const batches = await db.batch.findMany({
      include: {
        product: true,
        category: true
      },
      orderBy: { createdAt: "desc" },
    })
    return { success: true, batches: JSON.parse(JSON.stringify(batches)) }
  } catch (error) {
    console.error("Failed to fetch batches:", error)
    return { success: false, error: "Failed to fetch batches" }
  }
}

export async function getBatchesByCategory(categoryId: string) {
  try {
    if (!categoryId) return { success: false, error: "Category ID is required" }

    const batches = await db.batch.findMany({
      where: { categoryId },
      include: {
        product: true,
        category: true,
        orders: true
      },
      orderBy: { createdAt: "desc" },
    })
    return { success: true, batches: JSON.parse(JSON.stringify(batches)) }
  } catch (error) {
    console.error("Failed to fetch batches by category:", error)
    return { success: false, error: "Failed to fetch batches by category" }
  }
}

export async function getBatchById(id: string) {
  try {
    if (!id) return { success: false, error: "Batch ID is required" }
    
    const batch = await db.batch.findUnique({
      where: { id: String(id) },
      include: {
        product: true,
        category: true,
        orders: {
          include: { status: true }
        }
      }
    })
    return { success: true, batch: JSON.parse(JSON.stringify(batch)) }
  } catch (error) {
    console.error("Failed to fetch batch:", error)
    return { success: false, error: "Failed to fetch batch" }
  }
}

export async function createBatch(data: {
  categoryId: string
  name: string
  description?: string
  targetQuantity: number
  remainingQuantity: number
  price: number
  weight?: number
  cargoFeeStatus?: string
}) {
  try {
    const finalRemaining = (data.remainingQuantity <= 0 && data.targetQuantity > 0)
      ? data.targetQuantity
      : data.remainingQuantity

    let status: BatchStatus = BatchStatus.OPEN
    if (finalRemaining <= 0) {
      status = BatchStatus.CLOSED
    }

    const batch = await db.batch.create({
      data: {
        targetQuantity: data.targetQuantity,
        remainingQuantity: finalRemaining,
        status: status,
        price: data.price,
        description: data.description,
        cargoFeeStatus: data.cargoFeeStatus,
        category: {
          connect: { id: data.categoryId }
        },
        product: {
          create: {
            name: data.name,
            price: data.price,
            weight: data.weight,
          }
        }
      },
      include: { product: true }
    })
    
    revalidatePath("/admin/orders")
    revalidatePath("/")
    return { success: true, batch: JSON.parse(JSON.stringify(batch)) }
  } catch (error) {
    console.error("Failed to create batch:", error)
    return { success: false, error: "Failed to create batch" }
  }
}

export async function updateBatch(id: string, data: {
  categoryId?: string
  name?: string
  description?: string
  targetQuantity?: number
  remainingQuantity?: number
  price?: number
  weight?: number
  cargoFeeStatus?: string
}) {
  try {
    const batch = await db.batch.findUnique({ where: { id }, include: { product: true } })
    if (!batch) throw new Error("Batch not found")

    let status: BatchStatus = batch.status;
    if (data.remainingQuantity !== undefined) {
       status = data.remainingQuantity <= 0 ? BatchStatus.CLOSED : BatchStatus.OPEN
    }

    const updateData: any = {
      ...(data.targetQuantity !== undefined && { targetQuantity: data.targetQuantity }),
      ...(data.remainingQuantity !== undefined && { remainingQuantity: data.remainingQuantity, status }),
      ...(data.price !== undefined && { price: data.price }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.cargoFeeStatus !== undefined && { cargoFeeStatus: data.cargoFeeStatus }),
      product: {
        update: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.price !== undefined && { price: data.price }),
          ...(data.weight !== undefined && { weight: data.weight }),
        }
      }
    };

    if (data.categoryId) {
      updateData.category = { connect: { id: data.categoryId } };
    }

    const updatedBatch = await db.batch.update({
      where: { id },
      data: updateData
    })

    const bp = Number(batch.price ?? 0)
    const pp = Number(batch.product?.price ?? 0)
    const oldPrice = bp > 0 ? bp : pp
    const newPrice = data.price !== undefined ? Number(data.price) : oldPrice
    const changes: string[] = []
    if (data.price !== undefined && oldPrice !== newPrice) {
      changes.push(`Үнэ: ₮${oldPrice.toLocaleString()} → ₮${newPrice.toLocaleString()}`)
    }
    if (data.name !== undefined && batch.product?.name !== data.name) {
      changes.push(`Нэр: '${batch.product?.name}' → '${data.name}'`)
    }
    if (data.remainingQuantity !== undefined && batch.remainingQuantity !== data.remainingQuantity) {
      changes.push(`Үлдэгдэл: ${batch.remainingQuantity} → ${data.remainingQuantity}`)
    }

    await logAdminActivity({
      action: oldPrice !== newPrice ? "БАРААНЫ_ҮНЭ_ШИНЭЧИЛСЭН" : "БАГЦ_ШИНЭЧИЛСЭН",
      type: "PRODUCT",
      target: data.name || batch.product?.name || `Багц #${batch.batchNumber}`,
      detail: changes.length > 0 ? changes.join(" | ") : `Багц #${batch.batchNumber} шинэчлэгдлээ`,
      targetUrl: `/admin/orders/category/${data.categoryId || batch.categoryId}`,
    })

    revalidatePath("/admin/products")
    revalidatePath("/admin/orders")
    revalidatePath("/shop")
    revalidatePath(`/product/${id}`)
    revalidatePath("/cart")
    revalidatePath("/", "layout")
    return { success: true, batch: JSON.parse(JSON.stringify(updatedBatch)) }
  } catch (error) {
    console.error("Failed to update batch:", error)
    return { success: false, error: "Failed to update batch" }
  }
}

export async function deleteBatch(id: string) {
  try {
    // Prevent deletion if there are orders
    const batch = await db.batch.findUnique({
      where: { id },
      include: { orders: true }
    })

    if (!batch) return { success: false, error: "Batch not found" }
    
    if (batch.orders.length > 0) {
      return { success: false, error: "Cannot delete batch with existing orders" }
    }

    // Since product is functionally a 1:1 tied object in this case, we also delete the product
    await db.batch.delete({ where: { id } })
    await db.product.delete({ where: { id: batch.productId } })
    
    revalidatePath("/admin/orders")
    return { success: true }
  } catch (error) {
    console.error("Failed to delete batch:", error)
    return { success: false, error: "Failed to delete batch" }
  }
}
export async function bulkUpdateBatchStatus(ids: string[], data: { 
  status?: BatchStatus, 
  cargoFeeStatus?: string,
  isAvailableForSale?: boolean,
  cascadeOrderStatusId?: string
}) {
  try {
    if (!ids || ids.length === 0) return { success: false, error: "No batches selected" }

    const updateData: any = {};
    if (data.status) {
      updateData.status = data.status;
      // When batch is CLOSED, auto-disable storefront sale unless explicitly specified
      if (data.status === BatchStatus.CLOSED && data.isAvailableForSale === undefined) {
        updateData.isAvailableForSale = false;
      }
    }
    if (data.cargoFeeStatus !== undefined) updateData.cargoFeeStatus = data.cargoFeeStatus;
    if (data.isAvailableForSale !== undefined) updateData.isAvailableForSale = data.isAvailableForSale;

    await db.batch.updateMany({
      where: { id: { in: ids } },
      data: updateData
    })

    if (data.cascadeOrderStatusId) {
      await db.order.updateMany({
        where: {
          batchId: { in: ids },
          paymentStatus: "CONFIRMED",
          status: { isFinal: false }
        },
        data: {
          statusId: data.cascadeOrderStatusId
        }
      })
    }

    revalidatePath("/admin/products")
    revalidatePath("/admin/orders")
    revalidatePath("/", "layout")
    return { success: true }
  } catch (error) {
    console.error("Failed to bulk update batches:", error)
    return { success: false, error: "Failed to bulk update batches" }
  }
}
