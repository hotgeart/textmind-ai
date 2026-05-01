(() => {
  const HOST_ID = '__textmind_ai_toast__';

  let lastContextTarget = null;
  let host = null;
  let shadow = null;
  let toastEl = null;

  function isEditableField(el) {
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA') return !el.disabled && !el.readOnly;
    if (tag === 'INPUT') {
      const t = (el.type || 'text').toLowerCase();
      if (!['text', 'search', 'email', 'url', 'tel', ''].includes(t)) return false;
      return !el.disabled && !el.readOnly;
    }
    if (el.isContentEditable) return true;
    return false;
  }

  function findEditableAncestor(el) {
    let cur = el;
    while (cur && cur !== document.body) {
      if (isEditableField(cur)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function readFieldText(el) {
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return el.value;
    return el.innerText;
  }

  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA'
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function replaceFullField(el, text) {
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      setNativeValue(el, text);
    } else {
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('insertText', false, text);
    }
  }

  function replaceSelectionInInput(el, text) {
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const before = el.value.slice(0, start);
    const after = el.value.slice(end);
    const newValue = before + text + after;
    setNativeValue(el, newValue);
    const cursor = before.length + text.length;
    try { el.setSelectionRange(cursor, cursor); } catch {}
  }

  function replaceSelectionInContentEditable(text) {
    document.execCommand('insertText', false, text);
  }

  function ensureToastHost() {
    if (host) return;
    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.all = 'initial';
    host.style.position = 'fixed';
    host.style.bottom = '20px';
    host.style.right = '20px';
    host.style.zIndex = '2147483647';
    host.style.pointerEvents = 'none';
    shadow = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = `
      :host, * { box-sizing: border-box; }
      .toast {
        display: none;
        align-items: center;
        gap: 8px;
        padding: 10px 14px;
        background: rgba(20, 20, 22, 0.94);
        backdrop-filter: blur(8px);
        color: #f3f4f6;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13px;
        font-weight: 500;
        border-radius: 10px;
        box-shadow: 0 4px 16px rgba(0,0,0,0.25);
        max-width: 320px;
      }
      .toast[data-visible="true"] { display: inline-flex; }
      .toast[data-variant="error"] { background: rgba(74, 28, 36, 0.96); color: #fca5a5; }
      .toast[data-variant="success"] { background: rgba(20, 83, 45, 0.94); color: #86efac; }
      .spinner {
        flex: 0 0 14px;
        width: 14px; height: 14px;
        border: 2px solid rgba(255,255,255,0.25);
        border-top-color: #fff;
        border-radius: 50%;
        animation: spin 0.7s linear infinite;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
    `;
    shadow.appendChild(style);

    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    shadow.appendChild(toastEl);

    document.documentElement.appendChild(host);
  }

  function showToast(text, variant = 'info', withSpinner = false, autoHideMs = 0) {
    ensureToastHost();
    toastEl.dataset.variant = variant;
    toastEl.dataset.visible = 'true';
    toastEl.innerHTML = '';
    if (withSpinner) {
      const spin = document.createElement('span');
      spin.className = 'spinner';
      toastEl.appendChild(spin);
    }
    const label = document.createElement('span');
    label.textContent = text;
    toastEl.appendChild(label);
    clearTimeout(showToast._t);
    if (autoHideMs > 0) {
      showToast._t = setTimeout(hideToast, autoHideMs);
    }
  }

  function hideToast() {
    if (toastEl) toastEl.dataset.visible = 'false';
  }

  function translateError(code, ctx) {
    switch (code) {
      case 'EMPTY_TEXT': return 'Texte vide';
      case 'TEXT_TOO_LONG': return `Texte trop long (max ${ctx.limit} caractères)`;
      case 'LANGUAGE_MODEL_UNAVAILABLE': return 'Gemini Nano indisponible (Chrome 138+ requis)';
      default: return code || 'Erreur inconnue';
    }
  }

  document.addEventListener('contextmenu', (e) => {
    lastContextTarget = e.target;
  }, true);

  chrome.runtime.onMessage.addListener(async (msg) => {
    if (!msg || msg.action !== 'execute') return;

    const { mode, hasSelection } = msg;

    const sel = window.getSelection();
    const selectionText = sel ? sel.toString() : '';
    const useSelection = hasSelection && selectionText.length > 0;

    let text = '';
    let target = null;

    if (useSelection) {
      text = selectionText;
      target = findEditableAncestor(lastContextTarget) || findEditableAncestor(document.activeElement);
    } else {
      target = findEditableAncestor(lastContextTarget) || findEditableAncestor(document.activeElement);
      if (!target) {
        showToast('Cliquez d\'abord dans un champ texte', 'error', false, 2400);
        return;
      }
      text = readFieldText(target);
    }

    if (!text || !text.trim()) {
      showToast('Texte vide', 'error', false, 2000);
      return;
    }

    showToast(mode === 'proofread' ? 'Correction…' : 'Reformulation…', 'info', true);

    try {
      const response = await chrome.runtime.sendMessage({ action: mode, text });
      if (!response) {
        showToast('Pas de réponse du service worker', 'error', false, 2400);
        return;
      }
      if (!response.ok) {
        showToast(translateError(response.error, response), 'error', false, 3000);
        return;
      }
      const corrected = response.output;
      if (typeof corrected !== 'string') {
        showToast('Réponse invalide', 'error', false, 2400);
        return;
      }

      if (useSelection) {
        if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
          replaceSelectionInInput(target, corrected);
        } else {
          replaceSelectionInContentEditable(corrected);
        }
      } else if (target) {
        replaceFullField(target, corrected);
      } else {
        // selection in a non-editable area: copy to clipboard as fallback
        try {
          await navigator.clipboard.writeText(corrected);
          showToast('Texte copié (champ non éditable)', 'success', false, 2400);
          return;
        } catch {
          showToast('Impossible de remplacer (champ non éditable)', 'error', false, 2400);
          return;
        }
      }

      showToast(mode === 'proofread' ? 'Corrigé ✓' : 'Reformulé ✓', 'success', false, 1800);
    } catch (err) {
      showToast(`Erreur : ${err.message || err}`, 'error', false, 3000);
    }
  });
})();
