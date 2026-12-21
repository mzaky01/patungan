export type Kind = 'patungan' | 'iuran';
export type PayStatus = 'belum' | 'menunggu' | 'lunas';
export type PayMethod = 'transfer' | 'tunai';

export interface Payee {
  name: string;
  bank: string;
  number: string;
  holder: string;
  hasQris: boolean;
}

/** Harga per porsi dalam rupiah utuh. */
export interface Item {
  id: string;
  name: string;
  price: number;
  qty: number;
}

/** Biaya tambahan dalam rupiah, sesuai yang tercetak di struk. */
export interface Charges {
  service: number;
  tax: number;
  discount: number;
  delivery: number;
}

export interface SplitOptions {
  mode: 'menu' | 'rata';
  roundTo: 0 | 500 | 1000;
  /** Anggota yang ditraktir, misalnya yang berulang tahun. */
  treated: string[];
}

export interface ItemPick {
  itemId: string;
  qty: number;
}

export interface ProofReading {
  amount: number | null;
  paidAt: string | null;
  bank: string | null;
  reference: string | null;
}

export interface Proof extends ProofReading {
  uploadedAt: string;
  hasImage: boolean;
}

export interface Member {
  id: string;
  name: string;
  isPayee: boolean;
  /** Sudah ada yang memakai nama ini di HP-nya. */
  claimed: boolean;
  picked: boolean;
  picks: ItemPick[];
  status: PayStatus;
  method: PayMethod | null;
  claimedPaidAt: string | null;
  confirmedAt: string | null;
  proof: Proof | null;
  note: string | null;
}

export interface Bill {
  id: string;
  kind: Kind;
  title: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  payee: Payee;
  /** Patungan */
  items: Item[];
  charges: Charges;
  options: SplitOptions;
  /** Iuran: nominal per anggota */
  amount: number;
  dueDate: string | null;
  members: Member[];
}

export interface NewBill {
  kind: Kind;
  title: string;
  note: string;
  payee: Omit<Payee, 'hasQris'>;
  items: Item[];
  charges: Charges;
  options: SplitOptions;
  amount: number;
  dueDate: string | null;
  /** Nama anggota awal, tanpa nama pembuat tagihan. */
  members: string[];
}

export type BillPatch = Partial<
  Pick<NewBill, 'title' | 'note' | 'payee' | 'items' | 'charges' | 'options' | 'amount' | 'dueDate'>
> & {
  addMembers?: string[];
  removeMembers?: string[];
  picks?: { memberId: string; picks: ItemPick[] }[];
};

export interface ScannedReceipt {
  items: { name: string; qty: number; lineTotal: number }[];
  subtotal: number | null;
  service: number | null;
  tax: number | null;
  discount: number | null;
  delivery: number | null;
  rounding: number | null;
  total: number | null;
}

export const LIMITS = {
  title: 60,
  note: 240,
  name: 40,
  members: 60,
  items: 80,
  money: 100_000_000,
  proofBytes: 900_000,
  qrisBytes: 400_000,
} as const;
