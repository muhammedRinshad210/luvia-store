export interface SocialLink {
  label: string;
  href: string;
}

export interface SiteConfig {
  brandName: string;
  brandSubtitle: string;
  siteUrl: string;
  noindex: boolean;
  whatsappNumber: string;
  whatsappNumberAlt: string;
  catalogCsvUrl: string;
  inventoryCsvUrl: string;
  currencySymbol: string;
  currencyLocale: string;
  announcementText: string;
  locationNote: string;
  socialLinks: SocialLink[];
}

export const siteConfig: SiteConfig = {
  brandName: 'LUVIA',
  brandSubtitle: 'Fashion Jewellery & Everyday Pieces',
  siteUrl: 'https://luviaa.pages.dev/',
  noindex: true,
  whatsappNumber: '917034235838',
  whatsappNumberAlt: '919562010176',
  catalogCsvUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSOlj_uzlxpWmECRuxih8ilsb-lF5j9iJ6MKjNbVFoq5w11_aGp4BayJEsicfst7YDydjJBB07dKY5T/pub?gid=745015185&single=true&output=csv',
  inventoryCsvUrl:
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vSOlj_uzlxpWmECRuxih8ilsb-lF5j9iJ6MKjNbVFoq5w11_aGp4BayJEsicfst7YDydjJBB07dKY5T/pub?gid=1596345590&single=true&output=csv',
  currencySymbol: '₹',
  currencyLocale: 'en-IN',
  announcementText: 'Order directly on WhatsApp · Delivery within Kerala 3–7 business days',
  locationNote: 'Inquire on WhatsApp for availability, styling and orders',
  socialLinks: [
    { label: 'Instagram', href: 'https://www.instagram.com/withl.uvia' },
  ],
};

export function formatPrice(amount: number): string {
  return `${siteConfig.currencySymbol}${amount.toLocaleString(siteConfig.currencyLocale)}`;
}
