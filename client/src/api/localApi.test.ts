import { describe, expect, it } from 'vitest';
import { enterWithName } from '../ui/authScreen';
import { LocalApi, isLocalUser, type KeyValueStore } from './localApi';
import type { SaveData } from '../save/saveData';

function memStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('LocalApi: sunucu yokken bu cihazda oyna', () => {
  it('yeni ad hesap açar, oturum açık kalır, şifre düz metin saklanmaz', async () => {
    const store = memStore();
    const api = new LocalApi(store);
    const { user, created } = await enterWithName(api, 'Doruk', 'gizli-sifre');
    expect(created).toBe(true);
    expect(isLocalUser(user)).toBe(true);
    expect(await api.me()).toMatchObject({ username: 'Doruk', local: true });
    expect(store.data.get('mb-local-accounts')).not.toContain('gizli-sifre');
  });

  it('kayıt yazılır ve geri okunur; çıkıştan sonra doğru şifreyle aynı kayıt gelir', async () => {
    const store = memStore();
    const api = new LocalApi(store);
    await enterWithName(api, 'Doruk', 'gizli-sifre');
    const save = { version: 9, playerName: 'Doruk' } as unknown as SaveData;
    await api.putSave(save);
    await api.logout();
    expect(await api.me()).toBeNull();
    const again = new LocalApi(store);
    const r = await enterWithName(again, 'doruk', 'gizli-sifre');
    expect(r.created).toBe(false);
    expect(await again.getSave()).toEqual(save);
  });

  it('yanlış şifre reddedilir', async () => {
    const api = new LocalApi(memStore());
    await enterWithName(api, 'Doruk', 'gizli-sifre');
    await api.logout();
    await expect(enterWithName(api, 'Doruk', 'baska-sifre')).rejects.toThrow(/şifre/i);
  });
});
