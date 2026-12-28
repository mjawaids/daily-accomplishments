/* Service worker: the right-click menu, Google sign-in, and sending wins the
   popup could not send. It keeps no state of its own. */
import { addSelection, readDraft, writeDraft } from './draft';
import { AUTH_ERROR_KEY, GOOGLE_MESSAGE, signInWithGoogle } from './google';
import { RETRY_ALARM, sendQueue } from './queue';
import { revokeSession } from './supabase';

const MENU_ID = 'dw-log-selection';

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: MENU_ID, title: 'Log "%s" as a win', contexts: ['selection'] });
  // An update can drop the retry alarm; this sends what is waiting or sets it again.
  await sendQueue();
});

/** Opens the popup, or marks the toolbar icon where the browser can't. */
async function showPopup(): Promise<void> {
  try {
    await chrome.action.openPopup();
  } catch {
    await chrome.action.setBadgeBackgroundColor({ color: '#c55f3f' });
    await chrome.action.setBadgeText({ text: '1' });
  }
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== MENU_ID || !info.selectionText) return;
  await writeDraft(addSelection(await readDraft(), info.selectionText));
  await showPopup();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (typeof message?.revoke === 'string') {
    void revokeSession(message.revoke);
    return;
  }
  if (message !== GOOGLE_MESSAGE) return;
  (async () => {
    const signedIn = await signInWithGoogle();
    // Wins kept from before this account last signed out.
    if (signedIn) void sendQueue();
    // The popup usually closed when the Google window opened: bring it back.
    const failed = (await chrome.storage.session.get(AUTH_ERROR_KEY))[AUTH_ERROR_KEY];
    const popups = await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.POPUP] });
    if ((signedIn || failed) && !popups.length) await showPopup();
    sendResponse(signedIn);
  })();
  return true;
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === RETRY_ALARM) void sendQueue();
});

chrome.runtime.onStartup.addListener(() => void sendQueue());
