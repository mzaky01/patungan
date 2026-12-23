import { DurableObject } from 'cloudflare:workers';
import { LIMITS, type Bill, type Member, type NewBill, type PayMethod } from '../src/shared/model';
import {
  cleanNewBill,
  cleanPatch,
  cleanPicks,
  cleanProof,
  cleanScan,
  cleanText,
} from '../src/shared/validate';
import { cleanNewKas, KAS_LIMITS } from '../src/shared/kas';
import { KasStore } from './kas';
import { fail, imageType, json, randomId, readImage, sha256 } from './util';

export { KasStore };

interface Env {
  TAGIHAN: DurableObjectNamespace<Tagihan>;
  KUOTA: DurableObjectNamespace<Kuota>;
  KAS: DurableObjectNamespace<KasStore>;
  AI: Ai;
  RL_BURST: RateLimit;
  RL_WRITE: RateLimit;
  RL_READ: RateLimit;
  STATIC_BASE: string;
  TURNSTILE_SITEKEY?: string;
  TURNSTILE_SECRET?: string;
}

const DAY = 86_400_000;
const PROOF_TTL = 7 * DAY;
const BILL_TTL = 90 * DAY;
// aiSite di bawah jatah gratis Workers AI (10.000 neuron per hari)
const LIMIT = {
  aiPerIp: 15,
  aiSite: 40,
  billsPerIp: 20,
  joinsPerIp: 40,
  photosPerIp: 40,
} as const;
const MAX_JSON_BYTES = 100_000;
const MAX_FORM_BYTES = 1_100_000;

const SCAN_MODELS = [
  '@cf/mistralai/mistral-small-3.1-24b-instruct',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
] as const;

const SCAN_PROMPT = `Baca struk belanja atau restoran di gambar. Balas HANYA JSON valid tanpa teks lain:
{"items":[{"name":string,"qty":integer,"line_total":integer}],"subtotal":integer|null,"service":integer|null,"tax":integer|null,"discount":integer|null,"delivery":integer|null,"rounding":integer|null,"total":integer|null}
Aturan: angka rupiah bulat tanpa pemisah ribuan (25.000 ditulis 25000). line_total adalah harga baris untuk qty itu. Subtotal, pajak, PB1, PPN, servis, biaya layanan, diskon, ongkir, total, tunai, kembali, dan pembayaran bukan item. discount ditulis positif. Isi null bila tidak ada di struk.`;

const PROOF_PROMPT = `Gambar ini bukti transfer atau pembayaran dari aplikasi bank atau dompet digital. Balas HANYA JSON valid tanpa teks lain:
{"amount":integer|null,"paid_at":string|null,"bank":string|null,"reference":string|null}
amount adalah nominal yang dikirim dalam rupiah bulat tanpa pemisah ribuan, tanpa biaya admin. paid_at adalah tanggal dan jam seperti tertulis. bank adalah nama bank atau aplikasi pengirim. reference adalah nomor referensi atau ID transaksi. Isi null bila tidak terlihat.`;

