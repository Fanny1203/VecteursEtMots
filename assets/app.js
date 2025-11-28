// Global embeddings store
let EMB_DIM = 0;
let EMB_MAP = new Map(); // word (lowercased) -> Float32Array
let EMB_AXES = null; // optional: array of 3 labels when dim == 3

function hasEmbeddingsLoaded() {
  return EMB_MAP.size > 0 && EMB_DIM > 0;
}

function initGamePage() {
  const btnNew = document.getElementById('game-new');
  const btnReveal = document.getElementById('game-reveal');
  const statusDiv = document.getElementById('game-status');
  const listDiv = document.getElementById('game-words');
  const form = document.getElementById('form-game');
  const formGuess = document.getElementById('form-guess');
  const historyDiv = document.getElementById('game-history');
  if (!btnNew || !btnReveal || !statusDiv || !listDiv || !form || !formGuess || !historyDiv) return;

  let gameWords = [];
  let secret = null;

  function renderWords() {
    if (!gameWords.length) {
      listDiv.innerHTML = '';
      return;
    }
    const items = gameWords.map(w => `<li>${escapeHtml(w)}</li>`).join('');
    listDiv.innerHTML = `<div style="max-height: 220px; overflow: auto; border: 1px solid #e2e8f0; border-radius: 8px; padding: .5rem; background: #fff;"><ul style="margin:0; padding-left:1.1rem;">${items}</ul></div>`;
  }

  function newGame() {
    if (!hasEmbeddingsLoaded()) {
      statusDiv.textContent = "Charger d'abord un modèle.";
      return;
    }
    const words = Array.from(EMB_MAP.keys());
    const onlyLower = words.filter(w => /^[a-z]+$/.test(w));
    if (onlyLower.length < 10) {
      statusDiv.textContent = "Vocabulaire insuffisant (>= 10 requis).";
      return;
    }
    for (let i = onlyLower.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = onlyLower[i]; onlyLower[i] = onlyLower[j]; onlyLower[j] = t;
    }
    gameWords = onlyLower.slice(0, 10).sort();
    const idx = Math.floor(Math.random() * gameWords.length);
    secret = gameWords[idx];
    historyDiv.innerHTML = '';
    statusDiv.textContent = "Jeu lancé. Choisissez des mots d'essai pour calculer dot(mot, x).";
    renderWords();
  }

  function appendHistory(probe, val) {
    const row = document.createElement('div');
    row.textContent = `${probe} ·  x = ${round4(val)}`;
    historyDiv.appendChild(row);
  }

  btnNew.addEventListener('click', () => newGame());
  btnReveal.addEventListener('click', () => {
    if (!secret) {
      statusDiv.textContent = 'Aucun jeu en cours.';
      return;
    }
    statusDiv.textContent = `Mot mystère: ${secret}`;
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!secret) {
      statusDiv.textContent = 'Lancez un nouveau jeu.';
      return;
    }
    const input = document.getElementById('probe-word');
    const probe = input.value.trim().toLowerCase();
    if (!probe) return;
    if (gameWords.includes(probe)) {
      statusDiv.textContent = "Interdit d'utiliser un mot de la liste.";
      return;
    }
    const vProbe = getVector(probe);
    const vSecret = getVector(secret);
    if (!vProbe) {
      statusDiv.textContent = "ce mot n'est pas dans le voc";
      return;
    }
    const val = dot(vProbe, vSecret);
    appendHistory(probe, val);
    input.value = '';
    input.focus();
  });

  document.addEventListener('embeddings:loaded', () => {
    gameWords = [];
    secret = null;
    listDiv.innerHTML = '';
    historyDiv.innerHTML = '';
    statusDiv.textContent = '';
  });

  formGuess.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!secret) {
      statusDiv.textContent = 'Lancez un nouveau jeu.';
      return;
    }
    const input = document.getElementById('guess-word');
    const guess = input.value.trim().toLowerCase();
    if (!guess) return;
    if (guess === secret) {
      statusDiv.textContent = `Bravo ! Vous avez trouvé: ${secret}`;
    } else {
      statusDiv.textContent = `Ce n'est pas le mot mystère.`;
    }
  });
}

