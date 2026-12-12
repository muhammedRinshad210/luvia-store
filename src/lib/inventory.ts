export interface InventoryRow {
  id: string;
  color: string;
  size: string;
  stock: number | null;
  price: number | null;
  offerPrice?: number;
}

export type InventoryLoadStatus = 'loading' | 'ready' | 'error';

export interface InventoryStoreState {
  status: InventoryLoadStatus;
  rowsByKey: Map<string, InventoryRow>;
  rowsById: Map<string, InventoryRow[]>;
}

export interface BaseProductInfo {
  id: string;
  name: string;
  category: string;
  price: number;
  offerPrice?: number | null;
  colors: string[];
  sizes: string[];
  href: string;
  thumbUrl?: string;
  detailUrl?: string;
  galleries?: Array<{
    color: string;
    slides: Array<{ src: string; srcset: string; alt: string }>;
  }>;
}

export interface ResolvedPricingAndStock {
  price: number;
  offerPrice?: number;
  effectivePrice: number;
  hasOffer: boolean;
  discountPct: number | null;
  stock: number | null;
  statusKind: 'loading' | 'ask' | 'sold_out' | 'low' | 'in_stock';
  statusLabel: string;
  canBuy: boolean;
}

export function normalizeInventoryToken(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function makeVariantKey(id: string, color: string, size: string): string {
  return `${normalizeInventoryToken(id)}||${normalizeInventoryToken(color)}||${normalizeInventoryToken(size)}`;
}

/**
 * RFC-4180 compliant CSV parser handling quoted fields, escaped quotes (""),
 * embedded commas/newlines, BOM, and \r\n / \n / \r line endings.
 */
export function parseCsvRecords(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];

    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.trim() === '') {
      field = '';
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  return records.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.replace(/,/g, '').trim();
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function parseInventoryCsv(csvText: string): InventoryStoreState {
  const records = parseCsvRecords(csvText);
  if (records.length === 0) {
    return { status: 'error', rowsByKey: new Map(), rowsById: new Map() };
  }

  const headers = records[0].map((h) => normalizeInventoryToken(h));
  const colIndex = {
    id: headers.indexOf('id'),
    color: headers.indexOf('color'),
    size: headers.indexOf('size'),
    stock: headers.indexOf('stock'),
    price: headers.indexOf('price'),
    offerPrice: headers.indexOf('offer_price'),
  };

  if (colIndex.id === -1 || colIndex.color === -1 || colIndex.size === -1) {
    return { status: 'error', rowsByKey: new Map(), rowsById: new Map() };
  }

  const rowsByKey = new Map<string, InventoryRow>();
  const rowsById = new Map<string, InventoryRow[]>();

  for (let i = 1; i < records.length; i++) {
    const cells = records[i];
    const id = (cells[colIndex.id] ?? '').trim();
    const color = (cells[colIndex.color] ?? '').trim();
    const size = (cells[colIndex.size] ?? '').trim();
    if (!id || !color || !size) continue;

    const rawStock = colIndex.stock >= 0 ? parseOptionalNumber(cells[colIndex.stock]) : null;
    const stock = rawStock !== null && rawStock >= 0 ? Math.floor(rawStock) : null;

    const rawPrice = colIndex.price >= 0 ? parseOptionalNumber(cells[colIndex.price]) : null;
    const price = rawPrice !== null && rawPrice > 0 ? rawPrice : null;

    // Missing column or blank offer_price => undefined (never 0 or error)
    const rawOffer =
      colIndex.offerPrice >= 0 && colIndex.offerPrice < cells.length
        ? parseOptionalNumber(cells[colIndex.offerPrice])
        : null;
    const offerPrice = rawOffer !== null && rawOffer > 0 ? rawOffer : undefined;

    const parsedRow: InventoryRow = { id, color, size, stock, price, offerPrice };
    const key = makeVariantKey(id, color, size);
    rowsByKey.set(key, parsedRow);

    const idKey = normalizeInventoryToken(id);
    const list = rowsById.get(idKey) ?? [];
    list.push(parsedRow);
    rowsById.set(idKey, list);
  }

  return {
    status: 'ready',
    rowsByKey,
    rowsById,
  };
}

function buildFallbackPricing(product: BaseProductInfo) {
  const basePrice = product.price;
  const rawOffer =
    typeof product.offerPrice === 'number' && product.offerPrice > 0 ? product.offerPrice : undefined;
  const hasOffer = rawOffer !== undefined && rawOffer < basePrice;
  const effectivePrice = hasOffer ? (rawOffer as number) : basePrice;
  const discountPct = hasOffer
    ? Math.round(((basePrice - effectivePrice) / basePrice) * 100)
    : null;

  return {
    price: basePrice,
    offerPrice: hasOffer ? rawOffer : undefined,
    effectivePrice,
    hasOffer,
    discountPct: discountPct && discountPct > 0 ? discountPct : null,
  };
}

function resolvePricingFromRow(product: BaseProductInfo, row: InventoryRow) {
  const price = row.price !== null && row.price > 0 ? row.price : product.price;
  // When sheet row exists, missing/blank offer_price means NO offer (sheet overrides products.json)
  const offerPrice =
    row.offerPrice !== undefined && row.offerPrice > 0 && row.offerPrice < price
      ? row.offerPrice
      : undefined;
  const hasOffer = offerPrice !== undefined;
  const effectivePrice = hasOffer ? (offerPrice as number) : price;
  const discountPct = hasOffer
    ? Math.round(((price - effectivePrice) / price) * 100)
    : null;

  return {
    price,
    offerPrice,
    effectivePrice,
    hasOffer,
    discountPct: discountPct && discountPct > 0 ? discountPct : null,
  };
}

export function resolveVariantState(
  store: InventoryStoreState,
  product: BaseProductInfo,
  color?: string,
  size?: string
): ResolvedPricingAndStock {
  if (store.status === 'loading') {
    const pricing = buildFallbackPricing(product);
    return {
      ...pricing,
      stock: null,
      statusKind: 'loading',
      statusLabel: 'Checking availability',
      canBuy: true,
    };
  }

  if (store.status === 'error' || !color || !size) {
    // If only color/size missing while store ready, check product summary pricing
    const summary = resolveProductSummary(store, product);
    if (!color || !size) {
      return summary;
    }
    const pricing = buildFallbackPricing(product);
    return {
      ...pricing,
      stock: null,
      statusKind: 'ask',
      statusLabel: 'Ask availability',
      canBuy: true,
    };
  }

  const row = store.rowsByKey.get(makeVariantKey(product.id, color, size));
  if (!row) {
    const pricing = buildFallbackPricing(product);
    return {
      ...pricing,
      stock: null,
      statusKind: 'ask',
      statusLabel: 'Ask availability',
      canBuy: true,
    };
  }

  const pricing = resolvePricingFromRow(product, row);
  if (row.stock === null) {
    return {
      ...pricing,
      stock: null,
      statusKind: 'ask',
      statusLabel: 'Ask availability',
      canBuy: true,
    };
  }

  if (row.stock === 0) {
    return {
      ...pricing,
      stock: 0,
      statusKind: 'sold_out',
      statusLabel: 'Sold Out',
      canBuy: false,
    };
  }

  if (row.stock >= 1 && row.stock <= 3) {
    return {
      ...pricing,
      stock: row.stock,
      statusKind: 'low',
      statusLabel: `Only ${row.stock} left`,
      canBuy: true,
    };
  }

  return {
    ...pricing,
    stock: row.stock,
    statusKind: 'in_stock',
    statusLabel: 'In Stock',
    canBuy: true,
  };
}

export function resolveProductSummary(
  store: InventoryStoreState,
  product: BaseProductInfo
): ResolvedPricingAndStock {
  if (store.status === 'loading') {
    const pricing = buildFallbackPricing(product);
    return {
      ...pricing,
      stock: null,
      statusKind: 'loading',
      statusLabel: 'Checking availability',
      canBuy: true,
    };
  }

  const rows = store.rowsById.get(normalizeInventoryToken(product.id));
  if (store.status === 'error' || !rows || rows.length === 0) {
    const pricing = buildFallbackPricing(product);
    return {
      ...pricing,
      stock: null,
      statusKind: 'ask',
      statusLabel: 'Ask availability',
      canBuy: true,
    };
  }

  // Pick representative pricing row (prefer lowest effective price among in-stock rows, else first row)
  const inStockRows = rows.filter((r) => r.stock === null || r.stock > 0);
  const priceCandidates = (inStockRows.length > 0 ? inStockRows : rows).map((r) => ({
    row: r,
    pricing: resolvePricingFromRow(product, r),
  }));
  priceCandidates.sort((a, b) => a.pricing.effectivePrice - b.pricing.effectivePrice);
  const pricing = priceCandidates[0]?.pricing ?? buildFallbackPricing(product);

  const knownStockRows = rows.filter((r) => r.stock !== null);
  if (knownStockRows.length === 0) {
    return {
      ...pricing,
      stock: null,
      statusKind: 'ask',
      statusLabel: 'Ask availability',
      canBuy: true,
    };
  }

  const totalStock = knownStockRows.reduce((sum, r) => sum + (r.stock ?? 0), 0);
  if (totalStock === 0) {
    return {
      ...pricing,
      stock: 0,
      statusKind: 'sold_out',
      statusLabel: 'Sold Out',
      canBuy: false,
    };
  }

  if (totalStock >= 1 && totalStock <= 3) {
    return {
      ...pricing,
      stock: totalStock,
      statusKind: 'low',
      statusLabel: `Only ${totalStock} left`,
      canBuy: true,
    };
  }

  return {
    ...pricing,
    stock: totalStock,
    statusKind: 'in_stock',
    statusLabel: 'In Stock',
    canBuy: true,
  };
}

const globalStore = globalThis as typeof globalThis & {
  __maisonInventoryPromise?: Promise<InventoryStoreState>;
  __maisonInventoryState?: InventoryStoreState;
};

const defaultLoadingState: InventoryStoreState = {
  status: 'loading',
  rowsByKey: new Map(),
  rowsById: new Map(),
};

export function getCurrentInventoryState(): InventoryStoreState {
  return globalStore.__maisonInventoryState ?? defaultLoadingState;
}

export function fetchInventoryOnce(csvUrl: string): Promise<InventoryStoreState> {
  if (globalStore.__maisonInventoryPromise) return globalStore.__maisonInventoryPromise;

  globalStore.__maisonInventoryState = defaultLoadingState;
  const sep = csvUrl.includes('?') ? '&' : '?';
  const bustedUrl = `${csvUrl}${sep}_t=${Date.now()}`;

  globalStore.__maisonInventoryPromise = fetch(bustedUrl, { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const parsed = parseInventoryCsv(text);
      globalStore.__maisonInventoryState = parsed;
      return parsed;
    })
    .catch(() => {
      const errState: InventoryStoreState = {
        status: 'error',
        rowsByKey: new Map(),
        rowsById: new Map(),
      };
      globalStore.__maisonInventoryState = errState;
      return errState;
    });

  return globalStore.__maisonInventoryPromise;
}

export function formatMoney(amount: number, symbol: string, locale: string): string {
  return `${symbol}${amount.toLocaleString(locale)}`;
}

export function renderPriceMarkup(
  resolved: Pick<ResolvedPricingAndStock, 'price' | 'effectivePrice' | 'hasOffer' | 'discountPct'>,
  symbol: string,
  locale: string,
  size: 'xs' | 'sm' | 'lg' = 'sm'
): string {
  const scaleClass =
    size === 'lg' ? 'text-lg sm:text-xl' : size === 'xs' ? 'text-xs' : 'text-sm';
  const formattedEffective = formatMoney(resolved.effectivePrice, symbol, locale);

  if (resolved.hasOffer) {
    const formattedOriginal = formatMoney(resolved.price, symbol, locale);
    return `<div class="inline-flex items-baseline flex-wrap gap-x-2.5 gap-y-0.5 tabular-nums ${scaleClass}">
      <span class="font-medium text-ink">${formattedEffective}</span>
      <s class="text-ink-muted/75 decoration-ink-muted/60 text-[0.9em]">${formattedOriginal}</s>
      ${resolved.discountPct ? `<span class="text-[10px] font-medium tracking-[0.16em] uppercase text-emerald border-b border-gold/60">${resolved.discountPct}% off</span>` : ''}
    </div>`;
  }

  return `<div class="inline-flex items-baseline flex-wrap gap-x-2.5 gap-y-0.5 tabular-nums ${scaleClass}">
    <span class="${size === 'lg' ? 'text-ink' : 'text-ink-muted'}">${formattedEffective}</span>
  </div>`;
}
