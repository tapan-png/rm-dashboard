import { CATALOG as PRODUCTS } from '@/mocks/catalog'
import type { Product, ProductType } from '@/types/product'

const delay = () => new Promise((r) => setTimeout(r, 200 + Math.random() * 200))

export async function getProducts(type?: ProductType): Promise<Product[]> {
  await delay()
  return type ? PRODUCTS.filter((p) => p.type === type) : PRODUCTS
}

export async function getProductsByIds(ids: string[]): Promise<Product[]> {
  await delay()
  return ids.map((id) => PRODUCTS.find((p) => p.id === id)).filter((p): p is Product => !!p)
}
