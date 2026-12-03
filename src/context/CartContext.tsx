"use client"

import { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from "react"
import { syncCartItems } from "@/app/actions/product-actions"
import { getSelectionStock, getVariantImageUrl } from "@/lib/variant-utils"

export interface CartItem {
  itemKey?: string
  batchId: string
  name: string
  imageUrl?: string | null
  unitPrice: number
  deliveryFee: number
  qty: number
  isPreOrder?: boolean
  isFreeCargo?: boolean
  selectedOptions?: Record<string, string>
  isUnavailable?: boolean
  unavailableReason?: string
  availableStock?: number
}

export interface CartNotice {
  itemKey: string
  batchId: string
  name: string
  kind: "price_changed" | "unavailable"
  oldPrice?: number
  newPrice?: number
  reason?: string
}

export function getCartItemKey(item: { batchId: string; selectedOptions?: Record<string, string> }): string {
  if (!item.selectedOptions || Object.keys(item.selectedOptions).length === 0) {
    return item.batchId
  }
  const sorted = Object.entries(item.selectedOptions).sort(([a], [b]) => a.localeCompare(b))
  return `${item.batchId}__${JSON.stringify(sorted)}`
}

interface CartContextType {
  items: CartItem[]
  notices: CartNotice[]
  syncing: boolean
  addItem: (item: Omit<CartItem, "qty"> & { qty?: number }) => void
  removeItem: (itemKeyOrBatchId: string) => void
  removeUnavailableItems: () => void
  updateQty: (itemKeyOrBatchId: string, qty: number) => void
  clearCart: () => void
  dismissNotices: () => void
  refreshCartPrices: () => Promise<{ hasPriceChanges: boolean; hasUnavailable: boolean; notices: CartNotice[] }>
  totalCount: number
  totalPrice: number
}

const CartContext = createContext<CartContextType | null>(null)

const STORAGE_KEY = "anar_cart"

function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return []
  try {
    const parsed: CartItem[] = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(i => ({
      ...i,
      itemKey: i.itemKey || getCartItemKey(i)
    }))
  } catch {
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [notices, setNotices] = useState<CartNotice[]>([])
  const [syncing, setSyncing] = useState(false)

  const hasHydratedRef = useRef(false)
  const itemsRef = useRef<CartItem[]>([])
  itemsRef.current = items

  const refreshCartPrices = useCallback(async () => {
    const currentItems = itemsRef.current
    if (!currentItems || currentItems.length === 0) {
      setNotices([])
      return { hasPriceChanges: false, hasUnavailable: false, notices: [] as CartNotice[] }
    }

    setSyncing(true)
    try {
      const batchIds = Array.from(new Set(currentItems.map(i => i.batchId).filter(Boolean)))
      const res = await syncCartItems(batchIds)
      if (!res.success || !Array.isArray(res.items)) {
        return { hasPriceChanges: false, hasUnavailable: false, notices: [] as CartNotice[] }
      }

      const batchMap = new Map<string, any>()
      for (const b of res.items) {
        batchMap.set(b.batchId, b)
      }

      const nextNotices: CartNotice[] = []
      let hasPriceChanges = false
      let hasUnavailable = false

      // Evaluate notices against current items first
      for (const item of currentItems) {
        const key = item.itemKey || getCartItemKey(item)
        const synced = batchMap.get(item.batchId)

        if (!synced) {
          hasUnavailable = true
          nextNotices.push({
            itemKey: key,
            batchId: item.batchId,
            name: item.name,
            kind: "unavailable",
            reason: "Энэ бараа устгагдсан эсвэл олдсонгүй"
          })
          continue
        }

        if (Number(item.unitPrice) !== Number(synced.unitPrice)) {
          hasPriceChanges = true
          nextNotices.push({
            itemKey: key,
            batchId: item.batchId,
            name: synced.name || item.name,
            kind: "price_changed",
            oldPrice: Number(item.unitPrice),
            newPrice: Number(synced.unitPrice),
          })
        }

        const stock = getSelectionStock(synced.options, synced.variantStock, item.selectedOptions, synced.remainingQuantity)
        if (!synced.isAvailable) {
          hasUnavailable = true
          nextNotices.push({
            itemKey: key,
            batchId: item.batchId,
            name: synced.name || item.name,
            kind: "unavailable",
            reason: synced.unavailableReason || "Захиалга хаагдсан"
          })
        } else if (!synced.isPreOrder && stock < item.qty) {
          hasUnavailable = true
          nextNotices.push({
            itemKey: key,
            batchId: item.batchId,
            name: synced.name || item.name,
            kind: "unavailable",
            reason: stock <= 0 ? "Үлдэгдэл дууссан" : `Үлдэгдэл хүрэлцэхгүй (${stock} ш үлдсэн)`
          })
        }
      }

      // Apply authoritative server snapshot functionally so concurrent edits aren't overwritten
      setItems(prev =>
        prev.map(item => {
          const synced = batchMap.get(item.batchId)
          if (!synced) {
            return {
              ...item,
              isUnavailable: true,
              unavailableReason: "Энэ бараа устгагдсан эсвэл олдсонгүй"
            }
          }

          const stock = getSelectionStock(synced.options, synced.variantStock, item.selectedOptions, synced.remainingQuantity)
          const variantImage = item.selectedOptions
            ? getVariantImageUrl(synced.options, item.selectedOptions, synced.imageUrl)
            : synced.imageUrl

          let isUnavailable = false
          let unavailableReason: string | undefined

          if (!synced.isAvailable) {
            isUnavailable = true
            unavailableReason = synced.unavailableReason || "Захиалга хаагдсан"
          } else if (!synced.isPreOrder && stock < item.qty) {
            isUnavailable = true
            unavailableReason = stock <= 0 ? "Үлдэгдэл дууссан" : `Зөвхөн ${stock} ш үлдсэн`
          }

          return {
            ...item,
            name: synced.name || item.name,
            unitPrice: Number(synced.unitPrice),
            deliveryFee: Number(synced.deliveryFee || 0),
            isPreOrder: Boolean(synced.isPreOrder),
            isFreeCargo: Boolean(synced.isFreeCargo),
            imageUrl: variantImage ?? item.imageUrl,
            availableStock: stock,
            isUnavailable,
            unavailableReason,
          }
        })
      )

      if (nextNotices.length > 0) {
        setNotices(nextNotices)
      }

      return { hasPriceChanges, hasUnavailable, notices: nextNotices }
    } catch {
      return { hasPriceChanges: false, hasUnavailable: false, notices: [] as CartNotice[] }
    } finally {
      setSyncing(false)
    }
  }, [])

  // Load from localStorage on mount and sync prices immediately
  useEffect(() => {
    const initial = parseStoredCart(localStorage.getItem(STORAGE_KEY))
    itemsRef.current = initial
    setItems(initial)
    hasHydratedRef.current = true
    if (initial.length > 0) {
      refreshCartPrices()
    }
  }, [refreshCartPrices])

  // Save to localStorage only after hydration completes
  useEffect(() => {
    if (!hasHydratedRef.current) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {}
  }, [items])

  // Sync across tabs & mobile browser Back/Forward cache (bfcache)
  useEffect(() => {
    const syncFromStorage = () => {
      const latest = parseStoredCart(localStorage.getItem(STORAGE_KEY))
      itemsRef.current = latest
      setItems(latest)
      if (latest.length > 0) {
        refreshCartPrices()
      } else {
        setNotices([])
      }
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        syncFromStorage()
      }
    }

    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        syncFromStorage()
      }
    }

    window.addEventListener("storage", onStorage)
    window.addEventListener("pageshow", onPageShow)
    return () => {
      window.removeEventListener("storage", onStorage)
      window.removeEventListener("pageshow", onPageShow)
    }
  }, [refreshCartPrices])

  function addItem(incoming: Omit<CartItem, "qty"> & { qty?: number }) {
    const key = incoming.itemKey || getCartItemKey(incoming)
    const incomingWithKey: CartItem = {
      ...incoming,
      itemKey: key,
      qty: incoming.qty ?? 1,
      isUnavailable: false,
      unavailableReason: undefined,
    }

    setItems(prev => {
      const existingIdx = prev.findIndex(i => (i.itemKey || getCartItemKey(i)) === key)
      if (existingIdx >= 0) {
        const next = [...prev]
        next[existingIdx] = {
          ...next[existingIdx],
          // Always overwrite price and metadata with latest values when adding again
          name: incoming.name,
          imageUrl: incoming.imageUrl,
          unitPrice: incoming.unitPrice,
          deliveryFee: incoming.deliveryFee,
          isPreOrder: incoming.isPreOrder,
          isFreeCargo: incoming.isFreeCargo,
          isUnavailable: false,
          unavailableReason: undefined,
          qty: next[existingIdx].qty + (incoming.qty ?? 1),
        }
        return next
      }
      return [...prev, incomingWithKey]
    })
  }

  function removeItem(keyOrBatchId: string) {
    setItems(prev => prev.filter(i => (i.itemKey || getCartItemKey(i)) !== keyOrBatchId && i.batchId !== keyOrBatchId))
    setNotices(prev => prev.filter(n => n.itemKey !== keyOrBatchId && n.batchId !== keyOrBatchId))
  }

  function removeUnavailableItems() {
    setItems(prev => prev.filter(i => !i.isUnavailable))
    setNotices(prev => prev.filter(n => n.kind !== "unavailable"))
  }

  function updateQty(keyOrBatchId: string, qty: number) {
    if (qty < 1) return removeItem(keyOrBatchId)
    setItems(prev => prev.map(i => {
      const currentKey = i.itemKey || getCartItemKey(i)
      if (currentKey === keyOrBatchId || i.batchId === keyOrBatchId) {
        const stillUnavailable = i.availableStock !== undefined && !i.isPreOrder
          ? qty > i.availableStock || (i.isUnavailable && i.unavailableReason !== `Зөвхөн ${i.availableStock} ш үлдсэн`)
          : i.isUnavailable
        return {
          ...i,
          qty,
          ...(stillUnavailable === false && { isUnavailable: false, unavailableReason: undefined })
        }
      }
      return i
    }))
  }

  function clearCart() {
    itemsRef.current = []
    setItems([])
    setNotices([])
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]))
    } catch {}
  }

  function dismissNotices() {
    setNotices([])
  }

  const totalCount = items.reduce((s, i) => s + i.qty, 0)
  const totalPrice = items.reduce((s, i) => s + i.unitPrice * i.qty, 0)

  return (
    <CartContext.Provider
      value={{
        items,
        notices,
        syncing,
        addItem,
        removeItem,
        removeUnavailableItems,
        updateQty,
        clearCart,
        dismissNotices,
        refreshCartPrices,
        totalCount,
        totalPrice
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error("useCart must be inside CartProvider")
  return ctx
}
