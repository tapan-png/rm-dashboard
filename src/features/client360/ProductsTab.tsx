import type { ClientCtx } from './Client360'
import { ModelPortfolioSection } from './model/ModelPortfolioSection'
import { ProductShelf } from './ProductShelf'

/** Their model portfolio first (set it up, or manage it), then every other Billions product */
export function ProductsTab(ctx: ClientCtx) {
  return (
    <div className="space-y-4">
      <ModelPortfolioSection ctx={ctx} />
      <ProductShelf ctx={ctx} />
    </div>
  )
}
