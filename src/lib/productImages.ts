import type { ImageMetadata } from 'astro';

const productModules = import.meta.glob<{ default: ImageMetadata }>(
  '/src/assets/products/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}',
  { eager: true }
);

const editorialModules = import.meta.glob<{ default: ImageMetadata }>(
  '/src/assets/editorial/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}',
  { eager: true }
);

function buildLookupMap(
  modules: Record<string, { default: ImageMetadata }>
): { byFilename: Map<string, ImageMetadata>; byStem: Map<string, ImageMetadata> } {
  const byFilename = new Map<string, ImageMetadata>();
  const byStem = new Map<string, ImageMetadata>();

  for (const [fullPath, mod] of Object.entries(modules)) {
    const filename = fullPath.split('/').pop()?.toLowerCase();
    if (!filename) continue;
    byFilename.set(filename, mod.default);
    const stem = filename.replace(/\.[^.]+$/, '');
    if (!byStem.has(stem)) {
      byStem.set(stem, mod.default);
    }
  }

  return { byFilename, byStem };
}

const productMap = buildLookupMap(productModules);
const editorialMap = buildLookupMap(editorialModules);

/**
 * Resolves a product image filename (e.g. "N001-gold-1.jpg") via import.meta.glob.
 * Falls back to matching by filename stem so replacing jpg/png/webp requires no code change.
 */
export function resolveProductImage(filename: string): ImageMetadata | undefined {
  const normalized = filename.trim().toLowerCase();
  const exact = productMap.byFilename.get(normalized);
  if (exact) return exact;

  const stem = normalized.replace(/\.[^.]+$/, '');
  return productMap.byStem.get(stem);
}

/**
 * Resolves all available images for a given product ID (e.g. "N001")
 * following the ID-color-number convention.
 */
export function resolveProductImagesById(productId: string): ImageMetadata[] {
  const prefix = `${productId.toLowerCase()}-`;
  const matches: ImageMetadata[] = [];
  for (const [filename, meta] of productMap.byFilename.entries()) {
    if (filename.startsWith(prefix)) {
      matches.push(meta);
    }
  }
  return matches;
}

export function resolveEditorialImage(filename: string): ImageMetadata | undefined {
  const normalized = filename.trim().toLowerCase();
  const exact = editorialMap.byFilename.get(normalized);
  if (exact) return exact;

  const stem = normalized.replace(/\.[^.]+$/, '');
  return editorialMap.byStem.get(stem);
}
