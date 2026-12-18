/* =====================================================================
   MORADA DA PAZ — Lógica da Aplicação (Offline-first, Zero Emojis)
   ===================================================================== */

const STORAGE_KEYS = {
  tradition: 'morada_tradition',
  journal: 'morada_journal',
  wall: 'morada_intentions',
  supported: 'morada_supported_ids',
  streak: 'morada_streak_data'
};

let currentTradition = null;
let currentCategory = 'todos';
let currentTeachingIdx = 0;
let wallScope = 'own';
let counterValue = 0;
let counterPhraseIdx = 0;

function escapeHtml(val) {
  return String(val ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function getActiveTradition() {
  return currentTradition || window.MORADA_TRADITIONS.find((t) => t.id === 'espiritualidade');
}

function getShareUrl(source = 'compartilhar', medium = 'reflexao') {
  const base = window.MORADA_CONFIG.siteUrl || 'https://aposentoalto.com.br/morada/';
  const t = getActiveTradition();
  const u = new URL(base);
  u.searchParams.set('trad', t.id);
  u.searchParams.set('utm_source', source);
  u.searchParams.set('utm_medium', medium);
  u.searchParams.set('utm_campaign', 'organico');
  return u.toString();
}

/* ── 1. SELETOR FOTOGRÁFICO 4×2 + FAIXA CRISTÃ ── */
function getTraditionPhoto(t) {
  return t.redirectUrl ? '../images/hero_sunrise_mountains.jpg' : `images/${t.id}.jpg`;
}

function renderChooserGrid() {
  const grid = document.getElementById('tradition-grid');
  const stripSlot = document.getElementById('christian-strip-slot');
  const nativeList = window.MORADA_TRADITIONS.filter((t) => !t.redirectUrl);
  const christian = window.MORADA_TRADITIONS.find((t) => t.redirectUrl);

  if (grid) {
    grid.innerHTML = nativeList.map((t, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      const photo = getTraditionPhoto(t);
      return `
        <button type="button" class="tradition-cell"
          style="--t-accent:${t.theme.accentLight || t.theme.accent};"
          onclick="selectTradition('${t.id}')">
          <img class="tradition-cell-bg" src="${photo}" alt="" loading="eager">
          <div class="tradition-cell-content">
            <div class="tradition-cell-top">
              <span class="tradition-index">${num}</span>
              <span class="tradition-cell-icon">${t.svg}</span>
            </div>
            <div class="tradition-cell-name">${escapeHtml(t.name)}</div>
            <div class="tradition-cell-sub">${escapeHtml(t.subtitle)}</div>
            <span class="tradition-cell-enter">Entrar →</span>
          </div>
        </button>
      `;
    }).join('');
  }

  if (stripSlot && christian) {
    stripSlot.innerHTML = `
      <a class="christian-strip" href="${escapeHtml(christian.redirectUrl)}">
        <img class="christian-strip-bg" src="../images/hero_sunrise_mountains.jpg" alt="" loading="eager">
        <div class="christian-strip-left">
          <span class="christian-strip-icon">${christian.svg}</span>
          <div>
            <div class="christian-strip-title">${escapeHtml(christian.name)} — Portal dedicado</div>
            <div class="christian-strip-sub">${escapeHtml(christian.description)}</div>
          </div>
        </div>
        <span class="christian-strip-cta">Ir para Aposento Alto →</span>
      </a>
    `;
  }
}

window.addEventListener('scroll', () => {
  document.getElementById('site-header')?.classList.toggle('scrolled', window.scrollY > 36);
});

function openChooser() {
  const ov = document.getElementById('chooser-overlay');
  const closeBtn = document.getElementById('btn-close-chooser');
  if (closeBtn) closeBtn.style.display = currentTradition ? 'inline-flex' : 'none';
  if (ov) ov.classList.add('open');
}

function closeChooser() {
  document.getElementById('chooser-overlay')?.classList.remove('open');
}

function selectTradition(id) {
  const found = window.MORADA_TRADITIONS.find((t) => t.id === id);
  if (!found) return;
  if (found.redirectUrl) {
    window.location.href = found.redirectUrl;
    return;
  }
  applyTradition(found);
  try { localStorage.setItem(STORAGE_KEYS.tradition, found.id); } catch (_) {}
  closeChooser();
}

function applyTradition(t) {
  currentTradition = t;
  currentCategory = 'todos';
  counterValue = 0;
  counterPhraseIdx = 0;

  const root = document.documentElement;
  root.setAttribute('data-tradition', t.id);
  root.style.setProperty('--bg', t.theme.bg);
  root.style.setProperty('--bg-surface', t.theme.bgCard);
  root.style.setProperty('--accent', t.theme.accent);
  root.style.setProperty('--accent-light', t.theme.accentLight);
  root.style.setProperty('--accent-rgb', t.theme.accentRgb);
  root.style.setProperty('--text', t.theme.text);
  root.style.setProperty('--text-sub', t.theme.textSub);
  root.style.setProperty('--muted', t.theme.muted);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.theme.bg);

  // Header & emblems
  const headerEmblem = document.getElementById('header-emblem');
  const wordEmblem = document.getElementById('word-emblem');
  if (headerEmblem) headerEmblem.innerHTML = t.svg;
  if (wordEmblem) wordEmblem.innerHTML = t.svg;
  setText('active-tradition-label', t.name);
  setText('btn-header-guided', t.terms.guidedButton);

  // Adaptive navigation labels (desktop + mobile)
  document.querySelectorAll('.nav-btn[data-view="silencio"], .mobile-tab[data-view="silencio"] span').forEach((el) => { el.textContent = t.terms.navSilence || 'Silêncio'; });
  document.querySelectorAll('.nav-btn[data-view="diario"], .mobile-tab[data-view="diario"] span').forEach((el) => { el.textContent = t.terms.navJournal || 'Diário'; });
  document.querySelectorAll('.nav-btn[data-view="circulo"], .mobile-tab[data-view="circulo"] span').forEach((el) => { el.textContent = t.terms.navWall || 'Círculo'; });
  document.querySelectorAll('.nav-btn[data-view="apoiar"], .mobile-tab[data-view="apoiar"] span').forEach((el) => { el.textContent = t.terms.navSupport || 'Apoiar'; });

  // Adaptive CTA buttons & thank-you message
  setText('btn-journal-save', t.terms.journalSaveBtn || 'Guardar no meu caderno');
  setText('btn-wall-publish', t.terms.wallPublishBtn || 'Publicar intenção');
  setText('btn-guided-go3', t.terms.guidedGoStep3 || 'Ir ao silêncio');
  setText('btn-guided-finish', t.terms.guidedFinishBtn || 'Concluir prática');
  setText('mp-success-msg', `${t.terms.donationThanks || 'Muito obrigado por ajudar a manter este espaço gratuito.'} ${t.closingWord || ''}`.trim());

  // View Início
  setText('hero-greeting', t.greeting);
  setText('word-badge', t.terms.wordSection);
  setText('word-title', t.terms.wordTitle);
  setText('word-subtitle', t.terms.wordSubtitle);
  setText('quick-timer-title', t.terms.timerSection);
  setText('quick-journal-title', t.terms.journalSection);
  setText('quick-wall-title', t.terms.wallSection);
  setText('quick-guided-title', t.terms.guidedButton);

  // View Silêncio
  setText('timer-badge', t.terms.timerSection);
  setText('timer-title', t.terms.timerTitle);
  setText('timer-subtitle', t.terms.timerSubtitle);
  setText('ambient-note', t.terms.ambientNote);
  setText('counter-title', t.counter.title);
  setText('counter-subtitle', t.counter.subtitle);
  setText('counter-value', '0');
  setText('counter-target', `/ ${t.counter.target}`);
  setText('counter-phrase', t.counter.phrases[0] || '');

  // View Diário
  setText('journal-badge', t.terms.journalSection);
  setText('journal-title', t.terms.journalTitle);
  setText('journal-subtitle', t.terms.journalSubtitle);

  // View Círculo
  setText('wall-badge', t.terms.wallSection);
  setText('wall-title', t.terms.wallTitle);
  setText('wall-subtitle', t.terms.wallSubtitle);

  // Atualizar fotografia icônica de herói e banner complementar nas salas internas
  const photoUrl = getTraditionPhoto(t);
  const bannerUrl = t.redirectUrl ? photoUrl : `images/banners/${t.id}.jpg`;
  const heroBg = document.getElementById('hero-bg-img');
  if (heroBg) heroBg.src = photoUrl;
  document.querySelectorAll('img[data-trad-bg]').forEach((img) => {
    img.src = bannerUrl;
  });

  // View Apoiar
  setText('support-title', t.terms.supportTitle);
  setText('support-verse', `\u201C${t.terms.supportVerse.normalize('NFC')}\u201D`);
  setText('support-ref', t.terms.supportRef);

  // Guided modal labels
  setText('guided-prayer', t.terms.guidedPrayer);

  // Reset category tab active
  document.querySelectorAll('#cat-tabs .cat-btn').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-cat') === 'todos');
  });

  // Daily teaching index
  const daySeed = new Date().getDate() + new Date().getMonth() * 31;
  currentTeachingIdx = daySeed % t.teachings.length;
  renderTeaching(t.teachings[currentTeachingIdx]);
  renderJournal();
  renderWall();
  renderStreak();
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

