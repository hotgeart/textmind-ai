const STATE_LABELS = {
  available: 'Prêt',
  downloadable: 'À télécharger',
  downloading: 'Téléchargement…',
  unavailable: 'Indisponible',
  unsupported: 'Non supporté',
  error: 'Erreur',
};

function paint(state) {
  const el = document.querySelector('.value[data-api="model"]');
  if (!el) return;
  el.textContent = STATE_LABELS[state] || state;
  el.dataset.state = state;
}

async function refresh() {
  const status = await chrome.runtime.sendMessage({ action: 'status' });
  if (!status) return;
  paint(status.state);
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'progress') {
    const fill = document.querySelector('.fill');
    const wrap = document.querySelector('.progress');
    wrap.hidden = false;
    fill.style.width = `${Math.round((msg.loaded ?? 0) * 100)}%`;
    if (msg.loaded >= 1) {
      setTimeout(() => { wrap.hidden = true; refresh(); }, 600);
    }
  }
});

refresh();
