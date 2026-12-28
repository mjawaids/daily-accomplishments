/* The toolbar popup: sign in, then log a win in one step. */
/* eslint-disable react-refresh/only-export-components -- an entry file, never hot-reloaded */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/dailywins.css';
import './popup.css';
import { CatGlyph, GoogleG, Icon, Logo } from '../../src/components/dw/icons';
import type { IconName } from '../../src/components/dw/icons';
import { IS_MAC } from '../../src/components/dw/keys';
import { useResolvedTheme } from '../../src/components/dw/useDevice';
import {
  DEFAULT_CATEGORIES,
  catColorVar,
  ensureCategories,
  readCachedCategories,
  resolveCategory,
  writeCachedCategories,
} from '../../src/lib/categories';
import type { Category } from '../../src/lib/categories';
import { IBEXOFT_PRIVACY_PATH, ibexoftUrl, jawaidUrl } from '../../src/lib/links';
import { loadPlan } from '../../src/lib/plan';
import { timeLabel } from '../../src/lib/winsData';
import { readDraft, writeDraft } from './draft';
import { AUTH_ERROR_KEY, GOOGLE_MESSAGE } from './google';
import { GET_PRO_URL, OPEN_APP_URL, SIGN_UP_URL } from './links';
import { QUEUE_KEY, enqueue, readQueue, sendQueue } from './queue';
import type { QueuedWin } from './queue';
import { cacheSummary, fetchSummary, readCachedSummary, withQueued } from './summary';
import type { Summary } from './summary';
import { SESSION_KEY, forgetSession, refreshSession, storedUser, supabase } from './supabase';

interface Note {
  text: string;
  icon: IconName;
  error?: boolean;
}

const LAST_CATEGORY_KEY = 'dw_last_category';
const DRAFT_OWNER_KEY = 'dw_draft_owner';
/** How long saving waits for the server before saying the win is kept here. */
const SEND_WAIT_MS = 4000;

const LOGGED: Note = { text: 'Win logged. Nice work!', icon: 'check' };
const KEPT: Note = { text: 'Saved on this device. It will sync later.', icon: 'sync' };

/** Now, or the same time of day yesterday (which isn't always 24 hours ago). */
function winTime(yesterday: boolean): number {
  const d = new Date();
  if (yesterday) d.setDate(d.getDate() - 1);
  return d.getTime();
}

/** Announced to screen readers: errors at once, the rest politely. */
function NoteLine({ note }: { note: Note | null }) {
  return (
    <div className={'dw-ext-note' + (note?.error ? ' error' : '')} role={note?.error ? 'alert' : 'status'}>
      {note && (
        <>
          <Icon name={note.icon} size={17} sw={2.4} />
          <span>{note.text}</span>
        </>
      )}
    </div>
  );
}

/** The reason Google sign-in failed, once. */
async function takeAuthError(): Promise<string> {
  const stored = (await chrome.storage.session.get(AUTH_ERROR_KEY))[AUTH_ERROR_KEY];
  await chrome.storage.session.remove(AUTH_ERROR_KEY);
  return typeof stored === 'string' ? stored : '';
}

