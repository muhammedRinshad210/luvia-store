import { getActiveCategories, type CategorySlug } from '../lib/products';

export interface CategoryTile {
  slug: CategorySlug;
  indexLabel: string;
  title: string;
  caption: string;
  imageFilename: string;
  imageAlt: string;
}

export interface NavCategoryItem {
  key: 'all' | CategorySlug;
  label: string;
  indexLabel: string;
  headline: string;
  description: string;
  imageFilename: string;
  imageAlt: string;
}

const activeCategories = getActiveCategories();

export const desktopNavItems: NavCategoryItem[] = [
  {
    key: 'all',
    label: 'New',
    indexLabel: '00 — SEASONAL',
    headline: 'New Arrivals',
    description: 'Browse our current edit of everyday fashion jewellery across every silhouette.',
    imageFilename: 'hero-lookbook-1.jpg',
    imageAlt: 'Portrait wearing a gold-toned geometric charm necklace over a cream wrap.',
  },
  ...activeCategories.map((cat) => ({
    key: cat.slug,
    label: cat.label,
    indexLabel: `${cat.indexLabel} — ${cat.label.toUpperCase()}`,
    headline: cat.headline,
    description: cat.blurb,
    imageFilename: cat.image,
    imageAlt: cat.imageAlt,
  })),
];

export const heroData = {
  eyebrow: 'The Lookbook',
  headline: 'Charms, Chains & Celestial Pairs',
  subtitle: 'Necklaces, bracelets and stacking rings styled for light, effortless wear.',
  plateCaption: 'Geometric Charm Necklace',
  ctaLabel: 'Explore the Edit',
  ctaHref: '#new-arrivals',
  imageFilename: 'hero-lookbook-1.jpg',
  imageAlt:
    'Portrait wearing a gold-toned geometric charm necklace layered over an ivory wrap and dark top.',
};

export const categorySectionData = {
  eyebrow: 'INDEX — CATEGORIES',
  heading: 'The Collection',
  tiles: activeCategories.map((cat): CategoryTile => ({
    slug: cat.slug,
    indexLabel: cat.indexLabel,
    title: cat.label,
    caption: cat.blurb,
    imageFilename: cat.image,
    imageAlt: cat.imageAlt,
  })),
};

export const newArrivalsData = {
  eyebrow: 'SEASONAL RELEASE',
  heading: 'New Arrivals',
  subtitle: 'Select any piece to check live availability and order via WhatsApp.',
};

export const shopTheLookData = {
  eyebrow: 'Shop the Look',
  heading: 'The Sunlit Charm Edit',
  description:
    'Playful motifs paired with clean everyday lines — layer charm necklaces with gem wave bracelets and celestial stacking rings.',
  imageFilename: 'shop-the-look-1.jpg',
  imageAlt:
    'Sunlit portrait wearing a red strawberry and cherry charm necklace with an ivory lace blouse.',
  productIds: ['N003', 'N001', 'B002', 'R001'],
};
