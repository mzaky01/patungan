import type { Charges, ScannedReceipt } from '../shared/model';

interface ScannedItem {
  name: string;
  qty: number;
  price: number;
}

export interface ParsedText {
  items: ScannedItem[];
  subtotal?: number;
  service?: number;
  tax?: number;
  discount?: number;
  delivery?: number;
  total?: number;
}

type Kind = 'subtotal' | 'service' | 'tax' | 'discount' | 'delivery' | 'total' | 'skip';

const RULES: [Kind, RegExp][] = [
  ['subtotal', /\bsub\s*-?\s*total\b|\bjumlah\s+harga\b/],
  ['service', /\bservi[cs]e?\b|\bservis\b|\bs\.?c\.?\b|\bsrv\b|biaya\s+layanan/],
  ['tax', /\bpajak\b|\bpb\s*1\b|\bpbjt\b|\bppn\b|\btax\b/],
  ['discount', /\bdis[ck]\w*|\bpromo\b|\bpotongan\b|\bvoucher\b|\bhemat\b/],
  ['delivery', /\bongkir\b|ongkos\s+kirim|\bdelivery\b|biaya\s+(?:pengiriman|antar)/],
  ['total', /\btotal\b|\bgrand\b|\bjumlah\b|\btagihan\b/],
  [
    'skip',
    /\btunai\b|\bcash\b|\bkembali\w*|\bchange\b|\bbayar\b|\bpayment\b|\bqris\b|\bdebit\b|\bkredit\b|\bcard\b|\bovo\b|\bgopay\b|\bdana\b|\bshopeepay\b|\bsaldo\b|\bpembulatan\b|\brounding\b|\bnpwp\b|\btelp?\b|\bkasir\b|\bcashier\b|\bmeja\b|\btable\b|\btanggal\b|\bdate\b|\bwaktu\b|\bjam\b|\bno\b\.?\s*(?:nota|struk|bill|order)|\bterima\s*kasih\b|\bthank/,
  ],
];

