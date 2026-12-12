import rawProducts from '../data/products.json';
import { CATEGORIES, type CategoryDefinition, type CategorySlug } from '../data/categories';

export type { CategorySlug };

export interface ActiveCategory extends CategoryDefinition {
  slug: CategorySlug;
  indexLabel: string;
  count: number;
}

export interface Product {
  id: string;
  name: string;
  category: CategorySlug;
  price: number;
  offerPrice?: number;
  colors: string[];
  sizes: string[];
  images: string[];
  description?: string[];
  pieces?: number;
  setType?: string;
}

export const products: Product[] = rawProducts as Product[];

export function getActiveCategories(): ActiveCategory[] {
  return CATEGORIES.map((cat) => ({
    ...cat,
    count: products.filter((p) => p.category === cat.slug).length,
  }))
    .filter((cat) => cat.count > 0)
    .map((cat, idx) => ({
      ...cat,
      indexLabel: String(idx + 1).padStart(2, '0'),
    }));
}

export function getCategoryBySlug(slug: string): ActiveCategory | undefined {
  return getActiveCategories().find((cat) => cat.slug === slug);
}

export function hasActiveOffer(product: Pick<Product, 'price' | 'offerPrice'>): boolean {
  return typeof product.offerPrice === 'number' && product.offerPrice < product.price;
}

export function getEffectivePrice(product: Pick<Product, 'price' | 'offerPrice'>): number {
  return hasActiveOffer(product) ? (product.offerPrice as number) : product.price;
}

export function getDiscountPercent(product: Pick<Product, 'price' | 'offerPrice'>): number | null {
  if (!hasActiveOffer(product) || product.price <= 0) return null;
  const pct = Math.round(((product.price - (product.offerPrice as number)) / product.price) * 100);
  return pct > 0 ? pct : null;
}

export function colorToSlug(color: string): string {
  return color
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function getColorSwatchStyle(color: string): string {
  const slug = colorToSlug(color);
  if (slug === 'gold-silver') {
    return 'linear-gradient(135deg, #C7A461 50%, #C9C9C5 50%)';
  }
  const map: Record<string, string> = {
    gold: '#C7A461',
    silver: '#C9C9C5',
    sterling: '#D8D8D4',
    emerald: '#0F3D3E',
    black: '#1A1918',
  };
  return map[slug] ?? '#B8955A';
}

export function getImagesForColor(product: Product, color: string): string[] {
  const prefix = `${product.id.toLowerCase()}-${colorToSlug(color)}-`;
  const matching = product.images.filter((img) => img.toLowerCase().startsWith(prefix));
  return matching.length > 0 ? matching : product.images;
}

export function getProductById(id: string): Product | undefined {
  return products.find((p) => p.id.toLowerCase() === id.toLowerCase());
}

export function getProductsByCategory(category: CategorySlug): Product[] {
  return products.filter((p) => p.category === category);
}

export function getProductsByIds(ids: string[]): Product[] {
  return ids
    .map((id) => getProductById(id))
    .filter((p): p is Product => Boolean(p));
}

export function getRelatedProducts(product: Product, limit = 4): Product[] {
  const sameCat = products.filter((p) => p.id !== product.id && p.category === product.category);
  const others = products.filter((p) => p.id !== product.id && p.category !== product.category);
  return [...sameCat, ...others].slice(0, limit);
}
