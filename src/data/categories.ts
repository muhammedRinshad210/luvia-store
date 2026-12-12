export interface CategoryDefinition {
  slug: string;
  label: string;
  headline: string;
  blurb: string;
  image: string;
  imageAlt: string;
}

/**
 * Single source of truth for storefront categories.
 * Categories with zero products in products.json are hidden automatically.
 */
export const CATEGORIES = [
  {
    slug: 'necklaces',
    label: 'Necklaces',
    headline: 'Necklaces & Pendants',
    blurb: 'Charm chains, station links and pendant silhouettes for everyday wear.',
    image: 'cat-necklaces.jpg',
    imageAlt: 'Gold-toned bow pendant necklace resting on textured stone beside cream silk and white blossoms.',
  },
  {
    slug: 'bracelets',
    label: 'Bracelets',
    headline: 'Charm & Gem Bracelets',
    blurb: 'Delicate wave chains and floral charm pieces for the wrist.',
    image: 'cat-bracelets.jpg',
    imageAlt: 'Gold-toned wave chain bracelet accented with colourful stones on a cream backdrop.',
  },
  {
    slug: 'rings',
    label: 'Rings',
    headline: 'Stacking & Statement Rings',
    blurb: 'Celestial pairings and dual-tone rings styled solo or stacked.',
    image: 'cat-rings.jpg',
    imageAlt: 'Dual-tone sun and moon stacking rings in gold and silver finishes.',
  },
] as const satisfies readonly CategoryDefinition[];

export type CategorySlug = (typeof CATEGORIES)[number]['slug'];