function getDim() {
  return EMB_DIM;
}

function clearEmbeddings() {
  EMB_DIM = 0;
  EMB_MAP = new Map();
  EMB_AXES = null;
}

function notifyEmbeddingsLoaded(count, dim) {
  const evt = new CustomEvent('embeddings:loaded', { detail: { count, dim } });
  document.dispatchEvent(evt);
}

function loadEmbeddingsFromJSON(json) {
  // Expected format:
  // {
  //   "dim": 100,
  //   "vocab": [ { "word": "king", "vector": [..dim..] }, ... ]
  // }
  if (!json || typeof json !== 'object') {
    throw new Error('JSON invalide');
  }
  const dim = Number(json.dim);
  const vocab = Array.isArray(json.vocab) ? json.vocab : [];
  if (!dim || dim <= 0 || vocab.length === 0) {
    throw new Error('Mot absent du vocabulaire');
  }
  clearEmbeddings();
  EMB_DIM = dim;
  // Optional axes (only meaningful for dim == 3)
  if (Array.isArray(json.axes) && json.axes.length >= 3 && dim === 3) {
    EMB_AXES = [String(json.axes[0]), String(json.axes[1]), String(json.axes[2])];
  }
  for (const item of vocab) {
    if (!item || typeof item.word !== 'string' || !Array.isArray(item.vector)) continue;
    if (item.vector.length !== dim) continue;
    const w = item.word.toLowerCase();
    EMB_MAP.set(w, Float32Array.from(item.vector));
  }
  return { count: EMB_MAP.size, dim: EMB_DIM };
}

async function loadEmbeddingsFromFile(file) {
  const text = await file.text();
  const json = JSON.parse(text);
  return loadEmbeddingsFromJSON(json);
}

function getVector(word) {
  return EMB_MAP.get(word.toLowerCase());
}

// Generic loaders to avoid duplication
async function loadEmbeddingsFromUrl(url) {
  const res = await fetch(url);
  const json = await res.json();
  return loadEmbeddingsFromJSON(json);
}

function attachLoader(buttonEl, url, infoDiv) {
  if (!buttonEl) return;
  buttonEl.addEventListener('click', async () => {
    try {
      const { count, dim } = await loadEmbeddingsFromUrl(url);
      if (infoDiv) infoDiv.textContent = `Vocabulaire chargǸ, ${count} mots, dimension ${dim}.`;
      notifyEmbeddingsLoaded(count, dim);
    } catch (err) {
      if (infoDiv) infoDiv.textContent = `Echec du chargement: ${err.message}`;
    }
  });
}

// Math utilities
function dot(a, b) {
  const n = a.length;
  let s = 0.0;
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}

function norm(a) {
  return Math.sqrt(dot(a, a));
}

function cosine(a, b) {
  const na = norm(a);
  const nb = norm(b);
  if (na === 0 || nb === 0) return 0;
  return dot(a, b) / (na * nb);
}

function angleDegrees(cosVal) {
  // Clamp for numerical safety
  const c = Math.max(-1, Math.min(1, cosVal));
  return (Math.acos(c) * 180) / Math.PI;
}

function gram3(v1, v2, v3) {
  return [
    [dot(v1, v1), dot(v1, v2), dot(v1, v3)],
    [dot(v2, v1), dot(v2, v2), dot(v2, v3)],
    [dot(v3, v1), dot(v3, v2), dot(v3, v3)],
  ];
}

function det3(M) {
  // |a b c|
  // |d e f| = a(ei − fh) − b(di − fg) + c(dh − eg)
  // |g h i|
  const a = M[0][0], b = M[0][1], c = M[0][2];
  const d = M[1][0], e = M[1][1], f = M[1][2];
  const g = M[2][0], h = M[2][1], i = M[2][2];
  return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}

// Rendering helpers
function round4(x) {
  return Math.round(x * 1e4) / 1e4;
}
function round6(x) {
  return Math.round(x * 1e6) / 1e6;
}
function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
function renderError(msg) {
  return `<div class="error">${escapeHtml(msg)}</div>`;
}