const AMOUNT = /-?\(?(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?\)?|-?\(?(?:rp\.?\s*)?\d{3,7}\)?/gi;

const DIGIT_LOOKALIKES: Record<string, string> = { o: '0', O: '0', l: '1', I: '1', '|': '1', S: '5' };

/** Membetulkan huruf yang sering terbaca sebagai angka oleh OCR, hanya pada kata yang berupa angka. */
const fixDigits = (line: string): string =>
  line.replace(/[\dOolI|S.,]{3,}/g, (token) =>
    /\d/.test(token) ? token.replace(/[OolI|S]/g, (c) => DIGIT_LOOKALIKES[c]) : token,
  );

export function parseAmount(raw: string): number {
  let s = raw
    .toLowerCase()
    .replace(/rp\.?/, '')
    .replace(/[()\s-]/g, '');
  s = s.replace(/[.,]\d{2}$/, (m) => (/[.,]\d{3}/.test(s) ? '' : m));
  const digits = s.replace(/[.,]/g, '');
  return digits ? Number(digits) : 0;
}

const classify = (text: string): Kind | null => {
  const lower = text.toLowerCase();
  for (const [kind, re] of RULES) if (re.test(lower)) return kind;
  return null;
};

const QTY_PREFIX = /^\s*(\d{1,2})\s*(?:x|×|pcs|porsi)?\s+(?=\D)/i;
const QTY_INLINE = /(?:^|\s)(\d{1,2})\s*(?:x|×|@)\s*/i;
const QTY_SUFFIX = /\s(?:x|×)\s*(\d{1,2})\b/i;

const cleanName = (text: string): string =>
  text
    .replace(AMOUNT, ' ')
    .replace(/\b\d{1,2}\s*(?:x\b|×|@|pcs\b|porsi\b)|(?:\bx|×)\s*\d{1,2}\b/gi, ' ')
    .replace(/^\s*\d{1,2}\s+(?=\D)/, ' ')
    .replace(/[^\p{L}\p{N}&'+/().\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.\-()]+|[\s.\-(]+$/g, '')
    .trim();

const hasLetters = (text: string) => (text.match(/\p{L}/gu) ?? []).length >= 2;

export function parseReceipt(text: string): ParsedText {
  const result: ParsedText = { items: [] };
  let pendingName = '';

  for (const rawLine of text.split(/\r?\n/)) {
    const line = fixDigits(rawLine.trim());
    if (!line) continue;

    const amounts = [...line.matchAll(AMOUNT)].map((m) => parseAmount(m[0])).filter((n) => n >= 100);
    const kind = classify(line);

    if (amounts.length === 0) {
      pendingName = kind || !hasLetters(line) ? '' : cleanName(line);
      continue;
    }

    const value = amounts[amounts.length - 1];

    if (kind && kind !== 'skip') {
      if (kind === 'total') result.total ??= value;
      else if (result[kind] === undefined) result[kind] = value;
      pendingName = '';
      continue;
    }
    if (kind === 'skip' || result.total !== undefined) {
      pendingName = '';
      continue;
    }

    let name = cleanName(line);
    if (!hasLetters(name)) {
      if (!pendingName) continue;
      name = pendingName;
    }
    pendingName = '';

    const qtyMatch = line.match(QTY_INLINE) ?? line.match(QTY_SUFFIX) ?? line.match(QTY_PREFIX);
    let qty = qtyMatch ? Number(qtyMatch[1]) : 1;
    if (!(qty >= 1 && qty <= 50)) qty = 1;

    let price = qty > 1 ? Math.round(value / qty) : value;
    if (amounts.length >= 2 && qty > 1 && amounts[amounts.length - 2] * qty === value) {
      price = amounts[amounts.length - 2];
    }

    result.items.push({ name, qty, price });
  }

  return result;
}

/** Mengubah hasil pengurai teks (pembaca di HP) ke bentuk yang sama dengan hasil AI. */
export const fromParsed = (p: ParsedText): ScannedReceipt => ({
  items: p.items.map((i) => ({ name: i.name, qty: i.qty, lineTotal: i.price * i.qty })),
  subtotal: p.subtotal ?? null,
  service: p.service ?? null,
  tax: p.tax ?? null,
  discount: p.discount ?? null,
  delivery: p.delivery ?? null,
  rounding: null,
  total: p.total ?? null,
});

export const scanItemsTotal = (items: ScannedReceipt['items']) =>
  items.reduce((sum, i) => sum + i.lineTotal, 0);

/** Biaya tambahan dari struk. Pembulatan kasir ikut dihitung supaya total sama dengan struk. */
export function chargesFromScan(scan: ScannedReceipt): Charges {
  const rounding = scan.rounding ?? 0;
  return {
    service: (scan.service ?? 0) + Math.max(0, rounding),
    tax: scan.tax ?? 0,
    discount: (scan.discount ?? 0) + Math.max(0, -rounding),
    delivery: scan.delivery ?? 0,
  };
}

export interface ReceiptCheck {
  itemsSum: number;
  /** null bila struk tidak mencetak subtotal. */
  subtotalOk: boolean | null;
  computedTotal: number;
  totalOk: boolean | null;
}

const TOLERANCE = 100;

/** Mencocokkan hasil bacaan dengan subtotal dan total yang tercetak di struk. */
export function checkReceipt(items: ScannedReceipt['items'], scan: ScannedReceipt): ReceiptCheck {
  const itemsSum = scanItemsTotal(items);
  const c = chargesFromScan(scan);
  const computedTotal = itemsSum + c.service + c.tax - c.discount + c.delivery;
  return {
    itemsSum,
    subtotalOk: scan.subtotal === null ? null : Math.abs(scan.subtotal - itemsSum) <= TOLERANCE,
    computedTotal,
    totalOk: scan.total === null ? null : Math.abs(scan.total - computedTotal) <= TOLERANCE,
  };
}
