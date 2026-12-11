import type { ProductCard } from '@shopevy/storefront-core/theme'
import { Link } from '@shopevy/storefront-core/theme'
import { Art } from './Art'

export const Bad = ({ product }: { product: ProductCard }) => (
  <article>
    <Link href={product.href}>{product.name}</Link>
    <Art />
  </article>
)