// Render vector as a vertical table of first k components
function renderVectorColumn(v, k) {
  const rows = [];
  const limit = Math.min(k, v.length);
  for (let i = 0; i < limit; i++) {
    rows.push(`<tr><td class="idx">${i}</td><td class="val">${round4(v[i])}</td></tr>`);
  }
  return `
    <table class="vector-table">
      <thead><tr><th>i</th><th>value</th></tr></thead>
      <tbody>
        ${rows.join('')}
      </tbody>
    </table>
  `;
}

// Initializers for single-page UI
function initCommon() {
  const infoDiv = document.getElementById('emb-info');
  const selectEmb = document.getElementById('emb-select');
  const btnEmbLoad = document.getElementById('emb-load');

  
  // Dropdown + single load button
  if (selectEmb && btnEmbLoad) {
    btnEmbLoad.addEventListener('click', async () => {
      const url = selectEmb.value;
      if (!url) {
        if (infoDiv) infoDiv.textContent = 'Choisissez un modèle à charger.';
        return;
      }
      try {
        const { count, dim } = await loadEmbeddingsFromUrl(url);
        if (infoDiv) infoDiv.textContent = `Vocabulaire chargé, ${count} mots, dimension ${dim}.`;
        notifyEmbeddingsLoaded(count, dim);
      } catch (err) {
        if (infoDiv) infoDiv.textContent = `Echec du chargement: ${err.message}`;
      }
    });
  }
}

function initTwoWordsPage() {
  const formTwo = document.getElementById('form-two');
  const resultsTwo = document.getElementById('results-two');
  if (!formTwo || !resultsTwo) return;

  formTwo.addEventListener('submit', (e) => {
    e.preventDefault();
    const w1 = formTwo.querySelector('#word1').value.trim().toLowerCase();
    const w2 = formTwo.querySelector('#word2').value.trim().toLowerCase();
    const n = parseInt(formTwo.querySelector('#firstN').value, 10) || 10;

    if (!hasEmbeddingsLoaded()) {
      resultsTwo.innerHTML = renderError("Charger d'abord un modèle.");
      return;
    }
    const v1 = getVector(w1);
    const v2 = getVector(w2);
    if (!v1 || !v2) {
      const missing = [!v1 ? w1 : null, !v2 ? w2 : null].filter(Boolean).join(', ');
      resultsTwo.innerHTML = renderError(`Mot(s) absents du vocabulaire: ${missing}`);
      return;
    }

    const d = getDim();
    const k = Math.min(10, n, d);
    const dotVal = dot(v1, v2);
    const cosVal = cosine(v1, v2);
    const angle = angleDegrees(cosVal);

    resultsTwo.innerHTML = `
      <div class="grid-2">
        <div>
          <h3>Vecteur(${escapeHtml(w1)}) [premières composantes ${k}/${d}]</h3>
          ${renderVectorColumn(v1, k)}
        </div>
        <div>
          <h3>Vecteur(${escapeHtml(w2)}) [premières composantes ${k}/${d}]</h3>
          ${renderVectorColumn(v2, k)}
        </div>
      </div>
      <div class="metrics">
        <div><strong>Produit scalaire:</strong> ${round4(dotVal)}</div>
        <div><strong>Cosinus:</strong> ${round4(cosVal)}</div>
        <div><strong>Angle (deg):</strong> ${round4(angle)}</div>
      </div>
    `;
  });
}