/* ── 3. NAVEGAÇÃO ENTRE SALAS ── */
function switchView(view) {
  document.querySelectorAll('.view-pane').forEach((pane) => {
    pane.classList.toggle('active', pane.id === `view-${view}`);
  });
  document.querySelectorAll('.nav-btn, .mobile-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-view') === view);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ── 4. LEITURAS, COMPARTILHAMENTO E CARD 9:16 ── */
function renderTeaching(item) {
  if (!item) return;
  const textEl = document.getElementById('word-text');
  const refEl = document.getElementById('word-ref');
  if (!textEl || !refEl) return;
  textEl.style.opacity = '0';
  setTimeout(() => {
    textEl.textContent = `\u201C${item.text.normalize('NFC')}\u201D`;
    refEl.textContent = item.ref.normalize('NFC');
    textEl.style.opacity = '1';
  }, 180);
}

function getFilteredTeachings() {
  const t = getActiveTradition();
  if (currentCategory === 'todos') return t.teachings;
  const filtered = t.teachings.filter((item) => item.cat === currentCategory);
  return filtered.length ? filtered : t.teachings;
}

function filterTeachings(cat, btn) {
  currentCategory = cat;
  document.querySelectorAll('#cat-tabs .cat-btn').forEach((b) => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const pool = getFilteredTeachings();
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  currentTeachingIdx = getActiveTradition().teachings.indexOf(chosen);
  renderTeaching(chosen);
}

function nextTeaching() {
  const t = getActiveTradition();
  const pool = getFilteredTeachings();
  const candidates = pool.length > 1 ? pool.filter((x) => t.teachings.indexOf(x) !== currentTeachingIdx) : pool;
  const next = candidates[Math.floor(Math.random() * candidates.length)];
  currentTeachingIdx = t.teachings.indexOf(next);
  renderTeaching(next);
}

function shareWhatsApp() {
  const t = getActiveTradition();
  const item = t.teachings[currentTeachingIdx] || t.teachings[0];
  const url = getShareUrl('whatsapp', 'leitura');
  const text = `"${item.text}"\n(${item.ref})\n\n${t.name} — Morada da Paz:\n${url}`;
  window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

function shareTeaching() {
  const t = getActiveTradition();
  const item = t.teachings[currentTeachingIdx] || t.teachings[0];
  const url = getShareUrl('compartilhar', 'leitura');
  const text = `"${item.text}" (${item.ref}) — ${t.name} | Morada da Paz: ${url}`;
  if (navigator.share) {
    navigator.share({ title: `Morada da Paz — ${t.name}`, text }).catch(() => {});
  } else if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => alert('Leitura e link copiados para compartilhar!'));
  }
}

