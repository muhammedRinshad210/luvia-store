import { siteConfig, formatPrice } from '../config';

export interface WhatsAppProductPayload {
  id: string;
  name: string;
  price: number;
  offerPrice?: number;
  color?: string;
  size?: string;
}

function buildWhatsAppBaseUrl(message: string): string {
  const cleanPhone = siteConfig.whatsappNumber.replace(/[^\dA-Za-z]/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function buildGeneralWhatsAppUrl(): string {
  return buildWhatsAppBaseUrl(
    `Hello ${siteConfig.brandName}, could you help me check piece availability and place an order?`
  );
}

export function buildProductUrl(id: string): string {
  return new URL(`/product/${id}`, siteConfig.siteUrl).toString();
}

export function buildProductWhatsAppUrl(item: WhatsAppProductPayload): string {
  const effectivePrice =
    typeof item.offerPrice === 'number' && item.offerPrice < item.price
      ? item.offerPrice
      : item.price;

  const details = [
    item.color ? `Finish: ${item.color}` : null,
    item.size ? `Size: ${item.size}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const suffix = details ? ` (${details})` : '';
  const link = buildProductUrl(item.id);
  const message = `Hello ${siteConfig.brandName}, is ${item.name} [${item.id}]${suffix} — ${formatPrice(effectivePrice)} available? ${link}`;
  return buildWhatsAppBaseUrl(message);
}

export function buildLookWhatsAppUrl(lookTitle: string, productIds: string[]): string {
  const links = productIds.map((id) => `${id}: ${buildProductUrl(id)}`).join(', ');
  const message = `Hello ${siteConfig.brandName}, are the pieces in "${lookTitle}" (${links}) available?`;
  return buildWhatsAppBaseUrl(message);
}