function initThreeWordsPage() {
  const formThree = document.getElementById('form-three');
  const resultsThree = document.getElementById('results-three');
  if (!formThree || !resultsThree) return;

  formThree.addEventListener('submit', (e) => {
    e.preventDefault();
    const w1 = formThree.querySelector('#word1').value.trim().toLowerCase();
    const w2 = formThree.querySelector('#word2').value.trim().toLowerCase();
    const w3 = formThree.querySelector('#word3').value.trim().toLowerCase();
    const n = parseInt(formThree.querySelector('#firstN').value, 10) || 10;

    if (!hasEmbeddingsLoaded()) {
      resultsThree.innerHTML = renderError("Charger d'abord un modèle.");
      return;
    }
    const v1 = getVector(w1);
    const v2 = getVector(w2);
    const v3 = getVector(w3);
    const missing = [!v1 ? w1 : null, !v2 ? w2 : null, !v3 ? w3 : null].filter(Boolean);
    if (missing.length) {
      resultsThree.innerHTML = renderError(`Mot(s) absents du dictionnaire: ${missing.join(', ')}`);
      return;
    }

    const d = getDim();
    const k = Math.min(10, n, d);

    const G = gram3(v1, v2, v3);
    const detRaw = det3(G);
    const eps = 1e-12;
    const detG = Math.abs(detRaw) < eps ? 0 : detRaw;
    const volume = detG > 0 ? Math.sqrt(detG) : 0;

    resultsThree.innerHTML = `
      <div class="grid-3">
        <div>
          <h3>Vecteur(${escapeHtml(w1)}) [Premières composantes ${k}/${d}]</h3>
          ${renderVectorColumn(v1, k)}
        </div>
        <div>
          <h3>Vecteur(${escapeHtml(w2)}) [Premières composantes ${k}/${d}]</h3>
          ${renderVectorColumn(v2, k)}
        </div>
        <div>
          <h3>Vector(${escapeHtml(w3)}) [Premières composantes ${k}/${d}]</h3>
          ${renderVectorColumn(v3, k)}
        </div>
      </div>
      <div class="metrics">
        <div><strong>det(Gram):</strong> ${round6(detG)}</div>
        <div><strong>Volume = sqrt(det(Gram)):</strong> ${round6(volume)}</div>
      </div>
    `;
  });
}

function initTabs() {
  const linkTwo = document.getElementById('nav-two');
  const linkThree = document.getElementById('nav-three');
  const linkInfo = document.getElementById('nav-info');
  const linkGame = document.getElementById('nav-game');
  const sectionTwo = document.getElementById('section-two');
  const sectionThree = document.getElementById('section-three');
  const sectionInfo = document.getElementById('section-info');
  const sectionGame = document.getElementById('section-game');
  if (!linkTwo || !linkThree || !linkInfo || !linkGame || !sectionTwo || !sectionThree || !sectionInfo || !sectionGame) return;

  function show(which) {
    const allSections = [sectionTwo, sectionThree, sectionInfo, sectionGame];
    const allLinks = [linkTwo, linkThree, linkInfo, linkGame];
    const keyToSection = { two: sectionTwo, three: sectionThree, info: sectionInfo, game: sectionGame };
    const keyToLink = { two: linkTwo, three: linkThree, info: linkInfo, game: linkGame };
    allSections.forEach(s => s.classList.add('hidden'));
    allLinks.forEach(l => l.classList.remove('active'));
    keyToSection[which]?.classList.remove('hidden');
    keyToLink[which]?.classList.add('active');
  }

  linkTwo.addEventListener('click', (e) => { e.preventDefault(); show('two'); });
  linkThree.addEventListener('click', (e) => { e.preventDefault(); show('three'); });
  linkInfo.addEventListener('click', (e) => { e.preventDefault(); show('info'); });
  linkGame.addEventListener('click', (e) => { e.preventDefault(); show('game'); });
  show('two');
}

