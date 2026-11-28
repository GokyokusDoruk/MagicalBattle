import { ApiError, type ApiUser } from './client';
import type { SaveData } from '../save/saveData';

/**
 * Sunucuya ulaşılamadığında "Bu cihazda oyna": hesap ve kayıt tarayıcıda (localStorage) tutulur.
 * Sunucu API'siyle aynı yüzü sunar (giriş, hesap açma, oturum, kayıt), böylece oyunun geri kalanı farkı bilmez.
 * Şifre düz metin saklanmaz (SHA-256 özeti). Kayıt yalnızca bu tarayıcıda durur; başka cihaza geçmez.
 */

/** Tarayıcı deposu (testte bellekte sahtesi verilir) */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface LocalAccount {
  username: string;
  passwordHash: string;
  save: SaveData | null;
}

const ACCOUNTS_KEY = 'mb-local-accounts';
const SESSION_KEY = 'mb-local-session';

export type LocalUser = ApiUser & { local: true };

export function isLocalUser(user: ApiUser): user is LocalUser {
  return (user as Partial<LocalUser>).local === true;
}

async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class LocalApi {
  constructor(private readonly store: KeyValueStore) {}

  /** Tarayıcıda açık bir yerel oturum var mı (sayfa yenilenince doğrudan oyuna girmek için) */
  hasSession(): boolean {
    return this.read(SESSION_KEY) !== null;
  }

  private read(key: string): string | null {
    try {
      return this.store.getItem(key);
    } catch {
      return null;
    }
  }

  private accounts(): Record<string, LocalAccount> {
    try {
      const raw = this.read(ACCOUNTS_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : {};
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, LocalAccount>) : {};
    } catch {
      return {};
    }
  }

  private write(accounts: Record<string, LocalAccount>): void {
    try {
      this.store.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    } catch {
      throw new ApiError(0, 'STORAGE', 'Tarayıcı kayıt yapmaya izin vermiyor (gizli sekme olabilir). Normal bir sekmede tekrar dene.');
    }
  }

  private user(account: LocalAccount): LocalUser {
    return { id: `local:${account.username.toLowerCase()}`, username: account.username, isGuest: true, firstName: null, local: true };
  }

  private current(): LocalAccount | null {
    const key = this.read(SESSION_KEY);
    return key ? (this.accounts()[key] ?? null) : null;
  }

  async me(): Promise<LocalUser | null> {
    const a = this.current();
    return a ? this.user(a) : null;
  }

  async login(username: string, password: string): Promise<LocalUser> {
    const key = username.trim().toLowerCase();
    const a = this.accounts()[key];
    if (!a || a.passwordHash !== (await sha256(password))) throw new ApiError(401, 'BAD_CREDENTIALS', 'Ad ya da şifre hatalı.');
    this.store.setItem(SESSION_KEY, key);
    return this.user(a);
  }

  /** Yeni yerel hesap (sunucudaki "misafir" hesap açmanın karşılığı) */
  async guest(username: string, password: string): Promise<LocalUser> {
    const name = username.trim();
    const key = name.toLowerCase();
    const all = this.accounts();
    if (all[key]) throw new ApiError(409, 'USERNAME_TAKEN', 'Bu ad bu cihazda alınmış.');
    all[key] = { username: name, passwordHash: await sha256(password), save: null };
    this.write(all);
    this.store.setItem(SESSION_KEY, key);
    return this.user(all[key]);
  }

  async logout(): Promise<void> {
    try {
      this.store.removeItem(SESSION_KEY);
    } catch {
      // depo yoksa zaten oturum da yok
    }
  }

  async getSave(): Promise<SaveData | null> {
    return this.current()?.save ?? null;
  }

  async putSave(data: SaveData): Promise<void> {
    const key = this.read(SESSION_KEY);
    const all = this.accounts();
    if (!key || !all[key]) throw new ApiError(401, 'NO_SESSION', 'Oturum kapalı.');
    all[key] = { ...all[key], save: data };
    this.write(all);
  }
}