function loadSvgAsImage(svgMarkup, color) {
  return new Promise((resolve) => {
    const colored = svgMarkup.replace(/currentColor/g, color);
    const fullSvg = colored.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" ');
    const blob = new Blob([fullSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

async function generateStoryCard() {
  const t = getActiveTradition();
  const item = t.teachings[currentTeachingIdx] || t.teachings[0];
  const btn = document.getElementById('btn-generate-card');
  const orig = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Gerando card...';
  }

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready.catch(() => {});
    }
    const [emblemImg, bgPhoto] = await Promise.all([
      loadSvgAsImage(t.svg, t.theme.accentLight),
      new Promise((resolve) => {
        const im = new Image();
        im.onload = () => resolve(im.naturalWidth > 0 ? im : null);
        im.onerror = () => resolve(null);
        im.src = getTraditionPhoto(t);
      })
    ]);

    const W = 1080, H = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Full-bleed photograph (cover crop)
    ctx.fillStyle = t.theme.bg;
    ctx.fillRect(0, 0, W, H);
    if (bgPhoto) {
      const targetRatio = W / H;
      const imgRatio = bgPhoto.width / bgPhoto.height;
      let sw = bgPhoto.width, sh = bgPhoto.height, sx = 0, sy = 0;
      if (imgRatio > targetRatio) {
        sw = bgPhoto.height * targetRatio;
        sx = (bgPhoto.width - sw) / 2;
      } else {
        sh = bgPhoto.width / targetRatio;
        sy = (bgPhoto.height - sh) / 2;
      }
      ctx.drawImage(bgPhoto, sx, sy, sw, sh, 0, 0, W, H);
    }

    // Editorial dark vignette scrim so text stays crystal clear while photo glows
    const scrim = ctx.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0, 'rgba(8, 10, 14, 0.52)');
    scrim.addColorStop(0.35, 'rgba(8, 10, 14, 0.58)');
    scrim.addColorStop(0.7, 'rgba(8, 10, 14, 0.74)');
    scrim.addColorStop(1, 'rgba(8, 10, 14, 0.9)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);

    // Crisp hairline border frame
    ctx.strokeStyle = `rgba(${t.theme.accentRgb}, 0.55)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(84, 84, W - 168, H - 168);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(104, 104, W - 208, H - 208);

    // Header text
    ctx.fillStyle = t.theme.accentLight;
    ctx.textAlign = 'center';
    ctx.font = '600 21px "Instrument Sans", "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`MORADA DA PAZ   ·   ${t.name.toUpperCase()}`, W / 2, 238);
    ctx.font = '500 16px "Instrument Sans", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = `rgba(${t.theme.accentRgb}, 0.85)`;
    ctx.fillText(t.cardTag, W / 2, 276);

    // Emblem
    if (emblemImg) {
      ctx.drawImage(emblemImg, W / 2 - 64, 350, 128, 128);
    }

  // Wrap quote
    const fontSize = item.text.length > 150 ? 48 : item.text.length > 90 ? 54 : 62;
    const quoteStyle = t.id === 'candomble' ? '' : 'italic ';
    ctx.font = `${quoteStyle}${fontSize}px "Cormorant Garamond", Georgia, serif`;
    ctx.fillStyle = t.theme.text;
    const words = `\u201C${item.text.normalize('NFC')}\u201D`.split(' ');
    const lines = [];
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > 760 && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    const lineHeight = fontSize * 1.46;
    const startY = H / 2 - (lines.length * lineHeight) / 2 + 52;
    lines.forEach((line, i) => ctx.fillText(line, W / 2, startY + i * lineHeight));

    // Hairline divider + reference
    const ruleY = startY + lines.length * lineHeight + 28;
    ctx.strokeStyle = `rgba(${t.theme.accentRgb}, 0.65)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 42, ruleY);
    ctx.lineTo(W / 2 + 42, ruleY);
    ctx.stroke();

    ctx.font = '600 22px "Instrument Sans", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = t.theme.accentLight;
    ctx.fillText(item.ref.toUpperCase(), W / 2, ruleY + 52);

    // Footer
    ctx.font = 'italic 28px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = 'rgba(242, 238, 230, 0.72)';
    ctx.fillText(t.greeting, W / 2, H - 208);
    ctx.font = '500 18px "Instrument Sans", "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = t.theme.accentLight;
    ctx.fillText('aposentoalto.com.br/morada', W / 2, H - 166);

    const fileName = `morada-da-paz-${t.id}.png`;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    let shared = false;

    if (blob && typeof File === 'function' && navigator.canShare) {
      try {
        const f = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [f] })) {
          await navigator.share({
            files: [f],
            title: `Morada da Paz — ${t.name}`,
            text: `"${item.text}" (${item.ref}) — ${getShareUrl('stories', 'card_9x16')}`
          });
          shared = true;
        }
      } catch (e) {
        if (e && e.name === 'AbortError') shared = true;
      }
    }

    if (!shared) {
      const url = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.download = fileName;
      a.href = url;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (blob) setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Card pronto!';
      setTimeout(() => { btn.innerHTML = orig; }, 2500);
    }
  } catch (err) {
    alert('Não foi possível gerar o card agora.');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  }
}