function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // Google sign-in runs while this popup is closed; its error waits here.
    void (async () => setError(await takeAuthError()))();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) setError(navigator.onLine ? err.message : "You're offline. Connect to the internet to sign in.");
    else onSignedIn();
  };

  const google = async () => {
    setError('');
    setBusy(true);
    try {
      await chrome.runtime.sendMessage(GOOGLE_MESSAGE);
      setError(await takeAuthError());
    } finally {
      setBusy(false);
    }
  };

  return (
    <main>
      <div className="dw-ext-head">
        <Logo size={30} fontSize={20} />
      </div>
      <div className="dw-ext-intro">
        <h1 className="dw-display">Log wins as they happen</h1>
        <p>Sign in to save what you got done from any page.</p>
      </div>
      <button type="button" className="dw-oauth" onClick={google} disabled={busy}>
        <GoogleG />
        Continue with Google
      </button>
      <div className="dw-divider">or</div>
      <form onSubmit={submit}>
        <div className="dw-field">
          <label htmlFor="email">Email</label>
          <div className="dw-inputrow">
            <Icon name="mail" size={18} />
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <div className="dw-field">
          <label htmlFor="password">Password</label>
          <div className="dw-inputrow">
            <Icon name="lock" size={18} />
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>
        <button type="submit" className="dw-btn block" disabled={busy}>
          {busy ? 'Please wait…' : 'Sign in'}
        </button>
        <NoteLine note={error ? { text: error, icon: 'alert', error: true } : null} />
      </form>
      <p className="dw-ext-signup">
        New to DailyWins?{' '}
        <a className="dw-inline-link" href={SIGN_UP_URL} target="_blank" rel="noopener">
          Create a free account
        </a>
        <br />
        <a className="dw-inline-link" href={ibexoftUrl(IBEXOFT_PRIVACY_PATH, 'legal', 'browser-extension')} target="_blank" rel="noopener">
          Privacy Policy
        </a>
      </p>
    </main>
  );
}