function initInfoPage() {
  const resultsInfo = document.getElementById('results-info');
  if (!resultsInfo) return;

  function render() {
    if (!hasEmbeddingsLoaded()) {
      resultsInfo.innerHTML = '<div class="muted">Aucun modèle chargé.</div>';
      return;
    }
    const count = EMB_MAP.size;
    const dim = getDim();
    const words = Array.from(EMB_MAP.keys()).sort();
    const wordItems = words.map(w => `<li>${escapeHtml(w)}</li>`).join('');
    resultsInfo.innerHTML = `
      <div class="metrics">
        <div><strong>Nombre de mots:</strong> ${count}</div>
        <div><strong>Dimension:</strong> ${dim}</div>
        <div><button id="download-json" type="button">Télécharger le JSON</button></div>
      </div>
      <div class=\"viz3d\" style=\"margin-top:.75rem;\">
        <h3>Visualisation 3D</h3>
        <div class=\"row\" style=\"align-items:center;\">
          <label>
            N max
            <input type=\"number\" id=\"viz-nmax\" value=\"1000\" min=\"10\" step=\"10\" />
          </label>
          <button id=\"viz-project\" type=\"button\">Projeter (PCA)</button>
          ${dim === 3 ? `
          <label style=\"margin-left:.5rem;\">
            <span>Afficher les axes</span>
            <input type=\"checkbox\" id=\"viz-axes\" checked />
          </label>
          ` : ''}
        </div>
        <div id=\"viz-status\" class=\"muted\"></div>
        <canvas id=\"viz-canvas\" width=\"800\" height=\"360\" style=\"width:100%; height:360px; border: 1px solid #e2e8f0; border-radius:8px; background:#fff; display:block; margin-top:.5rem;\"></canvas>
      </div>
      <h3>Tous les mots</h3>
      <div style="max-height: 360px; overflow: auto; border: 1px solid #e2e8f0; border-radius: 8px; padding: .5rem; background: #fff;">
        <ul style="margin: 0; padding-left: 1.1rem;">
          ${wordItems}
        </ul>
      </div>
    `;

    const btn = resultsInfo.querySelector('#download-json');
    if (btn) {
      btn.addEventListener('click', () => {
        downloadCurrentEmbeddings();
      });
    }

    // Visualization wiring
    const canvas = resultsInfo.querySelector('#viz-canvas');
    const status = resultsInfo.querySelector('#viz-status');
    const nmaxInput = resultsInfo.querySelector('#viz-nmax');
    const btnProject = resultsInfo.querySelector('#viz-project');
    const axesToggle = resultsInfo.querySelector('#viz-axes');
    if (!(canvas && status && nmaxInput && btnProject)) return;

    const ctx = canvas.getContext('2d');
    const state = { points: [], yaw: 0.6, pitch: 0.4, dist: 5, scale: 1, hoverIdx: -1, dragging: false, lastX: 0, lastY: 0 };

    function project3Dto2D(x, y, z, yaw, pitch, dist) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      let xr =  cy * x + sy * z;
      let zr = -sy * x + cy * z;
      let yr =  cp * y - sp * zr;
      zr =  sp * y + cp * zr;
      const f = 1.2;
      const zz = zr + dist;
      const s = f / (zz > 0.1 ? zz : 0.1);
      return { X: xr * s, Y: yr * s, depth: zz };
    }

    function renderFrame() {
      const w = canvas.clientWidth | 0;
      const h = canvas.clientHeight | 0;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2, cy = canvas.height / 2;
      const proj = [];
      for (let i = 0; i < state.points.length; i++) {
        const p = state.points[i];
        const pr = project3Dto2D(p.x, p.y, p.z, state.yaw, state.pitch, state.dist);
        proj.push({ i, X: cx + pr.X * state.scale * cx * 0.9, Y: cy - pr.Y * state.scale * cx * 0.9, depth: pr.depth });
      }
      proj.sort((a,b) => b.depth - a.depth);
      // Axes (only when native dim=3 and toggle is on and labels exist)
      if (getDim() === 3 && axesToggle && axesToggle.checked && Array.isArray(EMB_AXES)) {
        // compute min/max per axis from points
        let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity;
        for (const p of state.points) {
          if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
          if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
        }
        function drawAxis(ax, ay, az, bx, by, bz, color, label) {
          const A = project3Dto2D(ax, ay, az, state.yaw, state.pitch, state.dist);
          const B = project3Dto2D(bx, by, bz, state.yaw, state.pitch, state.dist);
          const AX = cx + A.X * state.scale * cx * 0.9; const AY = cy - A.Y * state.scale * cx * 0.9;
          const BX = cx + B.X * state.scale * cx * 0.9; const BY = cy - B.Y * state.scale * cx * 0.9;
          ctx.strokeStyle = color; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(AX, AY); ctx.lineTo(BX, BY); ctx.stroke();
          // label near B
          ctx.fillStyle = color; ctx.font = '12px system-ui, sans-serif'; ctx.fillText(label, BX + 6, BY - 2);
        }
        drawAxis(minX, 0, 0, maxX, 0, 0, '#ef4444', EMB_AXES[0] || 'X');
        drawAxis(0, minY, 0, 0, maxY, 0, '#10b981', EMB_AXES[1] || 'Y');
        drawAxis(0, 0, minZ, 0, 0, maxZ, '#3b82f6', EMB_AXES[2] || 'Z');
      }
      ctx.fillStyle = '#1f2937';
      for (const q of proj) { ctx.beginPath(); ctx.arc(q.X, q.Y, 3, 0, Math.PI*2); ctx.fill(); }
      if (state.hoverIdx >= 0 && state.hoverIdx < state.points.length) {
        const idx = state.hoverIdx;
        const p3 = state.points[idx];
        const pr = project3Dto2D(p3.x, p3.y, p3.z, state.yaw, state.pitch, state.dist);
        const X = cx + pr.X * state.scale * cx * 0.9;
        const Y = cy - pr.Y * state.scale * cx * 0.9;
        const label = state.points[idx].word;
        const pad = 4; ctx.font = '12px system-ui, sans-serif';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(X + 6 - pad, Y - 14 - pad, tw + pad*2, 16 + pad*2, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#111827'; ctx.fillText(label, X + 6, Y - 2);
      }
    }

    function pickNearest(mx, my) {
      const cx = canvas.width / 2, cy = canvas.height / 2;
      let best = -1, bestD2 = 1e18;
      for (let i = 0; i < state.points.length; i++) {
        const p = state.points[i];
        const pr = project3Dto2D(p.x, p.y, p.z, state.yaw, state.pitch, state.dist);
        const X = cx + pr.X * state.scale * cx * 0.9;
        const Y = cy - pr.Y * state.scale * cx * 0.9;
        const dx = X - mx, dy = Y - my; const d2 = dx*dx + dy*dy;
        if (d2 < bestD2) { bestD2 = d2; best = i; }
      }
      state.hoverIdx = bestD2 < 400 ? best : -1; // 20px radius
      renderFrame();
    }

    canvas.addEventListener('mousedown', (e) => { state.dragging = true; state.lastX = e.offsetX; state.lastY = e.offsetY; });
    window.addEventListener('mouseup', () => { state.dragging = false; });
    canvas.addEventListener('mousemove', (e) => {
      if (state.dragging) {
        const dx = e.offsetX - state.lastX; const dy = e.offsetY - state.lastY;
        state.lastX = e.offsetX; state.lastY = e.offsetY;
        state.yaw += dx * 0.005; state.pitch += dy * 0.005;
        const lim = Math.PI/2 - 0.05; if (state.pitch > lim) state.pitch = lim; if (state.pitch < -lim) state.pitch = -lim;
        renderFrame();
      } else {
        pickNearest(e.offsetX, e.offsetY);
      }
    });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const f = Math.exp(-e.deltaY * 0.001); state.dist *= f; if (state.dist < 0.5) state.dist = 0.5; if (state.dist > 1e6) state.dist = 1e6; renderFrame(); }, { passive: false });
    window.addEventListener('resize', renderFrame);
    if (axesToggle) axesToggle.addEventListener('change', renderFrame);

    function normalize(v) { let s=0.0; for (let i=0;i<v.length;i++) s+=v[i]*v[i]; s=Math.sqrt(s)||1; for (let i=0;i<v.length;i++) v[i]/=s; }
    function copyNormalize(src, dst) { let s=0.0; for (let i=0;i<src.length;i++) s+=src[i]*src[i]; s=Math.sqrt(s)||1; for (let i=0;i<src.length;i++) dst[i]=src[i]/s; }
    function l2diff(a,b){ let s=0.0; for(let i=0;i<a.length;i++){ const d=a[i]-b[i]; s+=d*d; } return Math.sqrt(s); }
    function rayleigh(A,v,d){ let s=0.0; for(let i=0;i<d;i++){ let t=0.0; const row=i*d; for(let j=0;j<d;j++) t += A[row+j]*v[j]; s += v[i]*t; } return s; }
    function powerIter(A,d,maxIter,tol){ const v=new Float64Array(d); for(let i=0;i<d;i++) v[i]=Math.random()-0.5; normalize(v); const Av=new Float64Array(d); let ch=Infinity; for(let it=0; it<maxIter && ch>tol; it++){ for(let i=0;i<d;i++){ let s=0.0; const row=i*d; for(let j=0;j<d;j++) s += A[row+j]*v[j]; Av[i]=s; } const old=v.slice(); copyNormalize(Av,v); ch=l2diff(old,v);} return v; }
    function pcaTopK(C,d,k){ const V=new Float64Array(d*k); const A=C.slice(); for(let c=0;c<k;c++){ const v=powerIter(A,d,200,1e-6); const lambda=rayleigh(A,v,d); for(let j=0;j<d;j++) V[j*k+c]=v[j]; for(let i=0;i<d;i++){ const vi=v[i]; const row=i*d; for(let j=0;j<d;j++) A[row+j]-=lambda*vi*v[j]; } } return V; }
    function dotRowVec(X,row,d,V,col){ let s=0.0; for(let j=0;j<d;j++) s+=X[row*d+j]*V[j*3+col]; return s; }

    async function computePCAPoints(nmax) {
      const N = Math.min(nmax, EMB_MAP.size);
      const d = getDim();
      const entries = Array.from(EMB_MAP.entries()).slice(0, N);
      const X = new Float64Array(N*d);
      const mean = new Float64Array(d);
      for (let i=0;i<N;i++){ const v = entries[i][1]; for (let j=0;j<d;j++) mean[j]+=v[j]; }
      for (let j=0;j<d;j++) mean[j]/=N;
      for (let i=0;i<N;i++){ const v = entries[i][1]; for (let j=0;j<d;j++) X[i*d+j]=v[j]-mean[j]; }
      const C = new Float64Array(d*d);
      for (let a=0;a<d;a++){ for (let b=a;b<d;b++){ let s=0.0; for (let i=0;i<N;i++) s += X[i*d+a]*X[i*d+b]; s/=N; C[a*d+b]=s; C[b*d+a]=s; } }
      const V = pcaTopK(C,d,3);
      const pts = [];
      for (let i=0;i<N;i++){
        const w = entries[i][0];
        const x = dotRowVec(X,i,d,V,0);
        const y = dotRowVec(X,i,d,V,1);
        const z = dotRowVec(X,i,d,V,2);
        pts.push({ word: w, x, y, z });
      }
      return pts;
    }

    async function runProjection(useRawIf3D) {
      const d = getDim();
      const nmax = Math.max(10, parseInt(nmaxInput.value || '1000', 10));
      status.textContent = 'Calcul en cours…'; await Promise.resolve();
      let pts;
      if (useRawIf3D && d === 3) {
        const entries = Array.from(EMB_MAP.entries()).slice(0, Math.min(nmax, EMB_MAP.size));
        pts = entries.map(([w,v]) => ({ word: w, x: v[0], y: v[1], z: v[2] }));
      } else {
        pts = await computePCAPoints(nmax);
      }
      state.points = pts; state.hoverIdx = -1; renderFrame();
      status.textContent = `${pts.length} mots projetés en 3D` + (d === 3 && useRawIf3D ? ' (dimension native 3)' : ' (PCA)');
    }

    btnProject.addEventListener('click', () => runProjection(false));
    if (dim === 3) runProjection(true);
  }

  document.addEventListener('embeddings:loaded', () => render());
  render();
}

window.initCommon = initCommon;
window.initTwoWordsPage = initTwoWordsPage;
window.initThreeWordsPage = initThreeWordsPage;
window.initTabs = initTabs;
window.initInfoPage = initInfoPage;
window.initGamePage = initGamePage;

function downloadCurrentEmbeddings() {
  if (!hasEmbeddingsLoaded()) return;
  const dim = getDim();
  const vocab = [];
  for (const [word, vec] of EMB_MAP.entries()) {
    vocab.push({ word, vector: Array.from(vec) });
  }
  const json = JSON.stringify({ dim, vocab });
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'embeddings.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