/* ── 5. TIMER, WEB AUDIO & CONTADOR TASBIH/JAPA ── */
let timerTotal = 5 * 60;
let timerLeft = timerTotal;
let timerId = null;
let timerRunning = false;
let audioEnabled = true;
let soundMode = 'harmonia';
let volumeLevel = 0.55;
let audioCtx = null;
let ambientNodes = [];
let ambientGain = null;

function ensureAudioCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function stopAmbient() {
  ambientNodes.forEach((n) => {
    try { n.stop?.(); } catch (_) {}
    try { n.disconnect?.(); } catch (_) {}
  });
  ambientNodes = [];
  if (ambientGain) {
    try { ambientGain.disconnect(); } catch (_) {}
    ambientGain = null;
  }
}

function startAmbient() {
  stopAmbient();
  if (!audioEnabled || soundMode === 'silencio') return;
  const ctx = ensureAudioCtx();
  if (!ctx) return;

  ambientGain = ctx.createGain();
  ambientGain.gain.setValueAtTime(0.0001, ctx.currentTime);
  ambientGain.gain.exponentialRampToValueAtTime(Math.max(0.001, volumeLevel * 0.14), ctx.currentTime + 1.2);
  ambientGain.connect(ctx.destination);

  if (soundMode === 'harmonia') {
    [174, 261.63, 392].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.value = 0.25;
      osc.connect(g).connect(ambientGain);
      osc.start();
      ambientNodes.push(osc, g);
    });
  } else if (soundMode === 'tigela') {
    [256, 512.8].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.value = i === 0 ? 0.28 : 0.08;
      osc.connect(g).connect(ambientGain);
      osc.start();
      ambientNodes.push(osc, g);
    });
  } else if (soundMode === 'aguas') {
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    noise.connect(filter).connect(ambientGain);
    noise.start();
    ambientNodes.push(noise, filter);
  }
}

