import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_SELECTION, addSelection } from './draft';
import { addSent, withQueued } from './summary';

const insert = vi.fn();
const storedUser = vi.fn();
vi.mock('./supabase', () => ({
  supabase: { from: () => ({ insert }) },
  storedUser: () => storedUser(),
  refreshSession: async () => true,
}));
vi.mock('../../src/lib/supabase', () => ({ supabase: {} }));

const { enqueue, readQueue, sendQueue } = await import('./queue');
const { codeFromRedirect } = await import('./google');

const store: Record<string, unknown> = {};
const alarms = { create: vi.fn(), clear: vi.fn() };
const lock = { request: (_name: string, run: () => unknown) => run() };
const win = (id: string, userId = 'me') => ({ id, userId, text: 'Did it', categoryId: 'cat', ts: Date.now() });

beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key];
  vi.clearAllMocks();
  storedUser.mockResolvedValue({ id: 'me' });
  insert.mockResolvedValue({ error: null });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('navigator', { onLine: true, locks: lock });
  vi.stubGlobal('chrome', {
    alarms,
    storage: {
      local: {
        get: async (key: string) => ({ [key]: store[key] }),
        set: async (values: Record<string, unknown>) => void Object.assign(store, values),
      },
    },
  });
});

describe('addSelection', () => {
  it('collapses whitespace and keeps what was typed', () => {
    expect(addSelection('', '  Closed\n  the ticket ')).toBe('Closed the ticket');
    expect(addSelection('Today: ', 'Closed it')).toBe('Today:\nClosed it');
    expect(addSelection('Typed', '   ')).toBe('Typed');
  });
  it('cuts very long selections', () => {
    const out = addSelection('', 'x'.repeat(2000));
    expect(out).toHaveLength(MAX_SELECTION);
    expect(out.endsWith('…')).toBe(true);
    // an emoji on the cut is dropped or kept whole
    expect(addSelection('', 'x'.repeat(498) + '🎉🎉🎉').isWellFormed()).toBe(true);
  });
});

describe('codeFromRedirect', () => {
  it('reads the code, or the reason there is none', () => {
    expect(codeFromRedirect('https://abc.chromiumapp.org/?code=xyz')).toBe('xyz');
    expect(() => codeFromRedirect('https://abc.chromiumapp.org/?error=x&error_description=Not+allowed')).toThrow('Not allowed');
    expect(() => codeFromRedirect('https://abc.chromiumapp.org/#error=x&error_description=Nope')).toThrow('Nope');
    expect(() => codeFromRedirect('https://abc.chromiumapp.org/')).toThrow('did not finish');
  });
});

describe('queue', () => {
  it('sends a win once, with its own id and time, and stops retrying', async () => {
    const w = win('a');
    await enqueue(w);
    await sendQueue();
    await sendQueue();
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0]).toMatchObject({ id: 'a', user_id: 'me', category_id: 'cat', created_at: new Date(w.ts).toISOString() });
    expect(await readQueue()).toEqual([]);
    expect(alarms.clear).toHaveBeenCalled();
  });
  it('keeps a win the server did not take, and keeps retrying', async () => {
    insert.mockResolvedValue({ error: { code: '', message: 'Failed to fetch' } });
    await enqueue(win('a'));
    await sendQueue();
    expect(await readQueue()).toHaveLength(1);
    expect(alarms.clear).not.toHaveBeenCalled();
  });
  it('treats a win the server already has as sent', async () => {
    insert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key' } });
    await enqueue(win('a'));
    await sendQueue();
    expect(await readQueue()).toEqual([]);
  });
  it('falls back when the category was deleted', async () => {
    insert.mockResolvedValueOnce({ error: { code: '23503', message: 'unknown category' } });
    await enqueue(win('a'));
    await sendQueue();
    expect(insert.mock.calls[1][0]).toMatchObject({ id: 'a', category: 'work' });
    expect(insert.mock.calls[1][0]).not.toHaveProperty('category_id');
    expect(await readQueue()).toEqual([]);
  });
  it("never sends another account's wins, and keeps them", async () => {
    await enqueue(win('a', 'someone-else'));
    await sendQueue();
    expect(insert).not.toHaveBeenCalled();
    expect(await readQueue()).toHaveLength(1);
  });
});

describe('withQueued', () => {
  it('counts waiting wins without counting a sent one twice', () => {
    const now = Date.now();
    const sent = { id: 'a', text: 'A', categoryId: 'c', ts: now };
    const view = withQueued({ times: [now, now - 86400000], today: [sent] }, [sent, { ...sent, id: 'b' }]);
    expect(view.today.map((w) => w.id).sort()).toEqual(['a', 'b']);
    expect(view.numbers?.streak).toBe(2);
  });
  it('counts a waiting win the server already has once', () => {
    const ts = Date.now();
    const view = withQueued({ times: [ts], today: [] }, [{ id: 'a', text: 'A', categoryId: 'c', ts }]);
    expect(view.numbers?.week).toBe(1);
  });
  it('shows no numbers while the history is unknown', () => {
    const view = withQueued(null, [{ id: 'a', text: 'A', categoryId: 'c', ts: Date.now() }]);
    expect(view.numbers).toBeNull();
    expect(view.today).toHaveLength(1);
  });
  it('keeps a win that was just sent, once', () => {
    vi.stubGlobal('localStorage', { setItem: vi.fn() });
    const w = { id: 'a', text: 'A', categoryId: 'c', ts: Date.now() };
    const once = addSent('me', { times: [], today: [] }, [w]);
    expect(once).toEqual({ times: [w.ts], today: [w] });
    expect(addSent('me', once, [w])).toBe(once);
  });
});
