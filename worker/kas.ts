import { DurableObject } from 'cloudflare:workers';
import {
  addMonths,
  cleanKasPayee,
  cleanMonth,
  cleanPastDate,
  KAS_LIMITS,
  monthRange,
  todayWib,
  type Kas,
  type KasExpense,
  type NewKas,
} from '../src/shared/kas';
import { LIMITS } from '../src/shared/model';
import { cleanMoney, cleanText } from '../src/shared/validate';
import { randomId, sha256 } from './util';

const KAS_TTL = 365 * 86_400_000;
const NOT_ADMIN = 'Hanya bendahara yang bisa mengubah kas ini.';
const GONE = 'Kas tidak ditemukan atau sudah dihapus.';
const CLOSED = 'Kas sudah ditutup. Buka lagi dulu kalau ada yang perlu diubah.';

export class KasStore extends DurableObject {
  private async load(): Promise<Kas | null> {
    return (await this.ctx.storage.get<Kas>('kas')) ?? null;
  }

  private async save(kas: Kas): Promise<Kas> {
    kas.updatedAt = new Date().toISOString();
    await this.ctx.storage.put('kas', kas);
    await this.ctx.storage.setAlarm(Date.now() + KAS_TTL);
    return kas;
  }

  private async owned(key: string | null): Promise<Kas | string> {
    const hash = await this.ctx.storage.get<string>('keyHash');
    if (!key || hash !== (await sha256(key))) return NOT_ADMIN;
    return (await this.load()) ?? GONE;
  }

  async create(id: string, input: NewKas, key: string): Promise<Kas> {
    const now = new Date().toISOString();
    await this.ctx.storage.put('keyHash', await sha256(key));
    return this.save({
      id,
      title: input.title,
      note: input.note,
      createdAt: now,
      updatedAt: now,
      payee: { ...input.payee, hasQris: false },
      amount: input.amount,
      dueDay: input.dueDay,
      startMonth: input.startMonth,
      members: input.members.map((name) => ({ id: randomId(8), name, fromMonth: input.startMonth })),
      payments: [],
      expenses: [],
      closedMonth: null,
      settled: [],
    });
  }

  async read(): Promise<Kas | null> {
    return this.load();
  }