function playBell() {
  if (!audioEnabled) return;
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = 528;
  g.gain.setValueAtTime(0.18 * volumeLevel, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2.4);
  osc.connect(g).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 2.5);
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 102;

function updateTimerDisplay() {
  const m = Math.floor(timerLeft / 60);
  const s = timerLeft % 60;
  setText('timer-display', `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
  const ring = document.getElementById('timer-progress-circle');
  if (ring && timerTotal > 0) {
    const fraction = Math.max(0, Math.min(1, timerLeft / timerTotal));
    ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - fraction));
  }
}

function setTimerMinutes(min, btn) {
  pauseTimer();
  timerTotal = min * 60;
  timerLeft = timerTotal;
  document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  updateTimerDisplay();
  setText('timer-state', 'Pronto');
}

function toggleTimer() {
  if (timerRunning) {
    pauseTimer();
  } else {
    timerRunning = true;
    setText('btn-timer-toggle', 'Pausar');
    setText('timer-state', 'Em silêncio');
    startAmbient();
    timerId = setInterval(() => {
      timerLeft--;
      updateTimerDisplay();
      if (timerLeft <= 0) {
        pauseTimer();
        timerLeft = timerTotal;
        updateTimerDisplay();
        setText('timer-state', 'Concluído');
        playBell();
        markPracticeDay();
      }
    }, 1000);
  }
}

function pauseTimer() {
  timerRunning = false;
  clearInterval(timerId);
  timerId = null;
  stopAmbient();
  setText('btn-timer-toggle', 'Iniciar');
}

function resetTimer() {
  pauseTimer();
  timerLeft = timerTotal;
  updateTimerDisplay();
  setText('timer-state', 'Pronto');
}

function toggleAudio() {
  audioEnabled = !audioEnabled;
  setText('btn-audio-toggle', audioEnabled ? 'Som ligado' : 'Sem som');
  if (!audioEnabled) stopAmbient();
  else if (timerRunning) startAmbient();
}

function selectSound(mode, btn) {
  soundMode = mode;
  document.querySelectorAll('.sound-btn').forEach((b) => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  if (mode === 'silencio') stopAmbient();
  else if (timerRunning) startAmbient();
}

function updateVolume(val) {
  volumeLevel = Math.max(0, Math.min(1, Number(val) / 100));
  if (ambientGain && audioCtx) {
    ambientGain.gain.setTargetAtTime(Math.max(0.001, volumeLevel * 0.14), audioCtx.currentTime, 0.1);
  }
}

function incrementCounter() {
  const t = getActiveTradition();
  counterValue++;
  if (counterValue > t.counter.target) counterValue = 1;
  setText('counter-value', String(counterValue));
  if (counterValue === t.counter.target) {
    playBell();
    markPracticeDay();
  }
}

function cycleCounterPhrase() {
  const t = getActiveTradition();
  counterPhraseIdx = (counterPhraseIdx + 1) % t.counter.phrases.length;
  setText('counter-phrase', t.counter.phrases[counterPhraseIdx]);
}

function resetCounter() {
  counterValue = 0;
  setText('counter-value', '0');
}

/* ── 6. CONSTÂNCIA (STREAK) ── */
function markPracticeDay() {
  const today = new Date().toISOString().slice(0, 10);
  let data = { count: 0, last: '' };
  try { data = JSON.parse(localStorage.getItem(STORAGE_KEYS.streak) || '{"count":0,"last":""}'); } catch (_) {}
  if (data.last === today) return;
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  data.count = data.last === yesterday ? data.count + 1 : 1;
  data.last = today;
  try { localStorage.setItem(STORAGE_KEYS.streak, JSON.stringify(data)); } catch (_) {}
  renderStreak();
}

function renderStreak() {
  const t = getActiveTradition();
  let data = { count: 0 };
  try { data = JSON.parse(localStorage.getItem(STORAGE_KEYS.streak) || '{"count":0}'); } catch (_) {}
  const n = Number(data.count || 0);
  const label = n === 1 ? t.terms.streakLabel : t.terms.streakLabelPlural;
  setText('streak-text', `${n} ${label}`);
}

/* ── 7. DIÁRIO PRIVADO (LOCAL) ── */
function loadJournal() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEYS.journal) || '[]'); } catch (_) { return []; }
}

function saveJournalEntry() {
  const t = getActiveTradition();
  const titleEl = document.getElementById('journal-title-input');
  const textEl = document.getElementById('journal-text-input');
  const fb = document.getElementById('journal-feedback');
  const title = titleEl?.value.trim() || 'Registro pessoal';
  const text = textEl?.value.trim() || '';

  if (text.length < 4) {
    showFb(fb, 'Escreva uma breve reflexão antes de guardar.', 'error');
    return;
  }

  const list = loadJournal();
  list.unshift({
    id: Date.now().toString(36),
    tradition: t.id,
    title,
    text,
    date: new Date().toLocaleDateString('pt-BR')
  });
  try { localStorage.setItem(STORAGE_KEYS.journal, JSON.stringify(list)); } catch (_) {}
  if (titleEl) titleEl.value = '';
  if (textEl) textEl.value = '';
  showFb(fb, 'Guardado com privacidade no seu aparelho.', 'success');
  renderJournal();
}

function renderJournal() {
  const listEl = document.getElementById('journal-list');
  if (!listEl) return;
  const t = getActiveTradition();
  const items = loadJournal().filter((i) => i.tradition === t.id);
  setText('journal-count', String(items.length));

  if (!items.length) {
    listEl.innerHTML = '<div class="empty-state">Seu caderno está vazio. Escreva sua primeira reflexão acima.</div>';
    return;
  }

  listEl.innerHTML = items.map((i) => `
    <div class="entry-item">
      <div class="entry-meta">
        <span>${escapeHtml(i.date)}</span>
        <button type="button" class="cat-btn" style="padding:2px 9px; font-size:0.7rem;" data-del-id="${escapeHtml(i.id)}" onclick="deleteJournalEntry(this.dataset.delId)">Remover</button>
      </div>
      <div class="entry-title">${escapeHtml(i.title)}</div>
      <div class="entry-text">${escapeHtml(i.text)}</div>
    </div>
  `).join('');
}

function deleteJournalEntry(id) {
  const list = loadJournal().filter((i) => i.id !== id);
  try { localStorage.setItem(STORAGE_KEYS.journal, JSON.stringify(list)); } catch (_) {}
  renderJournal();
}

function printJournal() {
  const t = getActiveTradition();
  const items = loadJournal().filter((i) => i.tradition === t.id);
  if (!items.length) {
    alert('Não há registros para exportar ainda.');
    return;
  }
  const win = window.open('', '_blank');
  if (!win) return;
  const html = items.map((i) => `
    <div style="margin-bottom:20px; border-bottom:1px solid #ddd; padding-bottom:12px;">
      <small style="color:#666;">${escapeHtml(i.date)}</small>
      <h3 style="margin:4px 0;">${escapeHtml(i.title)}</h3>
      <p style="white-space:pre-wrap; line-height:1.6;">${escapeHtml(i.text)}</p>
    </div>
  `).join('');
  win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Morada da Paz — ${escapeHtml(t.name)}</title></head><body style="font-family:Georgia,serif; max-width:720px; margin:40px auto; color:#222;"><h1>Morada da Paz — ${escapeHtml(t.terms.journalTitle)}</h1><p style="color:#666;">Tradição: ${escapeHtml(t.name)}</p><hr>${html}</body></html>`);
  win.document.close();
  win.focus();
  win.print();
}