function toDataUrl(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${imageType(bytes)};base64,${btoa(binary)}`;
}

async function askVision(env: Env, prompt: string, bytes: Uint8Array): Promise<unknown> {
  const url = toDataUrl(bytes);
  let lastError: unknown;
  for (const model of SCAN_MODELS) {
    try {
      const result = (await env.AI.run(model, {
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url } },
            ],
          },
        ],
        max_tokens: 1500,
        temperature: 0,
      } as never)) as { response?: unknown };
      if (result?.response) return result.response;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error('Model tidak menjawab');
}

function newMember(name: string, isPayee = false): Member {
  return {
    id: randomId(8),
    name,
    isPayee,
    claimed: isPayee,
    picked: false,
    picks: [],
    status: isPayee ? 'lunas' : 'belum',
    method: null,
    claimedPaidAt: null,
    confirmedAt: null,
    proof: null,
    note: null,
  };
}

export class Tagihan extends DurableObject<Env> {
  private async load(): Promise<Bill | null> {
    return (await this.ctx.storage.get<Bill>('bill')) ?? null;
  }

  private async save(bill: Bill): Promise<Bill> {
    bill.updatedAt = new Date().toISOString();
    await this.ctx.storage.put('bill', bill);
    await this.scheduleCleanup(bill);
    return bill;
  }

  private async scheduleCleanup(bill: Bill) {
    let next = Date.parse(bill.updatedAt) + BILL_TTL;
    for (const m of bill.members) {
      if (m.proof?.hasImage) next = Math.min(next, Date.parse(m.proof.uploadedAt) + PROOF_TTL);
    }
    await this.ctx.storage.setAlarm(next);
  }

  private async isAdmin(key: string | null): Promise<boolean> {
    if (!key) return false;
    const hash = await this.ctx.storage.get<string>('keyHash');
    return hash === (await sha256(key));
  }

  private async isMember(memberId: string, token: string | null): Promise<boolean> {
    if (!token) return false;
    const hash = await this.ctx.storage.get<string>(`token:${memberId}`);
    return hash === (await sha256(token));
  }

  private async dropProofImage(memberId: string) {
    await this.ctx.storage.delete(`proof:${memberId}`);
  }

  async create(id: string, input: NewBill, key: string): Promise<Bill> {
    const now = new Date().toISOString();
    const payee = newMember(input.payee.name, true);
    const bill: Bill = {
      id,
      kind: input.kind,
      title: input.title,
      note: input.note,
      createdAt: now,
      updatedAt: now,
      payee: { ...input.payee, hasQris: false },
      items: input.items,
      charges: input.charges,
      options: input.options,
      amount: input.amount,
      dueDate: input.dueDate,
      members: [
        ...(input.kind === 'patungan' ? [payee] : []),
        ...input.members
          .filter((n) => n.toLowerCase() !== payee.name.toLowerCase() || input.kind === 'iuran')
          .map((n) => newMember(n)),
      ],
    };
    await this.ctx.storage.put('keyHash', await sha256(key));
    return this.save(bill);
  }

  async read(): Promise<Bill | null> {
    return this.load();
  }

  async update(key: string | null, raw: unknown): Promise<Bill | string> {
    if (!(await this.isAdmin(key))) return 'Hanya pembuat tagihan yang bisa mengubah ini.';
    const bill = await this.load();
    if (!bill) return 'Tagihan tidak ditemukan.';
    const patch = cleanPatch(raw, bill.items);
    if (patch.title) bill.title = patch.title;
    if (patch.note !== undefined) bill.note = patch.note;
    if (patch.payee?.name) bill.payee = { ...patch.payee, hasQris: bill.payee.hasQris };
    if (patch.items) {
      bill.items = patch.items;
      for (const m of bill.members) m.picks = cleanPicks(m.picks, bill.items);
    }
    if (patch.charges) bill.charges = patch.charges;
    if (patch.options) bill.options = patch.options;
    if (patch.amount) bill.amount = patch.amount;
    if (patch.dueDate !== undefined) bill.dueDate = patch.dueDate;
    for (const name of patch.addMembers ?? []) {
      if (bill.members.length >= LIMITS.members) break;
      if (!bill.members.some((m) => m.name.toLowerCase() === name.toLowerCase()))
        bill.members.push(newMember(name));
    }
    for (const id of patch.removeMembers ?? []) {
      const member = bill.members.find((m) => m.id === id);
      if (!member || member.isPayee) continue;
      bill.members = bill.members.filter((m) => m.id !== id);
      await this.dropProofImage(id);
      await this.ctx.storage.delete(`token:${id}`);
    }
    for (const { memberId, picks } of patch.picks ?? []) {
      const member = bill.members.find((m) => m.id === memberId);
      if (member) Object.assign(member, { picks, picked: true });
    }
    bill.options.treated = bill.options.treated.filter((id) => bill.members.some((m) => m.id === id));
    return this.save(bill);
  }

  async setQris(key: string | null, bytes: Uint8Array | null): Promise<Bill | string> {
    if (!(await this.isAdmin(key))) return 'Hanya pembuat tagihan yang bisa mengubah ini.';
    const bill = await this.load();
    if (!bill) return 'Tagihan tidak ditemukan.';
    if (bytes) await this.ctx.storage.put('qris', bytes);
    else await this.ctx.storage.delete('qris');
    bill.payee.hasQris = Boolean(bytes);
    return this.save(bill);
  }

  async qris(): Promise<Uint8Array | null> {
    return (await this.ctx.storage.get<Uint8Array>('qris')) ?? null;
  }

  async remove(key: string | null): Promise<boolean> {
    if (!(await this.isAdmin(key))) return false;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    return true;
  }

  async join(
    name: string,
    memberId: string | null,
  ): Promise<{ bill: Bill; memberId: string; token: string } | string> {
    const bill = await this.load();
    if (!bill) return 'Tagihan tidak ditemukan.';
    let member = memberId ? bill.members.find((m) => m.id === memberId) : undefined;
    if (memberId && !member) return 'Nama itu sudah tidak ada di tagihan.';
    if (member?.isPayee) return 'Nama itu milik pembuat tagihan.';
    if (member?.claimed) return 'Nama itu sudah dipakai di HP lain. Minta pembuat tagihan membukanya lagi.';
    if (!member) {
      if (!name) return 'Tulis namamu dulu.';
      if (bill.members.some((m) => m.name.toLowerCase() === name.toLowerCase()))
        return 'Nama itu sudah ada di daftar. Pilih dari daftar, atau tambahkan inisial.';
      if (bill.members.length >= LIMITS.members) return 'Anggota tagihan ini sudah penuh.';
      member = newMember(name);
      bill.members.push(member);
    }
    member.claimed = true;
    const token = randomId(24);
    await this.ctx.storage.put(`token:${member.id}`, await sha256(token));
    await this.save(bill);
    return { bill, memberId: member.id, token };
  }

  async release(key: string | null, memberId: string): Promise<Bill | string> {
    if (!(await this.isAdmin(key))) return 'Hanya pembuat tagihan yang bisa mengubah ini.';
    const bill = await this.load();
    const member = bill?.members.find((m) => m.id === memberId);
    if (!bill || !member) return 'Anggota tidak ditemukan.';
    member.claimed = false;
    await this.ctx.storage.delete(`token:${memberId}`);
    return this.save(bill);
  }

  async setPicks(memberId: string, token: string | null, raw: unknown): Promise<Bill | string> {
    if (!(await this.isMember(memberId, token)))
      return 'Buka lagi link tagihan dari HP yang kamu pakai tadi.';
    const bill = await this.load();
    const member = bill?.members.find((m) => m.id === memberId);
    if (!bill || !member) return 'Anggota tidak ditemukan.';
    if (member.status === 'lunas') return 'Bagianmu sudah lunas, pilihan tidak bisa diubah lagi.';
    member.picks = cleanPicks(raw, bill.items);
    member.picked = true;
    return this.save(bill);
  }

  async claimPaid(
    memberId: string,
    token: string | null,
    method: PayMethod,
    reading: Member['proof'],
    image: Uint8Array | null,
  ): Promise<Bill | string> {
    if (!(await this.isMember(memberId, token)))
      return 'Buka lagi link tagihan dari HP yang kamu pakai tadi.';
    const bill = await this.load();
    const member = bill?.members.find((m) => m.id === memberId);
    if (!bill || !member) return 'Anggota tidak ditemukan.';
    if (member.status === 'lunas') return 'Bagianmu sudah dikonfirmasi lunas.';
    member.status = 'menunggu';
    member.method = method;
    member.claimedPaidAt = new Date().toISOString();
    member.note = null;
    member.proof = reading;
    if (image) await this.ctx.storage.put(`proof:${memberId}`, image);
    else await this.dropProofImage(memberId);
    return this.save(bill);
  }

  async setStatus(key: string | null, memberId: string, raw: unknown): Promise<Bill | string> {
    if (!(await this.isAdmin(key))) return 'Hanya pembuat tagihan yang bisa mengubah ini.';
    const bill = await this.load();
    const member = bill?.members.find((m) => m.id === memberId);
    if (!bill || !member) return 'Anggota tidak ditemukan.';
    const body = (raw ?? {}) as { status?: unknown; method?: unknown; note?: unknown };
    if (body.status === 'lunas') {
      member.status = 'lunas';
      member.method = body.method === 'tunai' ? 'tunai' : (member.method ?? 'transfer');
      member.confirmedAt = new Date().toISOString();
      member.note = null;
    } else if (body.status === 'belum') {
      member.status = 'belum';
      member.confirmedAt = null;
      member.claimedPaidAt = null;
      member.note = cleanText(body.note, 120) || null;
    } else return 'Status tidak dikenal.';
    if (member.proof) member.proof.hasImage = false;
    await this.dropProofImage(memberId);
    return this.save(bill);
  }

  async proofImage(key: string | null, memberId: string): Promise<Uint8Array | null> {
    if (!(await this.isAdmin(key))) return null;
    return (await this.ctx.storage.get<Uint8Array>(`proof:${memberId}`)) ?? null;
  }

  async alarm() {
    const bill = await this.load();
    if (!bill) return this.ctx.storage.deleteAll();
    const now = Date.now();
    if (Date.parse(bill.updatedAt) + BILL_TTL <= now) {
      await this.ctx.storage.deleteAll();
      return;
    }
    for (const m of bill.members) {
      if (m.proof?.hasImage && Date.parse(m.proof.uploadedAt) + PROOF_TTL <= now) {
        m.proof.hasImage = false;
        await this.dropProofImage(m.id);
      }
    }
    await this.ctx.storage.put('bill', bill);
    await this.scheduleCleanup(bill);
  }
}

export class Kuota extends DurableObject<Env> {
  async take(limit: number): Promise<boolean> {
    const used = (await this.ctx.storage.get<number>('used')) ?? 0;
    if (used >= limit) return false;
    await this.ctx.storage.put('used', used + 1);
    if (used === 0) await this.ctx.storage.setAlarm(Date.now() + 2 * DAY);
    return true;
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

const clientIp = (req: Request) => req.headers.get('cf-connecting-ip') ?? 'lokal';
const today = () => new Date().toISOString().slice(0, 10);

async function takeDaily(env: Env, name: string, limit: number): Promise<boolean> {
  return env.KUOTA.get(env.KUOTA.idFromName(`${name}:${today()}`)).take(limit);
}

const takeDailyPerIp = async (req: Request, env: Env, kind: string, limit: number) =>
  takeDaily(env, `${kind}:${await sha256(clientIp(req))}`, limit);

async function takeAiQuota(req: Request, env: Env): Promise<'ok' | 'ip' | 'site'> {
  if (!(await takeDailyPerIp(req, env, 'ai', LIMIT.aiPerIp))) return 'ip';
  if (!(await takeDaily(env, 'ai-situs', LIMIT.aiSite))) return 'site';
  return 'ok';
}

async function isHuman(req: Request, env: Env, action: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITEKEY) return true;
  const token = req.headers.get('x-turnstile');
  if (!token || token.length > 2048) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: clientIp(req) }),
    });
    if (!res.ok) return false;
    const outcome = (await res.json()) as { success?: boolean; action?: string; hostname?: string };
    return (
      outcome.success === true && outcome.action === action && outcome.hostname === new URL(req.url).hostname
    );
  } catch {
    return false;
  }
}

const NOT_HUMAN = 'Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.';
const TOO_FAST = 'Terlalu banyak permintaan dalam waktu singkat. Tunggu sebentar lalu coba lagi.';

const result = (value: object | string) => (typeof value === 'string' ? fail(value, 403) : json(value));

const imageResponse = (bytes: Uint8Array) =>
  new Response(bytes, {
    headers: {
      'content-type': imageType(bytes),
      'cache-control': 'private, max-age=60',
      'x-content-type-options': 'nosniff',
    },
  });

async function kasApi(req: Request, env: Env, path: string[]): Promise<Response> {
  const key = req.headers.get('x-kunci');
  const method = req.method;

  if (path.length === 0 && method === 'POST') {
    if (!(await isHuman(req, env, 'buat'))) return fail(NOT_HUMAN, 403);
    if (!(await takeDailyPerIp(req, env, 'buat', LIMIT.billsPerIp)))
      return fail('Batas membuat dari HP ini sudah tercapai untuk hari ini. Coba lagi besok.', 429);
    const input = cleanNewKas(await req.json().catch(() => null));
    if (typeof input === 'string') return fail(input);
    const id = randomId(10);
    const adminKey = randomId(24);
    const kas = await env.KAS.get(env.KAS.idFromName(id)).create(id, input, adminKey);
    return json({ kas, key: adminKey }, 201);
  }

  const id = path[0] ?? '';
  if (!/^[a-z2-9]{10}$/.test(id)) return fail('Kas tidak ditemukan.', 404);
  const stub = env.KAS.get(env.KAS.idFromName(id));
  const [, part, item] = path;

  if (!part) {
    if (method === 'GET') {
      const kas = await stub.read();
      return kas ? json(kas) : fail('Kas tidak ditemukan atau sudah dihapus.', 404);
    }
    if (method === 'PATCH') return result(await stub.act(key, await req.json().catch(() => null)));
    if (method === 'DELETE')
      return (await stub.remove(key)) ? json({ ok: true }) : fail('Tidak diizinkan.', 403);
  }

  if (part === 'pengeluaran' && method === 'POST') {
    const form = await req.formData();
    const image = await readImage(form, 'foto', KAS_LIMITS.photoBytes);
    if (typeof image === 'string') return fail(image);
    if (image && !(await takeDailyPerIp(req, env, 'foto', LIMIT.photosPerIp)))
      return fail('Batas unggah foto dari HP ini sudah tercapai hari ini. Simpan tanpa foto.', 429);
    const fields = { desc: form.get('ket'), date: form.get('tanggal'), amount: form.get('nominal') };
    return result(await stub.addExpense(key, fields, image));
  }

  if (part === 'foto' && method === 'GET' && /^[a-z2-9]{8}$/.test(item ?? '')) {
    const bytes = await stub.photo(item);
    return bytes ? imageResponse(bytes) : fail('Foto tidak ada.', 404);
  }

  if (part === 'qris') {
    if (method === 'GET') {
      const bytes = await stub.qris();
      return bytes ? imageResponse(bytes) : fail('QRIS belum diunggah.', 404);
    }
    if (method === 'PUT') {
      const image = await readImage(await req.formData(), 'foto', LIMITS.qrisBytes);
      if (typeof image === 'string') return fail(image);
      return result(await stub.setQris(key, image));
    }
    if (method === 'DELETE') return result(await stub.setQris(key, null));
  }

  return fail('Alamat tidak dikenal.', 404);
}

async function api(req: Request, env: Env, path: string[]): Promise<Response> {
  const key = req.headers.get('x-kunci');
  const token = req.headers.get('x-anggota');
  const method = req.method;

  if (path[0] === 'config' && method === 'GET') {
    return json({ turnstileSiteKey: env.TURNSTILE_SECRET ? env.TURNSTILE_SITEKEY || null : null });
  }

  if (path[0] === 'baca-struk' && method === 'POST') {
    if (!(await isHuman(req, env, 'baca'))) return fail(NOT_HUMAN, 403);
    const image = await readImage(await req.formData(), 'foto', LIMITS.proofBytes);
    if (!image) return fail('Foto struk belum dipilih.');
    if (typeof image === 'string') return fail(image);
    const quota = await takeAiQuota(req, env);
    if (quota === 'ip')
      return fail(
        'Batas baca struk otomatis dari HP ini sudah habis untuk hari ini. Coba lagi besok, atau isi manual.',
        429,
      );
    if (quota === 'site')
      return fail(
        'Pembaca struk otomatis sedang penuh untuk hari ini. Coba lagi besok, atau baca di HP saja.',
        429,
      );
    try {
      const scan = cleanScan(await askVision(env, SCAN_PROMPT, image));
      return scan ? json(scan) : fail('Menu di struk belum terbaca. Coba foto lebih dekat dan terang.', 422);
    } catch {
      return fail('Pembaca struk sedang sibuk. Coba lagi sebentar lagi.', 503);
    }
  }

  if (path[0] === 'kas') return kasApi(req, env, path.slice(1));

  if (path[0] !== 'tagihan') return fail('Alamat tidak dikenal.', 404);

  if (path.length === 1 && method === 'POST') {
    if (!(await isHuman(req, env, 'buat'))) return fail(NOT_HUMAN, 403);
    if (!(await takeDailyPerIp(req, env, 'buat', LIMIT.billsPerIp)))
      return fail('Batas membuat tagihan dari HP ini sudah tercapai untuk hari ini. Coba lagi besok.', 429);
    const input = cleanNewBill(await req.json().catch(() => null));
    if (typeof input === 'string') return fail(input);
    const id = randomId(10);
    const adminKey = randomId(24);
    const bill = await env.TAGIHAN.get(env.TAGIHAN.idFromName(id)).create(id, input, adminKey);
    return json({ bill, key: adminKey }, 201);
  }

  const id = path[1] ?? '';
  if (!/^[a-z2-9]{10}$/.test(id)) return fail('Tagihan tidak ditemukan.', 404);
  const stub = env.TAGIHAN.get(env.TAGIHAN.idFromName(id));
  const rest = path.slice(2);

  if (rest.length === 0) {
    if (method === 'GET') {
      const bill = await stub.read();
      return bill ? json(bill) : fail('Tagihan tidak ditemukan atau sudah dihapus.', 404);
    }
    if (method === 'PATCH') return result(await stub.update(key, await req.json().catch(() => null)));
    if (method === 'DELETE')
      return (await stub.remove(key)) ? json({ ok: true }) : fail('Tidak diizinkan.', 403);
  }

  if (rest[0] === 'qris') {
    if (method === 'GET') {
      const bytes = await stub.qris();
      return bytes
        ? new Response(bytes, {
            headers: { 'content-type': imageType(bytes), 'cache-control': 'private, max-age=60' },
          })
        : fail('QRIS belum diunggah.', 404);
    }
    if (method === 'PUT') {
      const image = await readImage(await req.formData(), 'foto', LIMITS.qrisBytes);
      if (typeof image === 'string') return fail(image);
      return result(await stub.setQris(key, image));
    }
    if (method === 'DELETE') return result(await stub.setQris(key, null));
  }

  if (rest[0] === 'anggota') {
    if (rest.length === 1 && method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as { name?: unknown; memberId?: unknown };
      if (typeof body.memberId !== 'string') {
        if (!(await isHuman(req, env, 'masuk'))) return fail(NOT_HUMAN, 403);
        if (!(await takeDailyPerIp(req, env, 'masuk', LIMIT.joinsPerIp)))
          return fail('Terlalu banyak nama baru dari HP ini hari ini. Coba lagi besok.', 429);
      }
      const joined = await stub.join(
        cleanText(body.name, LIMITS.name),
        typeof body.memberId === 'string' ? body.memberId : null,
      );
      return typeof joined === 'string' ? fail(joined, 409) : json(joined);
    }
    const memberId = rest[1] ?? '';
    const action = rest[2];
    if (action === 'pilihan' && method === 'PUT')
      return result(await stub.setPicks(memberId, token, await req.json().catch(() => null)));
    if (action === 'lepas' && method === 'POST') return result(await stub.release(key, memberId));
    if (action === 'status' && method === 'POST')
      return result(await stub.setStatus(key, memberId, await req.json().catch(() => null)));
    if (action === 'bukti' && method === 'GET') {
      const bytes = await stub.proofImage(key, memberId);
      return bytes
        ? new Response(bytes, { headers: { 'content-type': imageType(bytes), 'cache-control': 'no-store' } })
        : fail('Foto bukti sudah dihapus atau tidak ada.', 404);
    }
    if (action === 'bayar' && method === 'POST') {
      const form = await req.formData();
      const payMethod: PayMethod = form.get('cara') === 'tunai' ? 'tunai' : 'transfer';
      const image = await readImage(form, 'foto', LIMITS.proofBytes);
      if (typeof image === 'string') return fail(image);
      let reading: Member['proof'] = null;
      if (image) {
        let read = cleanProof(null);
        if ((await takeAiQuota(req, env)) === 'ok') {
          try {
            read = cleanProof(await askVision(env, PROOF_PROMPT, image));
          } catch {
            // foto tetap disimpan untuk dicek manual oleh pembuat tagihan
          }
        }
        reading = { ...read, uploadedAt: new Date().toISOString(), hasImage: true };
      }
      return result(await stub.claimPaid(memberId, token, payMethod, reading, image));
    }
  }

  return fail('Alamat tidak dikenal.', 404);
}

async function guard(req: Request, env: Env, url: URL): Promise<Response | null> {
  const ip = clientIp(req);
  if (req.method === 'GET' || req.method === 'HEAD') {
    const { success } = await env.RL_READ.limit({ key: ip });
    return success ? null : fail(TOO_FAST, 429);
  }
  const origin = req.headers.get('origin');
  if (origin && origin !== url.origin) return fail('Permintaan dari situs lain ditolak.', 403);
  const size = Number(req.headers.get('content-length') ?? 0);
  const isForm = (req.headers.get('content-type') ?? '').startsWith('multipart/form-data');
  if (size > (isForm ? MAX_FORM_BYTES : MAX_JSON_BYTES)) return fail('Data yang dikirim terlalu besar.', 413);
  const heavy =
    url.pathname.startsWith('/api/baca-struk') ||
    url.pathname.endsWith('/bayar') ||
    url.pathname.endsWith('/pengeluaran');
  const burst = await env.RL_BURST.limit({ key: ip });
  const write = await env.RL_WRITE.limit({ key: ip, delta: heavy ? 5 : 1 });
  return burst.success && write.success ? null : fail(TOO_FAST, 429);
}

const CONTENT_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  webp: 'image/webp',
  ico: 'image/x-icon',
  json: 'application/json',
  woff2: 'font/woff2',
  wasm: 'application/wasm',
  traineddata: 'application/octet-stream',
  gz: 'application/gzip',
  txt: 'text/plain; charset=utf-8',
};

async function serveStatic(req: Request, env: Env, pathname: string): Promise<Response> {
  const path = pathname === '/' || !/\.[a-z0-9]+$/i.test(pathname) ? '/index.html' : pathname;
  const upstream = await fetch(`${env.STATIC_BASE}${path}`, {
    cf: { cacheTtl: 31_536_000, cacheEverything: true },
  });
  if (!upstream.ok) return new Response('Tidak ditemukan', { status: 404 });
  const ext = path.split('.').pop()!.toLowerCase();
  const headers = new Headers({
    'content-type': CONTENT_TYPES[ext] ?? 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'cache-control': path.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=300',
  });
  if (ext === 'html') headers.set('content-security-policy', "frame-ancestors 'none'");
  return new Response(req.method === 'HEAD' ? null : upstream.body, { headers });
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      const blocked = await guard(req, env, url);
      if (blocked) return blocked;
      try {
        return await api(req, env, url.pathname.slice(5).split('/').filter(Boolean));
      } catch {
        return fail('Terjadi kesalahan di server. Coba lagi.', 500);
      }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
    return serveStatic(req, env, url.pathname);
  },
} satisfies ExportedHandler<Env>;
