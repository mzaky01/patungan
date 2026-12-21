/**
 * Cloudflare Turnstile memakai skrip resmi dari challenges.cloudflare.com.
 * Kebanyakan pengunjung tidak melihat apa pun. Tantangan baru muncul bila Cloudflare curiga.
 */

interface TurnstileApi {
  render(
    el: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      appearance: 'interaction-only';
      callback: (token: string) => void;
      'error-callback': () => void;
      'timeout-callback': () => void;
    },
  ): string;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let siteKey: Promise<string | null> | null = null;
let script: Promise<TurnstileApi> | null = null;

const getSiteKey = () =>
  (siteKey ??= fetch('/api/config')
    .then((r) => (r.ok ? (r.json() as Promise<{ turnstileSiteKey: string | null }>) : null))
    .then((c) => c?.turnstileSiteKey ?? null)
    .catch(() => null));

const loadScript = () =>
  (script ??= new Promise<TurnstileApi>((resolve, reject) => {
    const el = document.createElement('script');
    el.src = SCRIPT;
    el.async = true;
    el.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile kosong')));
    el.onerror = () => {
      script = null;
      reject(new Error('Turnstile gagal dimuat'));
    };
    document.head.append(el);
  }));

/** Memuat Turnstile lebih awal supaya tidak menunggu saat tombol ditekan. */
export function warmUpHumanCheck() {
  void getSiteKey().then((key) => {
    if (key) loadScript().catch(() => undefined);
  });
}

/**
 * Meminta token sekali pakai untuk satu aksi. Mengembalikan null bila Turnstile belum diaktifkan di server.
 * Kotak tantangan hanya tampil bila Cloudflare meminta interaksi.
 */
export async function humanToken(action: 'buat' | 'masuk' | 'baca'): Promise<string | null> {
  const key = await getSiteKey();
  if (!key) return null;
  const turnstile = await loadScript();
  const box = document.createElement('div');
  box.className = 'human-check';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Verifikasi keamanan');
  document.body.append(box);
  return new Promise<string>((resolve, reject) => {
    let id = '';
    const done = () => {
      if (id) turnstile.remove(id);
      box.remove();
    };
    id = turnstile.render(box, {
      sitekey: key,
      action,
      appearance: 'interaction-only',
      callback: (token) => {
        done();
        resolve(token);
      },
      'error-callback': () => {
        done();
        reject(new Error('Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.'));
      },
      'timeout-callback': () => {
        done();
        reject(new Error('Verifikasi keamanan habis waktu. Coba lagi.'));
      },
    });
  });
}