/* ── 8. CÍRCULO DE INTENÇÕES ── */
function loadWall() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEYS.wall) || '[]'); } catch (_) { return []; }
}

function loadSupported() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEYS.supported) || '[]'); } catch (_) { return []; }
}

function setWallScope(scope) {
  wallScope = scope;
  document.getElementById('filter-own')?.classList.toggle('active', scope === 'own');
  document.getElementById('filter-all')?.classList.toggle('active', scope === 'all');
  renderWall();
}

function saveIntention() {
  const t = getActiveTradition();
  const name = document.getElementById('wall-name')?.value.trim() || 'Anônimo';
  const theme = document.getElementById('wall-theme')?.value || 'Paz';
  const textEl = document.getElementById('wall-text');
  const text = textEl?.value.trim() || '';
  const fb = document.getElementById('wall-feedback');

  if (text.length < 5) {
    showFb(fb, 'Escreva uma intenção com pelo menos 5 caracteres.', 'error');
    return;
  }

  const list = loadWall();
  list.unshift({
    id: Date.now().toString(36),
    tradition: t.id,
    traditionName: t.name,
    name,
    theme,
    text,
    supports: 0,
    date: new Date().toLocaleDateString('pt-BR')
  });
  try { localStorage.setItem(STORAGE_KEYS.wall, JSON.stringify(list)); } catch (_) {}
  if (textEl) textEl.value = '';
  showFb(fb, 'Intenção publicada neste aparelho.', 'success');
  renderWall();
}