function Composer({ userId, onSignOut }: { userId: string; onSignOut: () => void }) {
  const [text, setText] = useState('');
  const [yesterday, setYesterday] = useState(false);
  const [categories, setCategories] = useState<Category[]>(() => readCachedCategories(userId) || DEFAULT_CATEGORIES);
  const [picked, setPicked] = useState(() => localStorage.getItem(LAST_CATEGORY_KEY) || '');
  const [summary, setSummary] = useState<Summary | null>(() => readCachedSummary(userId));
  const [loadFailed, setLoadFailed] = useState(false);
  const [queued, setQueued] = useState<QueuedWin[]>([]);
  /** Wins sent while the popup is open: listed until the server's answer has them. */
  const [justSent, setJustSent] = useState<QueuedWin[]>([]);
  const [free, setFree] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [leaving, setLeaving] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const refreshQueue = useCallback(async () => {
    setQueued((await readQueue()).filter((w) => w.userId === userId));
  }, [userId]);

  const latestLoad = useRef(0);
  const reload = useCallback(async () => {
    const load = ++latestLoad.current;
    try {
      const next = await fetchSummary(userId);
      // An answer asked for before the last win was sent doesn't have that win.
      if (load !== latestLoad.current) return;
      setSummary(cacheSummary(userId, next));
      setLoadFailed(false);
    } catch {
      if (load === latestLoad.current) setLoadFailed(true);
    }
  }, [userId]);

  useEffect(() => {
    const onStorage = (changes: Record<string, chrome.storage.StorageChange>) => {
      const change = changes[QUEUE_KEY];
      if (!change) return;
      const now = (change.newValue ?? []) as QueuedWin[];
      const sent = ((change.oldValue ?? []) as QueuedWin[]).filter((w) => w.userId === userId && !now.some((q) => q.id === w.id));
      if (sent.length) {
        setJustSent((wins) => [...wins, ...sent]);
        // The service worker got it through while the popup was open.
        setNote((n) => (n === KEPT ? LOGGED : n));
        void reload();
      }
      setQueued(now.filter((w) => w.userId === userId));
    };
    chrome.storage.local.onChanged.addListener(onStorage);
    const load = async () => {
      if (!navigator.onLine || !(await refreshSession())) {
        setLoadFailed(true);
        return;
      }
      // Not waited for: a stalled send must not hold up what the popup shows.
      void sendQueue();
      await Promise.all([
        reload(),
        (async () => {
          const loaded = await ensureCategories(userId);
          if (!loaded?.length) return;
          setCategories(loaded);
          writeCachedCategories(userId, loaded);
        })(),
        (async () => setFree((await loadPlan(userId))?.plan === 'free'))(),
      ]);
    };
    const onOnline = () => void load();
    window.addEventListener('online', onOnline);
    void (async () => {
      // Text left by an account whose session ended is not for the next one.
      const owner = localStorage.getItem(DRAFT_OWNER_KEY);
      if (owner && owner !== userId) await writeDraft('');
      localStorage.setItem(DRAFT_OWNER_KEY, userId);
      const draft = await readDraft();
      // Anything typed while the draft loaded wins over it.
      setText((typed) => typed || draft);
      await refreshQueue();
      await load();
    })();
    return () => {
      window.removeEventListener('online', onOnline);
      chrome.storage.local.onChanged.removeListener(onStorage);
    };
  }, [userId, reload, refreshQueue]);

  useEffect(() => {
    const el = textarea.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const view = useMemo(() => withQueued(summary, [...queued, ...justSent]), [summary, queued, justSent]);

  const resolved = picked ? resolveCategory(categories, picked).id : '';
  const category = categories.some((c) => c.id === resolved) ? resolved : categories[0].id;

  const change = (value: string) => {
    setText(value);
    setNote(null);
    void writeDraft(value);
  };

  const signOut = () => {
    if (!queued.length || leaving) {
      onSignOut();
      return;
    }
    setLeaving(true);
    const wins = queued.length === 1 ? "1 win hasn't" : `${queued.length} wins haven't`;
    setNote({ text: `${wins} synced yet, and will wait here until you sign in again.`, icon: 'alert', error: true });
  };

  const save = async () => {
    const trimmed = text.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    const win: QueuedWin = {
      id: crypto.randomUUID(),
      userId,
      text: trimmed,
      categoryId: category,
      ts: winTime(yesterday),
    };
    try {
      await enqueue(win);
    } catch (err) {
      console.error('Could not save the win:', err);
      setNote({ text: "Couldn't save your win. Please try again.", icon: 'alert', error: true });
      setSaving(false);
      return;
    }
    // Safe on this device from here on, even if the popup closes.
    setText('');
    setYesterday(false);
    localStorage.setItem(LAST_CATEGORY_KEY, category);
    await writeDraft('');
    await Promise.race([sendQueue(), new Promise((done) => setTimeout(done, SEND_WAIT_MS))]);
    const sent = !(await readQueue()).some((w) => w.id === win.id);
    setNote(sent ? LOGGED : KEPT);
    setSaving(false);
    textarea.current?.focus();
  };

  return (
    <main>
      <h1 className="dw-sr-only">Log a win</h1>
      <div className="dw-ext-head">
        <Logo size={30} fontSize={20} />
        {view.numbers && view.numbers.streak > 0 && (
          <span className="dw-streak">
            <Icon name="flame" size={16} sw={2.2} />
            <span>
              <span className="n">{view.numbers.streak}</span> day streak
            </span>
          </span>
        )}
      </div>

      <form
        className="dw-composer open"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="row1">
          <textarea
            ref={textarea}
            autoFocus
            rows={2}
            value={text}
            placeholder="What did you get done today?"
            aria-label="What did you get done?"
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void save();
            }}
          />
        </div>
        <div className="tools">
          <div className="dw-catpick" role="group" aria-label="Category">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                className={'dw-chip selectable sm' + (c.id === category ? ' active' : '')}
                style={catColorVar(c)}
                aria-pressed={c.id === category}
                onClick={() => setPicked(c.id)}
              >
                <CatGlyph cat={c} size={17} />
                {c.name}
              </button>
            ))}
          </div>
          <div className="dw-ext-save">
            <div className="dw-segment" role="group" aria-label="Day">
              <button type="button" className={yesterday ? '' : 'active'} aria-pressed={!yesterday} onClick={() => setYesterday(false)}>
                Today
              </button>
              <button type="button" className={yesterday ? 'active' : ''} aria-pressed={yesterday} onClick={() => setYesterday(true)}>
                Yesterday
              </button>
            </div>
            <button
              type="submit"
              className="dw-btn"
              disabled={!text.trim() || saving}
              title={IS_MAC ? '⌘ + Enter' : 'Ctrl + Enter'}
              aria-keyshortcuts={IS_MAC ? 'Meta+Enter' : 'Control+Enter'}
            >
              <Icon name="check" size={16} sw={2.6} />
              {saving ? 'Saving…' : 'Log win'}
            </button>
          </div>
        </div>
      </form>
      <NoteLine note={note} />

      <section className="dw-ext-today" aria-busy={!summary && !loadFailed}>
        <h2>
          <span>Today</span>
          {view.numbers && <span>{view.numbers.week === 1 ? '1 win this week' : `${view.numbers.week} wins this week`}</span>}
        </h2>
        {view.today.length > 0 && (
          <ul tabIndex={0} aria-label="Today's wins">
            {view.today.map((w) => (
              <li key={w.id}>
                <CatGlyph cat={resolveCategory(categories, w.categoryId)} size={20} />
                <span className="text">{w.text}</span>
                <span className="time">{queued.some((q) => q.id === w.id) ? 'Waiting to sync' : timeLabel(w.ts)}</span>
              </li>
            ))}
          </ul>
        )}
        {!summary && (
          <p>{loadFailed ? "Couldn't load your earlier wins. New ones are kept and will sync later." : 'Loading your wins…'}</p>
        )}
        {summary && loadFailed && <p>Couldn't refresh. These numbers are from last time.</p>}
        {summary && !view.today.length && <p>Your first win of the day goes here.</p>}
      </section>

      {free && (
        <a className="dw-ext-pro" href={GET_PRO_URL} target="_blank" rel="noopener">
          <Icon name="star" size={17} sw={2.2} />
          <span>See every win you've ever logged</span>
          <b>Get Pro</b>
        </a>
      )}

      <div className="dw-ext-foot">
        <a className="dw-linkbtn" href={OPEN_APP_URL} target="_blank" rel="noopener">
          Open DailyWins
          <Icon name="external" size={15} sw={2.2} />
        </a>
        <button type="button" className="dw-linkbtn" onClick={signOut}>
          {leaving && queued.length ? 'Sign out anyway' : 'Sign out'}
        </button>
      </div>
      <div className="dw-credit">
        <span className="dw-credit-part">
          Developed<span aria-hidden="true"> with ❤️</span> by{' '}
          <a href={jawaidUrl('browser-extension')} target="_blank" rel="noopener">
            Jawaid
          </a>
        </span>{' '}
        ·{' '}
        <span className="dw-credit-part">
          Powered<span aria-hidden="true"> 🚀</span> by{' '}
          <a href={ibexoftUrl('/', 'credit', 'browser-extension')} target="_blank" rel="noopener">
            Ibexoft
          </a>
        </span>
      </div>
    </main>
  );
}

function Popup() {
  const theme = useResolvedTheme('sync');
  /** undefined until storage has been read. */
  const [userId, setUserId] = useState<string | null | undefined>(undefined);

  const readUser = useCallback(async () => setUserId((await storedUser())?.id ?? null), []);

  useEffect(() => {
    void chrome.action.setBadgeText({ text: '' });
    void readUser();
    // Signed in by the service worker, or signed out because the session ended.
    const onStorage = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes[SESSION_KEY]) void readUser();
    };
    chrome.storage.local.onChanged.addListener(onStorage);
    return () => chrome.storage.local.onChanged.removeListener(onStorage);
  }, [readUser]);

  const leave = async () => {
    const token = await forgetSession();
    await writeDraft('');
    if (token) await chrome.runtime.sendMessage({ revoke: token });
    localStorage.clear();
    // Drops requests still under way, which would store this account's wins again.
    window.location.reload();
  };

  return (
    <div className="dw-app dw-ext" data-device="popup" data-theme={theme} data-accent="sunrise" data-font="bricolage">
      {userId === null && <SignIn onSignedIn={readUser} />}
      {userId && <Composer key={userId} userId={userId} onSignOut={() => void leave()} />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Popup />);
