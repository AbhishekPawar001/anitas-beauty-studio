'use client'
import { useSyncExternalStore } from 'react'

/* The cart: a list of price-line ids in localStorage, same key and format as the old static site,
   so carts started before the switch-over survive it. Falls back to memory if storage is blocked. */

const KEY = 'anita_cart_v2'
const EMPTY: string[] = []
let memory: string | null = null
let cache: { raw: string | null; ids: string[] } = { raw: null, ids: EMPTY }
const listeners = new Set<() => void>()

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return memory
  }
}

function snapshot(): string[] {
  const raw = readRaw()
  if (raw !== cache.raw) {
    let ids = EMPTY
    try {
      const v = JSON.parse(raw ?? '[]')
      if (Array.isArray(v)) ids = v.filter((x): x is string => typeof x === 'string')
    } catch {}
    cache = { raw, ids }
  }
  return cache.ids
}

function write(ids: string[]) {
  const raw = JSON.stringify(ids)
  memory = raw
  try {
    localStorage.setItem(KEY, raw)
  } catch {}
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) cb()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

/** Cart line ids (empty during server render and the first client render, to avoid hydration mismatch). */
export const useCartIds = () => useSyncExternalStore(subscribe, snapshot, () => EMPTY)

export const cartActions = {
  add(id: string) {
    const ids = snapshot()
    if (!ids.includes(id)) write([...ids, id])
  },
  remove(id: string) {
    write(snapshot().filter((x) => x !== id))
  },
  clear() {
    write([])
  },
  has(id: string) {
    return snapshot().includes(id)
  },
}

export function toast(text: string, withLink = false) {
  window.dispatchEvent(new CustomEvent('anita:toast', { detail: { text, withLink } }))
}
