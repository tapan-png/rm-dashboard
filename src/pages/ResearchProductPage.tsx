import { ProductResearch } from '@/features/research/products/ProductResearch'
import { pageBySlug } from '@/features/research/products/researchPages'
import { NotFoundPage } from '@/pages/NotFoundPage'

/** Research › Products › one asset type. The slug comes from the nav route. */
export function ResearchProductPage({ slug }: { slug: string }) {
  const page = pageBySlug(slug)
  return page ? <ProductResearch key={slug} page={page} /> : <NotFoundPage />
}
