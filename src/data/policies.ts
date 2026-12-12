import { siteConfig } from '../config';

export interface PolicyItem {
  textBefore: string;
  linkLabel?: string;
  linkHref?: string;
  textAfter?: string;
}

export interface PolicySection {
  id: 'care' | 'shipping';
  eyebrow: string;
  title: string;
  href: string;
  items: PolicyItem[];
}

export const instagramUrl =
  siteConfig.socialLinks.find((link) => link.label.toLowerCase() === 'instagram')?.href ??
  '';

export const carePolicy: PolicySection = {
  id: 'care',
  eyebrow: 'CARE GUIDE',
  title: 'Care & Maintenance',
  href: '/care',
  items: [
    {
      textBefore:
        'Avoid contact with perfumes, deodorants, hairsprays, lotions and household cleaners.',
    },
    {
      textBefore:
        'Store your jewellery in a dry, airtight pouch or zip-lock bag. Keep each piece separate to prevent scratches; avoid piling multiple pieces together.',
    },
    {
      textBefore:
        'After every use, gently wipe your jewellery with a soft, dry cloth to remove oils, sweat and dust.',
    },
    {
      textBefore:
        'If your jewellery is accidentally exposed to salt water or chlorinated water, rinse it immediately with clean water and dry it thoroughly before storing.',
    },
  ],
};

export const shippingReturnsPolicy: PolicySection = {
  id: 'shipping',
  eyebrow: 'POLICIES',
  title: 'Shipping & Returns',
  href: '/shipping-returns',
  items: [
    {
      textBefore:
        'We do not offer returns or refunds for non-defective products. Returns or exchanges apply only if the product is damaged or incorrect. To raise a claim, an opening video is mandatory.',
    },
    {
      textBefore:
        'Delivery within Kerala: 3–7 business days. Timelines are estimates and may vary slightly due to location, courier partner operations or unforeseen circumstances.',
    },
    {
      textBefore:
        'Good to know: colours may look slightly different in person than in the photos, due to lighting and screen settings. You can check our ',
      linkLabel: 'Instagram',
      linkHref: instagramUrl,
      textAfter: ' page for a closer look at our pieces.',
    },
  ],
};
