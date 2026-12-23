#!/usr/bin/env node
/**
 * sync-catalog.mjs  -  runs BEFORE `astro build` (see package.json "build").
 *
 * Reads the shop's Google Sheet (published as CSV) and rebuilds
 *   - src/data/products.json
 *   - src/assets/products/<ID>-<colour>-<n>.jpg   (photos from Drive links, cropped to 4:5)
 *
 * Two published tabs are used:
 *   Products tab  (siteConfig.catalogCsvUrl)   id,name,category,description,pieces,set_type,status,image_1..image_4
 *   Stock tab     (siteConfig.inventoryCsvUrl) id,color,size,stock,price,offer_price   (same tab the site already reads live)
 *
 * Safety rules: this script NEVER fails the build because of the Sheet.
 *   - Sheet unreachable / empty / no valid products  -> keep the committed products.json untouched.
 *   - A bad row or a bad photo                       -> that row/photo is skipped and a WARNING is printed.
 *
 * Env: CATALOG_DRY_RUN=1  -> print what would happen, write nothing.
 *      CATALOG_ROOT=/path -> project root (default: parent of this script's folder)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.CATALOG_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.env.CATALOG_DRY_RUN === '1';
const MAX_IMAGES = 4;
const MIN_IMAGE_WIDTH = 600;
const warnings = [];
const warn = (m) => { warnings.push(m); console.warn(`[catalog] WARNING: ${m}`); };
const log = (m) => console.log(`[catalog] ${m}`);

// ---------- helpers ----------
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQ = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

/** CSV -> array of objects keyed by lower-cased, trimmed header. Short rows (trailing empty cells omitted by Google) are fine. */
export function csvToObjects(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => {
    const o = {};
    header.forEach((h, i) => { if (h) o[h] = (r[i] ?? '').trim(); });
    return o;
  });
}