function supportIntention(id) {
  const supported = loadSupported();
  if (supported.includes(id)) return;
  supported.push(id);
  const list = loadWall().map((item) => item.id === id ? { ...item, supports: (item.supports || 0) + 1 } : item);
  try {
    localStorage.setItem(STORAGE_KEYS.supported, JSON.stringify(supported));
    localStorage.setItem(STORAGE_KEYS.wall, JSON.stringify(list));
  } catch (_) {}
  renderWall();
}

function renderWall() {
  const listEl = document.getElementById('wall-list');
  if (!listEl) return;
  const t = getActiveTradition();
  const supported = loadSupported();
  const all = loadWall();
  const filtered = wallScope === 'own' ? all.filter((i) => i.tradition === t.id) : all;
  setText('wall-count', String(filtered.length));

  if (!filtered.length) {
    listEl.innerHTML = '<div class="empty-state">Nenhuma intenção ainda. Seja o primeiro a compartilhar uma palavra de paz.</div>';
    return;
  }

  listEl.innerHTML = filtered.map((i) => {
    const done = supported.includes(i.id);
    return `
      <div class="entry-item">
        <div class="entry-meta">
          <span><strong>${escapeHtml(i.name)}</strong> · ${escapeHtml(i.traditionName || i.tradition)}</span>
          <span class="entry-tag">${escapeHtml(i.theme)}</span>
        </div>
        <div class="entry-text">${escapeHtml(i.text)}</div>
        <div class="entry-footer">
          <small style="color:var(--muted);">${escapeHtml(i.date)}</small>
          <button type="button" class="btn btn-glass btn-sm" data-sup-id="${escapeHtml(i.id)}" onclick="supportIntention(this.dataset.supId)">
            ${done ? escapeHtml(t.terms.wallDone) : escapeHtml(t.terms.wallAction)} (${Number(i.supports || 0)})
          </button>
        </div>
      </div>
    `;
  }).join('');
}

/* ── 9. APOIO VOLUNTÁRIO (PIX CNPJ & MERCADO PAGO) ── */
let mpPoll = null;
let mpQrCode = '';

function switchPixTab(mode) {
  document.querySelectorAll('.pix-tab-btn').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-tab') === mode);
  });
  document.getElementById('pix-pane-cnpj')?.classList.toggle('active', mode === 'cnpj');
  document.getElementById('pix-pane-mp')?.classList.toggle('active', mode === 'mp');
}

function copyCnpjPix() {
  const raw = window.MORADA_CONFIG.pixCnpjRaw;
  const fb = document.getElementById('cnpj-feedback');
  navigator.clipboard?.writeText(raw).then(() => {
    showFb(fb, 'Chave CNPJ copiada! Abra o app do seu banco para concluir.', 'success');
    setText('btn-copy-cnpj', 'Chave Copiada');
    setTimeout(() => setText('btn-copy-cnpj', 'Copiar Chave Pix'), 3000);
  }).catch(() => {
    alert(`Chave Pix (CNPJ): ${window.MORADA_CONFIG.pixCnpjFormatted}`);
  });
}

