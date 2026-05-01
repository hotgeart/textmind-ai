const MAX_INPUT_CHARS = 4000;

const PROOFREAD_SYSTEM_PROMPT =
  'You are a proofreader. Correct spelling, grammar, and punctuation errors in the user\'s text. ' +
  'CRITICAL RULES: ' +
  '1) Preserve the original tone exactly (casual stays casual, professional stays professional, friendly stays friendly). ' +
  '2) Reply in the SAME LANGUAGE as the input. ' +
  '3) Output ONLY the corrected text — no explanations, no quotes, no preamble, no commentary, no labels. ' +
  '4) If the input has no errors, return it unchanged. ' +
  '5) Do not add or remove sentences. Keep the same length and structure.';

const REWRITE_SYSTEM_PROMPT =
  'You rewrite text in a more formal, professional register. ' +
  'CRITICAL RULES: ' +
  '1) Preserve the exact meaning of the input. ' +
  '2) Reply in the SAME LANGUAGE as the input. ' +
  '3) Use a polished, professional tone (vouvoiement in French if applicable). ' +
  '4) Output ONLY the rewritten text — no explanations, no quotes, no preamble, no commentary, no labels.';

const MENU_PROOFREAD = 'textmind_proofread';
const MENU_REWRITE = 'textmind_rewrite';

let proofreadSessionPromise = null;
let rewriteSessionPromise = null;

function hasLanguageModel() {
  return 'LanguageModel' in self;
}

async function createSession(systemPrompt) {
  if (!hasLanguageModel()) throw new Error('LANGUAGE_MODEL_UNAVAILABLE');
  return self.LanguageModel.create({
    initialPrompts: [{ role: 'system', content: systemPrompt }],
    monitor(m) {
      m.addEventListener('downloadprogress', (e) => {
        broadcastProgress(e.loaded);
      });
    },
  });
}

function getSession(mode) {
  if (mode === 'proofread') {
    if (!proofreadSessionPromise) {
      proofreadSessionPromise = createSession(PROOFREAD_SYSTEM_PROMPT).catch((err) => {
        proofreadSessionPromise = null;
        throw err;
      });
    }
    return proofreadSessionPromise;
  }
  if (!rewriteSessionPromise) {
    rewriteSessionPromise = createSession(REWRITE_SYSTEM_PROMPT).catch((err) => {
      rewriteSessionPromise = null;
      throw err;
    });
  }
  return rewriteSessionPromise;
}

function broadcastProgress(loaded) {
  chrome.runtime.sendMessage({ type: 'progress', loaded }).catch(() => {});
}

async function getStatus() {
  if (!hasLanguageModel()) return { state: 'unsupported' };
  try {
    const state = await self.LanguageModel.availability();
    return { state };
  } catch {
    return { state: 'error' };
  }
}

function stripWrappingQuotes(s) {
  if (!s) return s;
  const trimmed = s.trim();
  const pairs = [['"', '"'], ['«', '»'], ['"', '"'], ["'", "'"], ['‘', '’']];
  for (const [a, b] of pairs) {
    if (trimmed.startsWith(a) && trimmed.endsWith(b) && trimmed.length > 1) {
      return trimmed.slice(a.length, -b.length).trim();
    }
  }
  return trimmed;
}

async function runPrompt(mode, text) {
  if (!text || !text.trim()) return { ok: false, error: 'EMPTY_TEXT' };
  if (text.length > MAX_INPUT_CHARS) return { ok: false, error: 'TEXT_TOO_LONG', limit: MAX_INPUT_CHARS };
  const session = await getSession(mode);
  const raw = await session.prompt(text);
  return { ok: true, output: stripWrappingQuotes(raw) };
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_PROOFREAD,
      title: 'TextMind : Corriger',
      contexts: ['editable', 'selection'],
    });
    chrome.contextMenus.create({
      id: MENU_REWRITE,
      title: 'TextMind : Reformuler (formel)',
      contexts: ['editable', 'selection'],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !tab.id) return;
  const mode = info.menuItemId === MENU_PROOFREAD ? 'proofread'
             : info.menuItemId === MENU_REWRITE ? 'rewrite'
             : null;
  if (!mode) return;

  try {
    await chrome.tabs.sendMessage(tab.id, {
      action: 'execute',
      mode,
      hasSelection: typeof info.selectionText === 'string' && info.selectionText.length > 0,
      isEditable: info.editable === true,
    });
  } catch (err) {
    console.warn('TextMind: cannot reach content script', err);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.action === 'status') {
    getStatus().then(sendResponse);
    return true;
  }
  if (msg.action === 'proofread' || msg.action === 'rewrite') {
    const mode = msg.action === 'proofread' ? 'proofread' : 'rewrite';
    runPrompt(mode, msg.text)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }
  return false;
});