export function colorToSlug(color) {
  return color.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function driveFileId(url) {
  let m = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (m) return m[1];
  m = url.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/);
  if (m) return m[1];
  m = url.match(/drive\.usercontent\.google\.com\/download\?(?:[^#]*&)?id=([\w-]+)/);
  if (m) return m[1];
  return null;
}

function readConfigUrl(key) {
  try {
    const src = fs.readFileSync(path.join(ROOT, 'src/config.ts'), 'utf8');
    const m = src.match(new RegExp(`${key}\\s*:\\s*['"\`]([^'"\`]*)['"\`]`));
    if (m) return m[1];
    const m2 = src.match(new RegExp(`${key}\\s*:\\s*\\n\\s*['"\`]([^'"\`]*)['"\`]`));
    return m2 ? m2[1] : '';
  } catch { return ''; }
}

function readCategorySlugs() {
  try {
    const src = fs.readFileSync(path.join(ROOT, 'src/data/categories.ts'), 'utf8');
    return [...src.matchAll(/slug:\s*['"]([a-z0-9-]+)['"]/g)].map((m) => m[1]);
  } catch { return []; }
}

async function fetchText(url, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) { lastErr = e; await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
  }
  throw lastErr;
}

async function fetchImageBuffer(url) {
  const id = driveFileId(url);
  const candidates = id
    ? [`https://drive.usercontent.google.com/download?id=${id}&export=download`, `https://drive.google.com/uc?export=download&id=${id}`]
    : [url];
  let lastErr = 'unknown error';
  for (const u of candidates) {
    for (let i = 0; i < 2; i++) {
      try {
        const res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
        if (!res.ok) { lastErr = `HTTP ${res.status}`; continue; }
        const type = (res.headers.get('content-type') || '').toLowerCase();
        if (type.includes('text/html')) { lastErr = 'link is not public ("Anyone with the link" is missing) or not a direct image'; break; }
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 1000) { lastErr = 'file is empty'; continue; }
        return buf;
      } catch (e) { lastErr = String(e.message || e); }
    }
  }
  throw new Error(lastErr);
}

let sharpMod;
async function getSharp() {
  if (!sharpMod) sharpMod = (await import('sharp')).default;
  return sharpMod;
}

/** Crop to 4:5 (no upscaling), cap at 1280x1600, write JPEG. Returns { width, height, srcWidth }. */
async function writeCropped(buf, outPath) {
  const sharp = await getSharp();
  const img = sharp(buf, { failOn: 'none' }).rotate();
  const meta = await sharp(await img.clone().toBuffer()).metadata();
  const w0 = meta.width, h0 = meta.height;
  if (!w0 || !h0) throw new Error('not a readable image');
  const h = Math.floor(Math.min(h0, w0 / 0.8, 1600));
  const w = Math.floor(h * 0.8);
  const out = await img.resize({ width: w, height: h, fit: 'cover', position: 'attention' })
    .jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  if (!DRY) fs.writeFileSync(outPath, out);
  return { width: w, height: h, srcWidth: w0 };
}

// ---------- main ----------
async function main() {
  const catalogUrl = process.env.CATALOG_CSV_URL || readConfigUrl('catalogCsvUrl');
  const stockUrl = process.env.INVENTORY_CSV_URL || readConfigUrl('inventoryCsvUrl');
  if (!catalogUrl || catalogUrl.includes('PASTE')) { log('catalogCsvUrl not set - using committed src/data/products.json'); return; }
  if (!stockUrl) { log('inventoryCsvUrl not set - using committed src/data/products.json'); return; }

  let productsCsv, stockCsv;
  try { [productsCsv, stockCsv] = await Promise.all([fetchText(catalogUrl), fetchText(stockUrl)]); }
  catch (e) { log(`Sheet not reachable (${e.message}) - keeping committed src/data/products.json`); return; }

  const productRows = csvToObjects(productsCsv);
  const stockRows = csvToObjects(stockCsv);
  if (!productRows.length || !stockRows.length) { log('Sheet returned no rows - keeping committed src/data/products.json'); return; }

  const categorySlugs = readCategorySlugs();
  const assetsDir = path.join(ROOT, 'src/assets/products');
  fs.mkdirSync(assetsDir, { recursive: true });

  // group stock rows by id
  const stockById = new Map();
  for (const r of stockRows) {
    const id = (r.id || '').toUpperCase();
    if (!id) continue;
    if (!stockById.has(id)) stockById.set(id, []);
    stockById.get(id).push(r);
  }

  const out = [];
  const seen = new Set();
  const usedFiles = new Set();

  for (const [rowIdx, r] of productRows.entries()) {
    const line = rowIdx + 2;
    const id = (r.id || '').toUpperCase();
    if (!id) { if (Object.values(r).some(Boolean)) warn(`Products row ${line}: id is empty - skipped`); continue; }
    const label = `${id} (row ${line})`;
    if (!/^[A-Z0-9-]+$/.test(id)) { warn(`${label}: id may only contain letters, numbers and "-" - skipped`); continue; }
    if (seen.has(id)) { warn(`${label}: duplicate id - skipped`); continue; }
    seen.add(id);

    const status = (r.status || 'active').toLowerCase();
    if (status === 'hidden') { log(`${id}: hidden - not published`); continue; }
    if (status !== 'active') { warn(`${label}: status must be "active" or "hidden" (found "${r.status}") - skipped`); continue; }
    if (!r.name) { warn(`${label}: name is empty - skipped`); continue; }
    const category = (r.category || '').toLowerCase();
    if (categorySlugs.length && !categorySlugs.includes(category)) {
      warn(`${label}: category "${r.category}" is not one of ${categorySlugs.join(', ')} - skipped`); continue;
    }

    const variants = stockById.get(id) || [];
    const colors = [...new Set(variants.map((v) => v.color).filter(Boolean))];
    const sizes = [...new Set(variants.map((v) => v.size).filter(Boolean))];
    const prices = variants.map((v) => Number(v.price)).filter((n) => Number.isFinite(n) && n > 0);
    if (!variants.length || !colors.length || !sizes.length || !prices.length) {
      warn(`${label}: no valid row in the Stock tab (needs id, color, size, price) - skipped`); continue;
    }
    const price = Math.min(...prices);
    const offers = variants.map((v) => Number(v.offer_price)).filter((n) => Number.isFinite(n) && n > 0 && n < price);
    const product = { id, name: r.name, category, price };
    if (offers.length) product.offerPrice = Math.min(...offers);
    product.colors = colors;
    product.sizes = sizes;

    // ----- images -----
    const sources = [];
    for (let n = 1; n <= MAX_IMAGES; n++) { const v = (r[`image_${n}`] || '').trim(); if (v) sources.push(v); }
    const images = [];
    let imgNo = 0;
    for (const src of sources) {
      if (/^https?:\/\//i.test(src)) {
        if (/drive\.google\.com\/drive\/folders/.test(src)) { warn(`${label}: a folder link was pasted - paste the link of each photo, not the folder. Skipped that photo`); continue; }
        try {
          const buf = await fetchImageBuffer(src);
          const names = [];
          let smallWarned = false;
          for (const c of colors) {
            const name = `${id}-${colorToSlug(c)}-${imgNo + 1}.jpg`;
            const info = await writeCropped(buf, path.join(assetsDir, name));
            if (info.srcWidth < MIN_IMAGE_WIDTH && !smallWarned) { smallWarned = true; warn(`${label}: photo ${imgNo + 1} is small (${info.srcWidth}px wide) - may look blurry`); }
            names.push(name); usedFiles.add(name);
          }
          imgNo++; images.push(...names);
        } catch (e) { warn(`${label}: photo "${src.slice(0, 70)}" skipped - ${e.message}`); }
      } else {
        const file = path.basename(src);
        if (fs.existsSync(path.join(assetsDir, file))) { images.push(file); imgNo++; }
        else warn(`${label}: image file "${file}" not found in src/assets/products - skipped that photo`);
      }
    }
    if (!images.length) { warn(`${label}: no usable photo - product skipped`); continue; }
    product.images = images;

    const desc = (r.description || '').split(/[|\n]/).map((s) => s.trim()).filter(Boolean);
    if (desc.length) product.description = desc;
    const pieces = parseInt(r.pieces, 10);
    product.pieces = Number.isFinite(pieces) && pieces > 0 ? pieces : 1;
    if (r.set_type) product.setType = r.set_type;
    out.push(product);
  }

  if (!out.length) { warn('No valid products found in the Sheet - keeping committed src/data/products.json'); return summary(); }

  // newest rows (bottom of the sheet) appear first on the site
  out.reverse();

  const target = path.join(ROOT, 'src/data/products.json');
  if (DRY) { log(`DRY RUN: would write ${out.length} products`); console.log(JSON.stringify(out, null, 2)); }
  else { fs.writeFileSync(target, JSON.stringify(out, null, 2) + '\n'); log(`Wrote ${out.length} products to src/data/products.json`); }
  summary();
}

function summary() {
  if (warnings.length) console.warn(`[catalog] ${warnings.length} warning(s) - the site was still built; fix these rows in the Sheet and publish again.`);
  else log('No warnings.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.warn(`[catalog] unexpected error (${e.message}) - keeping committed src/data/products.json`); process.exit(0); });
}