function selectMpAmount(val, btn) {
  document.querySelectorAll('.amount-btn').forEach((b) => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const inp = document.getElementById('mp-amount');
  if (inp) inp.value = String(val);
}

function syncMpAmount(val) {
  const num = Number(String(val || '').replace(',', '.'));
  document.querySelectorAll('.amount-btn').forEach((b) => {
    b.classList.toggle('active', Number.isFinite(num) && Number(b.getAttribute('data-amount')) === num);
  });
}

function resetMp() {
  if (mpPoll) { clearInterval(mpPoll); mpPoll = null; }
  mpQrCode = '';
  document.getElementById('mp-form').style.display = 'block';
  document.getElementById('mp-result').style.display = 'none';
  document.getElementById('mp-success').style.display = 'none';
}

async function createMpPix() {
  const baseUrl = (window.MORADA_CONFIG.mpApiBaseUrl || '').replace(/\/+$/, '');
  const fb = document.getElementById('mp-feedback');
  const amount = Number(String(document.getElementById('mp-amount')?.value || '').replace(',', '.'));
  const name = document.getElementById('mp-name')?.value.trim() || '';

  if (!Number.isFinite(amount) || amount < 1) {
    showFb(fb, 'Informe um valor a partir de R$ 1,00.', 'error');
    return;
  }
  if (!baseUrl) {
    showFb(fb, 'O QR Code automático do Mercado Pago será ativado em breve. Use a aba "Pix Direto (CNPJ)" para contribuir agora sem taxa.', 'warn');
    return;
  }

  const btn = document.getElementById('btn-mp-create');
  if (btn) { btn.disabled = true; btn.textContent = 'Gerando QR Code...'; }

  try {
    const res = await fetch(`${baseUrl}/mp-pix-morada`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, name, tradition: getActiveTradition().id })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showFb(fb, data.message || 'Use a aba Pix Direto (CNPJ) enquanto ativamos o QR Code automático.', 'warn');
      return;
    }

    mpQrCode = String(data.qr_code || '');
    const b64 = String(data.qr_code_base64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
    document.getElementById('mp-result-amount').textContent = Number(data.amount || amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    document.getElementById('mp-code-text').value = mpQrCode;
    const qr = document.getElementById('mp-qr-img');
    qr.src = b64 ? `data:image/png;base64,${b64}` : '';
    qr.style.display = b64 ? 'block' : 'none';
    document.getElementById('mp-form').style.display = 'none';
    document.getElementById('mp-result').style.display = 'block';

    if (mpPoll) clearInterval(mpPoll);
    let attempts = 0;
    mpPoll = setInterval(async () => {
      attempts++;
      if (attempts > 180) { clearInterval(mpPoll); return; }
      try {
        const sr = await fetch(`${baseUrl}/mp-pix-morada?id=${encodeURIComponent(data.id)}`);
        if (!sr.ok) return;
        const sj = await sr.json();
        if (sj.paid || sj.status === 'approved') {
          clearInterval(mpPoll);
          document.getElementById('mp-result').style.display = 'none';
          document.getElementById('mp-success').style.display = 'block';
        }
      } catch (_) {}
    }, 5000);
  } catch (_) {
    showFb(fb, 'Não foi possível conectar ao servidor de pagamento agora. Use a aba Pix Direto (CNPJ).', 'warn');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Gerar QR Code Pix'; }
  }
}

function copyMpCode() {
  if (!mpQrCode) return;
  navigator.clipboard?.writeText(mpQrCode).then(() => {
    setText('btn-copy-mp', 'Código Copiado');
    setTimeout(() => setText('btn-copy-mp', 'Copiar Código Pix'), 3000);
  });
}

/* ── 10. MODAL DE PAUSA GUIADA ── */
let breathTimer = null;
let breathStep = 0;

function openGuidedModal() {
  const t = getActiveTradition();
  const item = t.teachings[currentTeachingIdx] || t.teachings[0];
  setText('guided-word', `\u201C${item.text.normalize('NFC')}\u201D`);
  setText('guided-word-ref', item.ref);
  setText('guided-prayer', t.terms.guidedPrayer);
  document.getElementById('guided-overlay')?.classList.add('open');
  goGuidedStep(1);
}

function closeGuidedModal() {
  document.getElementById('guided-overlay')?.classList.remove('open');
  clearInterval(breathTimer);
  breathTimer = null;
}

function goGuidedStep(step) {
  const t = getActiveTradition();
  const labels = [t.terms.guidedStep1, t.terms.guidedStep2, t.terms.guidedStep3];
  setText('guided-step-badge', `Etapa ${step} de 3 — ${labels[step - 1]}`);
  [1, 2, 3].forEach((n) => {
    document.getElementById(`guided-pane-${n}`)?.classList.toggle('active', n === step);
  });

  clearInterval(breathTimer);
  breathTimer = null;
  if (step === 1) {
    const circle = document.getElementById('breath-circle');
    const phases = [
      { cls: 'inhale', txt: 'Inspire calma...' },
      { cls: 'hold', txt: 'Sustente em paz...' },
      { cls: 'exhale', txt: 'Expire o peso...' }
    ];
    breathStep = 0;
    const tick = () => {
      const p = phases[breathStep % 3];
      if (circle) {
        circle.className = `breath-circle ${p.cls}`;
        circle.textContent = p.txt;
      }
      breathStep++;
    };
    tick();
    breathTimer = setInterval(tick, 4000);
  } else if (step === 3 && audioEnabled) {
    playBell();
  }
}

function finishGuided() {
  markPracticeDay();
  playBell();
  closeGuidedModal();
}

function showFb(el, msg, type) {
  if (!el) return;
  el.textContent = msg;
  el.className = `feedback ${type}`;
}

/* ── 11. BOOT ── */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeGuidedModal();
    if (currentTradition) closeChooser();
  }
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  });
}

(function init() {
  renderChooserGrid();
  const params = new URLSearchParams(window.location.search);
  const urlTrad = params.get('trad');
  let savedId = null;
  try { savedId = localStorage.getItem(STORAGE_KEYS.tradition); } catch (_) {}

  const initial = window.MORADA_TRADITIONS.find((t) => t.id === (urlTrad || savedId) && !t.redirectUrl);
  if (initial) {
    applyTradition(initial);
  } else {
    applyTradition(window.MORADA_TRADITIONS.find((t) => t.id === 'espiritualidade'));
    openChooser();
  }
})();
