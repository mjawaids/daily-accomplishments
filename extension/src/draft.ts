/* The text in the composer, kept so that closing the popup doesn't lose it. The
   right-click menu fills it in too. */
export const DRAFT_KEY = 'dw_draft';
export const MAX_SELECTION = 500;

export async function readDraft(): Promise<string> {
  const value = (await chrome.storage.local.get(DRAFT_KEY))[DRAFT_KEY];
  return typeof value === 'string' ? value : '';
}

export async function writeDraft(text: string): Promise<void> {
  await chrome.storage.local.set({ [DRAFT_KEY]: text });
}

/** The draft after adding text selected on a page: spaces and line breaks
    collapsed, very long selections cut, anything already typed kept. */
export function addSelection(draft: string, selection: string): string {
  let text = selection.replace(/\s+/g, ' ').trim();
  const chars = Array.from(text); // whole characters, so an emoji is never cut in half
  if (chars.length > MAX_SELECTION) text = chars.slice(0, MAX_SELECTION - 1).join('').trimEnd() + '…';
  if (!draft.trim()) return text;
  return text ? `${draft.trimEnd()}\n${text}` : draft;
}
