/* ==========================================================================
   Arju Ali — Interactive Spider-Web Portfolio Engine
   Buttery GPU scroll interpolation, delta-clamped canvas physics,
   mobile-safe skill graph, command palette, and smooth micro-interactions.
   ========================================================================== */

(function () {
  'use strict';

  const root = document.documentElement;
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  /* ------------------------------------------------------------------------
     State & Persistence
     ------------------------------------------------------------------------ */
  const state = {
    theme: localStorage.getItem('arju-theme') || 'dark',
    motion: localStorage.getItem('arju-motion') !== null
      ? localStorage.getItem('arju-motion') === 'true'
      : !prefersReduced
  };

  root.setAttribute('data-theme', state.theme);

  const motionBtn = document.getElementById('motion-toggle');
  const themeBtn = document.getElementById('theme-toggle');
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function updateMotionBtn() {
    if (motionBtn) {
      motionBtn.setAttribute('aria-pressed', String(state.motion));
      motionBtn.title = state.motion ? 'Pause web animation' : 'Resume web animation';
    }
  }
  updateMotionBtn();

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', state.theme);
      localStorage.setItem('arju-theme', state.theme);
      drawSkillWeb();
      if (!state.motion) drawBackgroundWeb(true, 1);
      showToast(state.theme === 'dark' ? 'Dark theme active' : 'Light theme active');
    });
  }

  if (motionBtn) {
    motionBtn.addEventListener('click', () => {
      state.motion = !state.motion;
      localStorage.setItem('arju-motion', String(state.motion));
      updateMotionBtn();
      if (state.motion) {
        startWebLoop();
        showToast('Animation resumed');
      } else {
        cancelAnimationFrame(webRaf);
        ripples = [];
        drawBackgroundWeb(true, 1);
        showToast('Static mode active');
      }
    });
  }

  /* ------------------------------------------------------------------------
     1. Delta-Clamped Living Spider-Web Canvas
     ------------------------------------------------------------------------ */
  const canvas = document.getElementById('web-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let webNodes = [];
  let ripples = [];
  let pointer = { x: -9999, y: -9999, active: false };
  let haloPos = { x: -9999, y: -9999 };
  let webRaf = null;
  let lastFrame = performance.now();
  let time = 0;

  function resizeWebCanvas(forceNodes = false) {
    if (!canvas || !ctx) return;
    const newW = window.innerWidth;
    const newH = window.innerHeight;
    const widthChanged = Math.abs(newW - width) > 24;

    width = newW;
    height = newH;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Avoid scrambling nodes when mobile URL bar resizes only height
    if (forceNodes || widthChanged || webNodes.length === 0) {
      const targetCount = width < 520 ? 22 : width < 1024 ? 38 : 54;
      webNodes = [];
      for (let i = 0; i < targetCount; i++) {
        webNodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.34,
          vy: (Math.random() - 0.5) * 0.34,
          r: 1.3 + Math.random() * 1.6,
          hue: i % 5 === 0 ? 'amber' : i % 7 === 0 ? 'emerald' : 'cyan'
        });
      }
    }
    if (!state.motion) drawBackgroundWeb(true, 1);
  }

  function palette() {
    if (state.theme === 'light') {
      return {
        silk: 'rgba(15, 23, 42, ',
        cyan: 'rgba(8, 145, 178, ',
        amber: 'rgba(217, 119, 6, ',
        emerald: 'rgba(5, 150, 105, '
      };
    }
    return {
      silk: 'rgba(148, 163, 184, ',
      cyan: 'rgba(34, 211, 238, ',
      amber: 'rgba(245, 158, 11, ',
      emerald: 'rgba(16, 185, 129, '
    };
  }

  function drawStaticGeometricWeb(p) {
    const cx = width * 0.88;
    const cy = height * 0.14;
    const maxR = Math.min(width, height) * 0.6;
    const spokes = 12;
    const rings = 5;

    ctx.save();
    ctx.lineWidth = 0.7;

    for (let i = 0; i < spokes; i++) {
      const ang = (i / spokes) * Math.PI * 2 + time * 0.00014;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
      ctx.strokeStyle = p.cyan + '0.07)';
      ctx.stroke();
    }

    for (let r = 1; r <= rings; r++) {
      const radius = (r / rings) * maxR;
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const ang = (i / spokes) * Math.PI * 2 + time * 0.00014;
        const px = cx + Math.cos(ang) * radius;
        const py = cy + Math.sin(ang) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else {
          const prevAng = ((i - 1) / spokes) * Math.PI * 2 + time * 0.00014;
          const midAng = (prevAng + ang) * 0.5;
          const sag = radius * 0.94;
          ctx.quadraticCurveTo(cx + Math.cos(midAng) * sag, cy + Math.sin(midAng) * sag, px, py);
        }
      }
      ctx.strokeStyle = p.silk + (state.theme === 'light' ? '0.06)' : '0.055)');
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBackgroundWeb(staticOnly, dtScale) {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const p = palette();

    drawStaticGeometricWeb(p);

    const linkDist = width < 520 ? 110 : 150;
    const cursorDist = 180;

    if (!staticOnly) {
      time += 16 * dtScale;
      for (const n of webNodes) {
        n.x += n.vx * dtScale;
        n.y += n.vy * dtScale;

        if (n.x < -16) n.x = width + 16;
        if (n.x > width + 16) n.x = -16;
        if (n.y < -16) n.y = height + 16;
        if (n.y > height + 16) n.y = -16;

        for (const rip of ripples) {
          const dx = n.x - rip.x;
          const dy = n.y - rip.y;
          const d = Math.hypot(dx, dy);
          const band = Math.abs(d - rip.r);
          if (band < 26 && d > 0.1) {
            const push = (1 - band / 26) * 0.38 * rip.alpha * dtScale;
            n.x += (dx / d) * push;
            n.y += (dy / d) * push;
          }
        }
      }
    }

    for (let i = 0; i < webNodes.length; i++) {
      const a = webNodes[i];
      for (let j = i + 1; j < webNodes.length; j++) {
        const b = webNodes[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < linkDist) {
          const alpha = (1 - d / linkDist) * (state.theme === 'light' ? 0.14 : 0.16);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = (a.hue === 'amber' || b.hue === 'amber')
            ? p.amber + (alpha * 0.85) + ')'
            : p.cyan + alpha + ')';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }

      if (pointer.active && !isTouch) {
        const cd = Math.hypot(a.x - pointer.x, a.y - pointer.y);
        if (cd < cursorDist) {
          const alpha = (1 - cd / cursorDist) * 0.45;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.strokeStyle = a.hue === 'amber' ? p.amber + alpha + ')' : p.cyan + alpha + ')';
          ctx.lineWidth = 1.05;
          ctx.stroke();
        }
      }

      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fillStyle = a.hue === 'amber'
        ? p.amber + '0.62)'
        : a.hue === 'emerald'
          ? p.emerald + '0.6)'
          : p.cyan + '0.54)';
      ctx.fill();
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rip = ripples[i];
      ctx.beginPath();
      ctx.arc(rip.x, rip.y, rip.r, 0, Math.PI * 2);
      ctx.strokeStyle = p.cyan + (rip.alpha * 0.42) + ')';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      rip.r += 5.2 * dtScale;
      rip.alpha -= 0.018 * dtScale;
      if (rip.alpha <= 0) ripples.splice(i, 1);
    }
  }

  function startWebLoop() {
    cancelAnimationFrame(webRaf);
    lastFrame = performance.now();
    function tick(now) {
      if (!state.motion) return;
      const dt = Math.min(40, Math.max(4, now - lastFrame));
      lastFrame = now;
      drawBackgroundWeb(false, dt / 16.667);
      webRaf = requestAnimationFrame(tick);
    }
    webRaf = requestAnimationFrame(tick);
  }

  resizeWebCanvas(true);
  let resizeRaf = null;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      resizeWebCanvas(false);
      drawSkillWeb();
      updateScrollTargets();
    });
  });

  if (state.motion) startWebLoop();
  else drawBackgroundWeb(true, 1);

  /* Smooth Cursor Halo Lerp */
  const cursorHalo = document.getElementById('cursor-halo');
  if (!isTouch && cursorHalo) {
    window.addEventListener('pointermove', (e) => {
      if (!pointer.active) {
        haloPos.x = e.clientX;
        haloPos.y = e.clientY;
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      cursorHalo.style.opacity = '1';
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
      pointer.active = false;
      cursorHalo.style.opacity = '0';
    });

    function animateHalo() {
      if (pointer.active) {
        haloPos.x += (pointer.x - haloPos.x) * 0.14;
        haloPos.y += (pointer.y - haloPos.y) * 0.14;
        cursorHalo.style.transform = `translate3d(${haloPos.x.toFixed(1)}px, ${haloPos.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
      requestAnimationFrame(animateHalo);
    }
    requestAnimationFrame(animateHalo);
  }

  window.addEventListener('click', (e) => {
    if (!state.motion) return;
    if (e.target.closest('input, textarea, .cmd-modal, button, a')) return;
    ripples.push({ x: e.clientX, y: e.clientY, r: 8, alpha: 0.9 });
    if (ripples.length > 4) ripples.shift();
  });

  /* ------------------------------------------------------------------------
     2. Mobile-Safe Interactive Skill Spider-Web Graph
     ------------------------------------------------------------------------ */
  const skillCanvas = document.getElementById('skill-web-canvas');
  const sCtx = skillCanvas ? skillCanvas.getContext('2d') : null;

  const SKILL_GROUPS = {
    lang: { label: 'LANGUAGES', color: '#f59e0b', soft: 'rgba(245,158,11,0.16)' },
    cloud: { label: 'CLOUD & DATA', color: '#22d3ee', soft: 'rgba(34,211,238,0.16)' },
    obs: { label: 'OBSERVABILITY', color: '#10b981', soft: 'rgba(16,185,129,0.16)' },
    core: { label: 'CORE', color: '#a78bfa', soft: 'rgba(167,139,250,0.16)' }
  };

  const SKILLS = [
    { id: 'java', label: 'Java', group: 'lang', ring: 0.36, angle: -90, linked: ['spring', 'aws', 'dsa', 'mysql'], companies: ['Shell EV', 'Amazon', 'Route Finder'], desc: 'Core production language across EV billing workflows, Amazon Egypt BNPL payments, CBCC integration, and Android apps.' },
    { id: 'python', label: 'Python', group: 'lang', ring: 0.65, angle: -56, linked: ['aws', 'dialogflow', 'qa'], companies: ['Optum', 'Shell EV'], desc: 'Built automated scheduled reporting pipelines at Optum, cutting manual work by 80%.' },
    { id: 'cpp', label: 'C / C++', group: 'lang', ring: 0.85, angle: -115, linked: ['dsa'], companies: ['NIT Silchar', 'Codeforces', 'CodeChef'], desc: 'Primary competitive programming language behind Top 50 in HackerEarth August Circuits.' },

    { id: 'aws', label: 'AWS', group: 'cloud', ring: 0.38, angle: 50, linked: ['java', 'dynamodb', 'cloudwatch', 'k8s'], companies: ['Amazon', 'Shell EV'], desc: 'Lambda, S3, CloudFront, DynamoDB, and CloudWatch for serverless and high-reliability cloud systems.' },
    { id: 'dynamodb', label: 'DynamoDB', group: 'cloud', ring: 0.84, angle: -34, linked: ['aws', 'mysql'], companies: ['Amazon'], desc: 'Scalable NoSQL persistence supporting Amazon marketplace payment workflows.' },
    { id: 'mysql', label: 'MySQL', group: 'cloud', ring: 0.65, angle: 12, linked: ['java', 'dynamodb', 'firebase'], companies: ['Shell EV', 'Optum', 'Dual Snake'], desc: 'Relational databases, safe self-serve query tooling with PII masking, and leaderboard persistence.' },
    { id: 'k8s', label: 'Kubernetes', group: 'cloud', ring: 0.84, angle: 44, linked: ['aws', 'dynatrace', 'waf'], companies: ['Shell EV'], desc: 'Supports incident triage, release health checks, and service resilience.' },
    { id: 'firebase', label: 'Firebase', group: 'cloud', ring: 0.84, angle: 196, linked: ['mysql', 'java'], companies: ['Let’s Chat'], desc: 'Realtime Database, Cloud Storage, and Cloud Messaging for instant mobile chat.' },

    { id: 'dynatrace', label: 'Dynatrace', group: 'obs', ring: 0.38, angle: 128, linked: ['cloudwatch', 'k8s', 'waf'], companies: ['Shell EV'], desc: 'SKY & Stream observability dashboards with real-time alerts cutting anomaly detection time by 40%.' },
    { id: 'cloudwatch', label: 'CloudWatch', group: 'obs', ring: 0.65, angle: 88, linked: ['aws', 'dynatrace'], companies: ['Shell EV', 'Amazon'], desc: 'Metric alarms, log tracing, and post-release message-queue spike diagnostics.' },
    { id: 'waf', label: 'WAF / Sec', group: 'obs', ring: 0.65, angle: 162, linked: ['dynatrace', 'spring'], companies: ['Shell EV'], desc: 'Resolved WAF blocks on Apple CDN & Google-bot deep links; built SSO & PII-masked query tooling.' },
    { id: 'qa', label: 'Selenium', group: 'obs', ring: 0.85, angle: 122, linked: ['python', 'spring'], companies: ['Amazon', 'Optum'], desc: 'Automated QA with Selenium and Cucumber BDD, accelerating test cycles by 40%.' },

    { id: 'spring', label: 'Spring Boot', group: 'core', ring: 0.38, angle: -18, linked: ['java', 'waf', 'mysql'], companies: ['Shell EV', 'Amazon'], desc: 'Microservices, internal Query Execution APIs, and EV pricing/billing workflows.' },
    { id: 'dsa', label: 'DSA', group: 'core', ring: 0.38, angle: 198, linked: ['java', 'cpp', 'dialogflow'], companies: ['CodeChef 1741', 'Route Finder'], desc: 'Graphs, DP, and optimization applied in TSP routing and payment card generation algorithms.' },
    { id: 'dialogflow', label: 'Dialogflow', group: 'core', ring: 0.65, angle: -138, linked: ['python', 'dsa'], companies: ['Optum'], desc: 'Help Desk chatbot saving 200+ support work hours every month.' }
  ];

  let selectedSkillId = 'java';
  let hoveredSkillId = null;
  let skillPositions = [];

  const quickPillsContainer = document.getElementById('skill-quick-pills');
  const inspectorGroup = document.getElementById('inspector-group');
  const inspectorTitle = document.getElementById('inspector-title');
  const inspectorDesc = document.getElementById('inspector-desc');
  const inspectorChips = document.getElementById('inspector-chips');

  function updateInspector(skillId) {
    const s = SKILLS.find((x) => x.id === skillId);
    if (!s || !inspectorTitle) return;
    const g = SKILL_GROUPS[s.group];

    inspectorGroup.textContent = g.label;
    inspectorGroup.style.color = g.color;
    inspectorGroup.style.background = g.soft;
    inspectorTitle.textContent = s.label;
    inspectorDesc.textContent = s.desc;

    inspectorChips.innerHTML = '';
    for (const c of s.companies) {
      const chip = document.createElement('span');
      chip.className = 'conn-chip';
      chip.style.borderColor = g.color;
      chip.textContent = c;
      inspectorChips.appendChild(chip);
    }

    if (quickPillsContainer) {
      quickPillsContainer.querySelectorAll('.quick-skill-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.skill === skillId);
      });
    }
  }

  if (quickPillsContainer) {
    SKILLS.forEach((s) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'quick-skill-btn';
      b.dataset.skill = s.id;
      b.textContent = s.label;
      b.addEventListener('click', () => {
        selectedSkillId = s.id;
        updateInspector(s.id);
        drawSkillWeb();
      });
      quickPillsContainer.appendChild(b);
    });
  }

  function drawSkillWeb() {
    if (!skillCanvas || !sCtx) return;
    const parent = skillCanvas.parentElement;
    const availableW = parent ? Math.max(260, parent.clientWidth - 18) : 560;
    const w = Math.min(600, availableW);
    const isNarrow = w < 430;
    const h = Math.round(isNarrow ? Math.max(300, w * 0.94) : Math.min(470, w * 0.8));
    const localDpr = Math.min(window.devicePixelRatio || 1, 2);

    skillCanvas.width = Math.floor(w * localDpr);
    skillCanvas.height = Math.floor(h * localDpr);
    skillCanvas.style.width = w + 'px';
    skillCanvas.style.height = h + 'px';
    sCtx.setTransform(localDpr, 0, 0, localDpr, 0, 0);

    const cx = w / 2;
    const cy = h / 2;
    // Extra breathing room on narrow screens so labels never clip off edges
    const maxR = Math.min(w, h) * (isNarrow ? 0.37 : 0.42);
    const isLight = state.theme === 'light';
    const activeId = hoveredSkillId || selectedSkillId;
    const activeSkill = SKILLS.find((s) => s.id === activeId);
    const linkedSet = new Set(activeSkill ? activeSkill.linked : []);

    sCtx.clearRect(0, 0, w, h);

    // Spider-web concentric rings
    const rings = [0.38, 0.65, 0.86];
    const spokes = 8;
    for (const rf of rings) {
      const r = rf * maxR;
      sCtx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a = (i / spokes) * Math.PI * 2 - Math.PI / 2;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) sCtx.moveTo(x, y);
        else {
          const prevA = ((i - 1) / spokes) * Math.PI * 2 - Math.PI / 2;
          const midA = (prevA + a) / 2;
          sCtx.quadraticCurveTo(cx + Math.cos(midA) * r * 0.94, cy + Math.sin(midA) * r * 0.94, x, y);
        }
      }
      sCtx.strokeStyle = isLight ? 'rgba(15,23,42,0.09)' : 'rgba(148,163,184,0.13)';
      sCtx.lineWidth = 1;
      sCtx.stroke();
    }

    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2 - Math.PI / 2;
      sCtx.beginPath();
      sCtx.moveTo(cx, cy);
      sCtx.lineTo(cx + Math.cos(a) * maxR * 0.9, cy + Math.sin(a) * maxR * 0.9);
      sCtx.strokeStyle = isLight ? 'rgba(15,23,42,0.07)' : 'rgba(148,163,184,0.1)';
      sCtx.stroke();
    }

    skillPositions = SKILLS.map((s) => {
      const rad = (s.angle * Math.PI) / 180;
      return {
        skill: s,
        x: cx + Math.cos(rad) * maxR * s.ring,
        y: cy + Math.sin(rad) * maxR * s.ring
      };
    });

    const posMap = new Map(skillPositions.map((p) => [p.skill.id, p]));

    for (const p of skillPositions) {
      for (const targetId of p.skill.linked) {
        const t = posMap.get(targetId);
        if (!t) continue;
        const isHi = p.skill.id === activeId || targetId === activeId;
        sCtx.beginPath();
        sCtx.moveTo(p.x, p.y);
        sCtx.lineTo(t.x, t.y);
        if (isHi) {
          sCtx.strokeStyle = SKILL_GROUPS[activeSkill.group].color;
          sCtx.globalAlpha = 0.78;
          sCtx.lineWidth = 2;
        } else {
          sCtx.strokeStyle = isLight ? 'rgba(15,23,42,0.09)' : 'rgba(148,163,184,0.12)';
          sCtx.globalAlpha = 1;
          sCtx.lineWidth = 0.9;
        }
        sCtx.stroke();
      }
    }
    sCtx.globalAlpha = 1;

    // Hub
    const hubR = isNarrow ? 18 : 22;
    sCtx.beginPath();
    sCtx.arc(cx, cy, hubR, 0, Math.PI * 2);
    sCtx.fillStyle = isLight ? '#ffffff' : '#0d1322';
    sCtx.fill();
    sCtx.lineWidth = 2;
    sCtx.strokeStyle = isLight ? '#0891b2' : '#22d3ee';
    sCtx.stroke();
    sCtx.fillStyle = isLight ? '#0f172a' : '#eef2ff';
    sCtx.font = `700 ${isNarrow ? 8.5 : 10}px "Space Grotesk", system-ui, sans-serif`;
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    sCtx.fillText('STACK', cx, cy);

    // Nodes + edge-clamped labels
    const padX = isNarrow ? 34 : 44;
    const padY = 16;

    for (const p of skillPositions) {
      const s = p.skill;
      const g = SKILL_GROUPS[s.group];
      const isActive = s.id === activeId;
      const isLinked = linkedSet.has(s.id);
      const nodeR = isActive ? (isNarrow ? 9 : 10.5) : isLinked ? (isNarrow ? 7 : 8) : (isNarrow ? 5.5 : 6.2);

      if (isActive) {
        sCtx.beginPath();
        sCtx.arc(p.x, p.y, nodeR + 8, 0, Math.PI * 2);
        sCtx.fillStyle = g.soft;
        sCtx.fill();
      }

      sCtx.beginPath();
      sCtx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
      sCtx.fillStyle = isActive || isLinked ? g.color : (isLight ? '#ffffff' : '#11192e');
      sCtx.fill();
      sCtx.lineWidth = isActive ? 2.2 : 1.6;
      sCtx.strokeStyle = g.color;
      sCtx.stroke();

      const rawLabelY = p.y > cy + maxR * 0.16 ? p.y + nodeR + 12 : p.y - nodeR - 11;
      const labelX = Math.max(padX, Math.min(w - padX, p.x));
      const labelY = Math.max(padY, Math.min(h - padY, rawLabelY));
      const fs = isNarrow ? (isActive ? 10.5 : 9.5) : (isActive ? 12 : 11);

      sCtx.font = `${isActive ? 700 : 500} ${fs}px "Inter", system-ui, sans-serif`;
      sCtx.fillStyle = isActive
        ? (isLight ? '#0f172a' : '#ffffff')
        : (isLinked ? (isLight ? '#1e293b' : '#e2e8f0') : (isLight ? '#64748b' : '#94a3b8'));
      sCtx.fillText(s.label, labelX, labelY);
    }
  }

  if (skillCanvas) {
    function getSkillHit(clientX, clientY) {
      const rect = skillCanvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      let closest = null;
      let minD = 30;
      for (const p of skillPositions) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < minD) {
          minD = d;
          closest = p.skill;
        }
      }
      return closest;
    }

    skillCanvas.addEventListener('pointermove', (e) => {
      if (isTouch) return;
      const hit = getSkillHit(e.clientX, e.clientY);
      const next = hit ? hit.id : null;
      if (next !== hoveredSkillId) {
        hoveredSkillId = next;
        skillCanvas.style.cursor = hit ? 'pointer' : 'default';
        updateInspector(hit ? hit.id : selectedSkillId);
        drawSkillWeb();
      }
    });

    skillCanvas.addEventListener('pointerleave', () => {
      if (hoveredSkillId !== null) {
        hoveredSkillId = null;
        updateInspector(selectedSkillId);
        drawSkillWeb();
      }
    });

    skillCanvas.addEventListener('click', (e) => {
      const hit = getSkillHit(e.clientX, e.clientY);
      if (hit) {
        selectedSkillId = hit.id;
        updateInspector(hit.id);
        drawSkillWeb();
      }
    });
  }

  updateInspector(selectedSkillId);
  drawSkillWeb();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => drawSkillWeb());
  }

  /* ------------------------------------------------------------------------
     3. Smooth Hero Role Rotator
     ------------------------------------------------------------------------ */
  const rotator = document.getElementById('role-rotator');
  const phrases = [
    'resilient distributed systems',
    'high-trust payment platforms',
    'EV charging reliability & SRE',
    'self-serve security tooling'
  ];
  let pIdx = 0;
  let cIdx = phrases[0].length;
  let deleting = true;

  function stepRotator() {
    if (!rotator) return;
    if (!state.motion) {
      rotator.textContent = phrases[0];
      setTimeout(stepRotator, 2000);
      return;
    }
    const current = phrases[pIdx];
    if (deleting) {
      cIdx--;
      rotator.textContent = current.slice(0, cIdx);
      if (cIdx === 0) {
        deleting = false;
        pIdx = (pIdx + 1) % phrases.length;
        setTimeout(stepRotator, 320);
        return;
      }
      setTimeout(stepRotator, 30);
    } else {
      cIdx++;
      rotator.textContent = current.slice(0, cIdx);
      if (cIdx === current.length) {
        deleting = true;
        setTimeout(stepRotator, 2200);
        return;
      }
      setTimeout(stepRotator, 52);
    }
  }
  setTimeout(stepRotator, 1800);

  /* ------------------------------------------------------------------------
     4. Lerp-Smoothed GPU Scroll Filaments & Nav Spy
     ------------------------------------------------------------------------ */
  const header = document.getElementById('site-header');
  const scrollFill = document.getElementById('scroll-thread-fill');
  const timeline = document.getElementById('career-timeline');
  const timelineFill = document.getElementById('timeline-fill');
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));
  const sections = navLinks
    .map((l) => document.querySelector(l.getAttribute('href')))
    .filter(Boolean);

  let targetScrollPct = 0;
  let currentScrollPct = 0;
  let targetTimelinePct = 0;
  let currentTimelinePct = 0;
  let scrollRafRunning = false;

  function updateScrollTargets() {
    const sy = window.scrollY;
    const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    targetScrollPct = Math.min(1, Math.max(0, sy / docH));
    if (header) header.classList.toggle('scrolled', sy > 20);

    if (timeline) {
      const rect = timeline.getBoundingClientRect();
      const viewMid = window.innerHeight * 0.62;
      targetTimelinePct = Math.min(1, Math.max(0, (viewMid - rect.top) / Math.max(1, rect.height)));
    }

    let currentId = '';
    for (const sec of sections) {
      const r = sec.getBoundingClientRect();
      if (r.top <= 160 && r.bottom > 160) {
        currentId = '#' + sec.id;
        break;
      }
    }
    navLinks.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === currentId));

    if (!scrollRafRunning) {
      scrollRafRunning = true;
      requestAnimationFrame(stepScrollBars);
    }
  }

  function stepScrollBars() {
    const ease = state.motion ? 0.16 : 1;
    currentScrollPct += (targetScrollPct - currentScrollPct) * ease;
    currentTimelinePct += (targetTimelinePct - currentTimelinePct) * ease;

    if (scrollFill) {
      scrollFill.style.transform = `scaleX(${currentScrollPct.toFixed(4)})`;
    }
    if (timelineFill) {
      timelineFill.style.transform = `scaleY(${currentTimelinePct.toFixed(4)})`;
    }

    const done = Math.abs(targetScrollPct - currentScrollPct) < 0.001 &&
                 Math.abs(targetTimelinePct - currentTimelinePct) < 0.001;
    if (!done) {
      requestAnimationFrame(stepScrollBars);
    } else {
      scrollRafRunning = false;
    }
  }

  window.addEventListener('scroll', updateScrollTargets, { passive: true });
  updateScrollTargets();

  /* ------------------------------------------------------------------------
     5. IntersectionObserver: Reveals, Counters & Gauges
     ------------------------------------------------------------------------ */
  function animateCounter(el) {
    if (el.dataset.animated === 'true') return;
    el.dataset.animated = 'true';
    const target = Number(el.dataset.count || 0);
    const suffix = el.dataset.suffix || '';
    const dur = 1000;
    const start = performance.now();

    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (t < 1) requestAnimationFrame(step);
    }
    if (state.motion) requestAnimationFrame(step);
    else el.textContent = target + suffix;
  }

  function animateGauge(circle) {
    if (circle.dataset.animated === 'true') return;
    circle.dataset.animated = 'true';
    const circum = 2 * Math.PI * 48;
    const progress = Number(circle.dataset.progress || 0);
    circle.style.strokeDashoffset = String(circum * (1 - progress));
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      if (el.classList.contains('reveal')) el.classList.add('visible');
      if (el.classList.contains('timeline-item')) el.classList.add('in-view');
      el.querySelectorAll('[data-count]').forEach(animateCounter);
      el.querySelectorAll('.gauge-fill').forEach(animateGauge);
      if (el.matches('[data-count]')) animateCounter(el);
      if (el.matches('.gauge-fill')) animateGauge(el);
      observer.unobserve(el);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -24px 0px' });

  document.querySelectorAll('.reveal, .timeline-item, [data-count], .gauge-fill').forEach((el) => {
    observer.observe(el);
  });

  /* ------------------------------------------------------------------------
     6. Timeline Filter Pills & Orbital Node Jump Links
     ------------------------------------------------------------------------ */
  const filterPills = document.querySelectorAll('.filter-pill');
  const timelineItems = document.querySelectorAll('.timeline-item');

  filterPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      const filter = pill.dataset.filter;
      filterPills.forEach((p) => {
        p.classList.toggle('active', p === pill);
        p.setAttribute('aria-selected', String(p === pill));
      });
      timelineItems.forEach((item) => {
        const match = filter === 'all' || item.dataset.category === filter;
        item.classList.toggle('hidden', !match);
        if (match) {
          item.classList.add('in-view');
          const c = item.querySelector('.reveal');
          if (c) c.classList.add('visible');
        }
      });
      setTimeout(updateScrollTargets, 50);
    });
  });

  function jumpAndPulse(selector) {
    const target = document.querySelector(selector);
    if (!target) return;
    target.classList.remove('hidden');
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const card = target.querySelector('.timeline-card');
    if (card) {
      card.classList.add('visible', 'pulse-highlight');
      setTimeout(() => card.classList.remove('pulse-highlight'), 1700);
    }
  }

  document.querySelectorAll('.orb-node[data-jump]').forEach((node) => {
    node.addEventListener('click', () => jumpAndPulse(node.dataset.jump));
  });

  /* ------------------------------------------------------------------------
     7. Subtle 3D Tilt & Magnetic Hover (Desktop Only)
     ------------------------------------------------------------------------ */
  if (!isTouch) {
    document.querySelectorAll('.tilt-card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        if (!state.motion) return;
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(900px) rotateX(${(-py * 5).toFixed(2)}deg) rotateY(${(px * 5).toFixed(2)}deg) translate3d(0, -3px, 0)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });

    document.querySelectorAll('.magnetic').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        if (!state.motion) return;
        const r = btn.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) * 0.12;
        const y = (e.clientY - (r.top + r.height / 2)) * 0.12;
        btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      });
      btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
    });
  }

  /* ------------------------------------------------------------------------
     8. Mobile Navigation Drawer
     ------------------------------------------------------------------------ */
  const menuToggle = document.getElementById('menu-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');

  function closeDrawer() {
    if (!mobileDrawer || !menuToggle) return;
    mobileDrawer.classList.remove('open');
    mobileDrawer.setAttribute('aria-hidden', 'true');
    menuToggle.setAttribute('aria-expanded', 'false');
  }

  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener('click', () => {
      const open = mobileDrawer.classList.toggle('open');
      mobileDrawer.setAttribute('aria-hidden', String(!open));
      menuToggle.setAttribute('aria-expanded', String(open));
    });
    mobileDrawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeDrawer));
    document.addEventListener('click', (e) => {
      if (mobileDrawer.classList.contains('open') &&
          !mobileDrawer.contains(e.target) &&
          !menuToggle.contains(e.target)) {
        closeDrawer();
      }
    });
  }

  /* ------------------------------------------------------------------------
     9. Copy Buttons & Save as PDF
     ------------------------------------------------------------------------ */
  document.querySelectorAll('.copy-btn[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const val = btn.dataset.copy;
      try {
        await navigator.clipboard.writeText(val);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = val;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      const lbl = btn.querySelector('.copy-label');
      if (lbl) {
        lbl.textContent = 'copied';
        setTimeout(() => { lbl.textContent = 'copy'; }, 1500);
      }
      showToast('Copied: ' + val);
    });
  });

  const printBtn = document.getElementById('print-btn');
  if (printBtn) printBtn.addEventListener('click', () => window.print());

  /* ------------------------------------------------------------------------
     10. Quick Jump Command Palette (Ctrl+K)
     ------------------------------------------------------------------------ */
  const cmdOverlay = document.getElementById('cmd-overlay');
  const cmdInput = document.getElementById('cmd-input');
  const cmdResults = document.getElementById('cmd-results');
  const cmdTrigger = document.getElementById('cmd-trigger');
  const cmdClose = document.getElementById('cmd-close');

  const COMMANDS = [
    { label: 'Shell EV — Senior SDE', meta: '2025–2026', run: () => jumpAndPulse('#milestone-shell') },
    { label: 'Amazon — SDE', meta: '2022–2024', run: () => jumpAndPulse('#milestone-amazon') },
    { label: 'Optum — Software Engineer', meta: '2020–2022', run: () => jumpAndPulse('#milestone-optum') },
    { label: 'NIT Silchar — B.Tech CSE', meta: '7.96 CPI', run: () => jumpAndPulse('#milestone-nit') },
    { label: 'Cotton College — HS (Science)', meta: '87.8%', run: () => jumpAndPulse('#milestone-hs') },
    { label: 'GBN Academy — HSLC', meta: '93.8%', run: () => jumpAndPulse('#milestone-hslc') },
    { label: 'Skill Spider-Web', meta: 'Section', run: () => document.querySelector('#skills').scrollIntoView({ behavior: 'smooth' }) },
    { label: 'Projects', meta: 'GitHub', run: () => document.querySelector('#projects').scrollIntoView({ behavior: 'smooth' }) },
    { label: 'Ratings & Recognition', meta: 'Section', run: () => document.querySelector('#credentials').scrollIntoView({ behavior: 'smooth' }) },
    { label: 'Copy Email (arjuali75@gmail.com)', meta: 'Action', run: () => { navigator.clipboard?.writeText('arjuali75@gmail.com'); showToast('Copied: arjuali75@gmail.com'); } },
    { label: 'Open LinkedIn', meta: 'External', run: () => window.open('https://www.linkedin.com/in/arju-ali-7264b2167/', '_blank', 'noopener,noreferrer') },
    { label: 'Toggle Light / Dark Theme', meta: 'Theme', run: () => themeBtn?.click() },
    { label: 'Toggle Animation', meta: 'Motion', run: () => motionBtn?.click() }
  ];

  let cmdIndex = 0;
  let filteredCmds = [...COMMANDS];

  function renderCmdList() {
    if (!cmdResults) return;
    cmdResults.innerHTML = '';
    if (filteredCmds.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cmd-item';
      empty.style.color = 'var(--text-muted)';
      empty.textContent = 'No matches';
      cmdResults.appendChild(empty);
      return;
    }
    filteredCmds.forEach((cmd, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cmd-item' + (idx === cmdIndex ? ' selected' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(idx === cmdIndex));
      btn.innerHTML = `<span>${cmd.label}</span><span>${cmd.meta}</span>`;
      btn.addEventListener('click', () => { closeCmd(); cmd.run(); });
      cmdResults.appendChild(btn);
    });
  }

  function openCmd() {
    if (!cmdOverlay) return;
    cmdOverlay.classList.add('open');
    cmdOverlay.setAttribute('aria-hidden', 'false');
    cmdInput.value = '';
    filteredCmds = [...COMMANDS];
    cmdIndex = 0;
    renderCmdList();
    setTimeout(() => cmdInput.focus(), 40);
  }

  function closeCmd() {
    if (!cmdOverlay) return;
    cmdOverlay.classList.remove('open');
    cmdOverlay.setAttribute('aria-hidden', 'true');
  }

  if (cmdTrigger) cmdTrigger.addEventListener('click', openCmd);
  if (cmdClose) cmdClose.addEventListener('click', closeCmd);
  if (cmdOverlay) cmdOverlay.addEventListener('click', (e) => { if (e.target === cmdOverlay) closeCmd(); });

  if (cmdInput) {
    cmdInput.addEventListener('input', () => {
      const q = cmdInput.value.trim().toLowerCase();
      filteredCmds = COMMANDS.filter((c) => c.label.toLowerCase().includes(q) || c.meta.toLowerCase().includes(q));
      cmdIndex = 0;
      renderCmdList();
    });
    cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        cmdIndex = (cmdIndex + 1) % Math.max(1, filteredCmds.length);
        renderCmdList();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        cmdIndex = (cmdIndex - 1 + Math.max(1, filteredCmds.length)) % Math.max(1, filteredCmds.length);
        renderCmdList();
      } else if (e.key === 'Enter' && filteredCmds[cmdIndex]) {
        e.preventDefault();
        const chosen = filteredCmds[cmdIndex];
        closeCmd();
        chosen.run();
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdOverlay?.classList.contains('open')) closeCmd();
      else openCmd();
    } else if (e.key === 'Escape') {
      closeCmd();
      closeDrawer();
    }
  });
})();