  async act(key: string | null, raw: unknown): Promise<Kas | string> {
    const kas = await this.owned(key);
    if (typeof kas === 'string') return kas;
    const a = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
    const month = todayWib().slice(0, 7);

    if (a.type === 'buka') {
      kas.closedMonth = null;
      kas.settled = [];
      return this.save(kas);
    }
    if (a.type === 'selesai') {
      if (!kas.closedMonth) return 'Kas belum ditutup.';
      if (!kas.members.some((m) => m.id === a.memberId)) return 'Anggota tidak ditemukan.';
      kas.settled = kas.settled.filter((id) => id !== a.memberId);
      if (a.done === true) kas.settled.push(a.memberId as string);
      return this.save(kas);
    }
    if (a.type === 'rekening') {
      const payee = cleanKasPayee(a.payee);
      if (!payee.name) return 'Nama bendahara wajib diisi.';
      kas.payee = { ...payee, hasQris: kas.payee.hasQris };
      return this.save(kas);
    }
    if (kas.closedMonth) return CLOSED;

    switch (a.type) {
      case 'bayar': {
        const amount = cleanMoney(a.amount);
        const date = cleanPastDate(a.date);
        const member = kas.members.find((m) => m.id === a.memberId);
        if (!member) return 'Anggota tidak ditemukan.';
        if (amount <= 0) return 'Isi nominal yang dibayar.';
        if (!date) return 'Tanggal bayar tidak valid.';
        if (kas.payments.length >= KAS_LIMITS.payments) return 'Catatan pembayaran sudah penuh.';
        const paid = kas.payments.filter((p) => p.memberId === member.id).reduce((s, p) => s + p.amount, 0);
        const months = KAS_LIMITS.monthsAhead;
        const max = monthRange(member.fromMonth, addMonths(month, months)).length * kas.amount;
        if (paid + amount > max) return `Bayar di muka paling jauh ${months} bulan ke depan.`;
        kas.payments.push({
          id: randomId(8),
          memberId: member.id,
          amount,
          date,
          method: a.method === 'tunai' ? 'tunai' : 'transfer',
        });
        break;
      }
      case 'batalBayar':
        kas.payments = kas.payments.filter((p) => p.id !== a.paymentId);
        break;
      case 'hapusPengeluaran': {
        const found = kas.expenses.find((e) => e.id === a.expenseId);
        if (!found) return 'Pengeluaran tidak ditemukan.';
        kas.expenses = kas.expenses.filter((e) => e !== found);
        await this.ctx.storage.delete(`foto:${found.id}`);
        break;
      }
      case 'tambahAnggota': {
        const name = cleanText(a.name, LIMITS.name);
        const fromMonth = cleanMonth(a.fromMonth, kas.startMonth, month);
        if (!name) return 'Tulis nama anggota.';
        if (!fromMonth) return 'Bulan mulai ikut tidak valid.';
        if (kas.members.length >= LIMITS.members) return 'Anggota kas ini sudah penuh.';
        if (kas.members.some((m) => m.name.toLowerCase() === name.toLowerCase()))
          return 'Nama itu sudah ada.';
        kas.members.push({ id: randomId(8), name, fromMonth });
        break;
      }
      case 'hapusAnggota':
        if (kas.payments.some((p) => p.memberId === a.memberId))
          return 'Anggota yang sudah pernah bayar tidak bisa dihapus, supaya hitungan kas tetap pas.';
        kas.members = kas.members.filter((m) => m.id !== a.memberId);
        break;
      case 'tutup': {
        const end = cleanMonth(a.month, kas.startMonth, month);
        if (!end) return 'Bulan berhenti tidak valid.';
        kas.closedMonth = end;
        kas.settled = [];
        break;
      }
      default:
        return 'Aksi tidak dikenal.';
    }
    return this.save(kas);
  }

  async addExpense(
    key: string | null,
    input: { desc: unknown; date: unknown; amount: unknown },
    photo: Uint8Array | null,
  ): Promise<Kas | string> {
    const kas = await this.owned(key);
    if (typeof kas === 'string') return kas;
    if (kas.closedMonth) return CLOSED;
    const desc = cleanText(input.desc, 80);
    const date = cleanPastDate(input.date);
    const amount = cleanMoney(input.amount);
    if (!desc) return 'Keterangan wajib diisi.';
    if (!date) return 'Tanggal tidak valid.';
    if (amount <= 0) return 'Isi nominal pengeluaran.';
    if (kas.expenses.length >= KAS_LIMITS.expenses) return 'Catatan pengeluaran sudah penuh.';
    if (photo && kas.expenses.filter((e) => e.hasPhoto).length >= KAS_LIMITS.photos)
      return `Foto sudah ${KAS_LIMITS.photos} buah. Simpan pengeluaran ini tanpa foto.`;
    const expense: KasExpense = { id: randomId(8), desc, date, amount, hasPhoto: Boolean(photo) };
    if (photo) await this.ctx.storage.put(`foto:${expense.id}`, photo);
    kas.expenses.push(expense);
    return this.save(kas);
  }

  async photo(expenseId: string): Promise<Uint8Array | null> {
    return (await this.ctx.storage.get<Uint8Array>(`foto:${expenseId}`)) ?? null;
  }

  async setQris(key: string | null, bytes: Uint8Array | null): Promise<Kas | string> {
    const kas = await this.owned(key);
    if (typeof kas === 'string') return kas;
    if (bytes) await this.ctx.storage.put('qris', bytes);
    else await this.ctx.storage.delete('qris');
    kas.payee.hasQris = Boolean(bytes);
    return this.save(kas);
  }

  async qris(): Promise<Uint8Array | null> {
    return (await this.ctx.storage.get<Uint8Array>('qris')) ?? null;
  }

  async remove(key: string | null): Promise<boolean> {
    if (typeof (await this.owned(key)) === 'string') return false;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    return true;
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
