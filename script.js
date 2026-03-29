/* =============================================
   CINEMATIC TORCHLIGHT PORTFOLIO — script.js
   Riya Shirsath | 2026
   ============================================= */

/* ─── Element References ──────────────────────── */
const introOverlay   = document.getElementById('intro-overlay');
const lightBtn       = document.getElementById('light-btn');
const portfolioWrap  = document.getElementById('portfolio-wrap');
const torchOverlay   = document.getElementById('torch-overlay');
const gameContainer  = document.getElementById('switch-game-container');
const switchBoard    = document.getElementById('switch-board');
const lampsContainer = document.getElementById('lamps-container');
const lightsToggle   = document.getElementById('lightsToggle');
const themeToggle    = document.getElementById('themeToggle');
const ambientGlow    = document.getElementById('ambient-glow');

const bulbL  = document.getElementById('bulb-left');
const bulbR  = document.getElementById('bulb-right');
const coneL  = document.getElementById('cone-left');
const coneR  = document.getElementById('cone-right');
const haloL  = document.getElementById('halo-left');
const haloR  = document.getElementById('halo-right');
const pivotL = document.getElementById('lamp-pivot-left');
const pivotR = document.getElementById('lamp-pivot-right');

/* ─── State ───────────────────────────────────── */
let lightsOn       = false;
let gameActive     = false;
let physicsRunning = false;
let searchTimer    = null; // Timer for auto-reveal
let torchX = window.innerWidth  / 2;
let torchY = window.innerHeight / 2;
let targetX = torchX;
let targetY = torchY;
let rafId   = null;

const pendulum = {
  left:  { angle: 0, vel: 0, damp: 0.985, freq: 0.35 },
  right: { angle: 0, vel: 0, damp: 0.985, freq: 0.35 },
};

/* ─── Torch Cursor DOM element ────────────────── */
// Create torch cursor programmatically so it always exists
const torchCursor = document.createElement('div');
torchCursor.id = 'torch-cursor';
torchCursor.innerHTML = `<div class="torch-lens"></div><div class="torch-body"></div>`;
document.body.appendChild(torchCursor);

/* ─── Torch Highlight (warm glow on lit area) ── */
const torchHighlight = document.createElement('div');
torchHighlight.id = 'torch-highlight';
torchHighlight.style.opacity = '0'; // hidden until game starts
document.body.appendChild(torchHighlight);

/* =============================================
   TORCHLIGHT SYSTEM — Core spotlight loop
   ============================================= */
function applyTorchSpotlight() {
  // Update CSS variables for spotlight position
  document.documentElement.style.setProperty('--x', `${torchX}px`);
  document.documentElement.style.setProperty('--y', `${torchY}px`);

  // The overlay background uses a radial mask so content outside
  // the torch radius stays hidden. We make the overlay use this directly.
  torchOverlay.style.background = `radial-gradient(
    circle 260px at ${torchX}px ${torchY}px,
    transparent 0%,
    rgba(0,0,0,0.04) 12%,
    rgba(0,0,0,0.35) 35%,
    rgba(0,0,0,0.92) 65%,
    rgba(0,0,0,0.98) 100%
  )`;

  // Warm glow highlight centered on torch
  torchHighlight.style.background = `radial-gradient(
    circle 200px at ${torchX}px ${torchY}px,
    rgba(255,230,160,0.22) 0%,
    rgba(255,200,100,0.08) 30%,
    transparent 70%
  )`;

  // Move torch cursor visual element
  torchCursor.style.transform = `translate(${torchX - 10}px, ${torchY - 12}px) rotate(45deg)`;
}

function torchLoop() {
  // Smooth lerp follow
  torchX += (targetX - torchX) * 0.13;
  torchY += (targetY - torchY) * 0.13;

  applyTorchSpotlight();

  // Proximity check: glow switch when torch is near
  if (gameActive && switchBoard) {
    const rect = switchBoard.getBoundingClientRect();
    const cx   = rect.left + rect.width  / 2;
    const cy   = rect.top  + rect.height / 2;
    const dist = Math.hypot(torchX - cx, torchY - cy);
    switchBoard.classList.toggle('found', dist < 110);
  }

  // Pendulum physics for hanging lamps after reveal
  if (physicsRunning) {
    for (const p of Object.values(pendulum)) {
      p.vel   += (-p.freq * p.freq * p.angle) * 0.016;
      p.vel   *= p.damp;
      p.angle += p.vel;
    }
    pivotL.style.transform = `rotate(${pendulum.left.angle}deg)`;
    pivotR.style.transform = `rotate(${pendulum.right.angle}deg)`;
  }

  rafId = requestAnimationFrame(torchLoop);
}

function startTorchLoop() {
  if (rafId) return; // already running
  rafId = requestAnimationFrame(torchLoop);
}

function stopTorchLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
}

/* ─── Mouse / Touch tracking ─────────────────── */
window.addEventListener('mousemove', (e) => {
  targetX = e.clientX;
  targetY = e.clientY;
}, { passive: true });

window.addEventListener('touchmove', (e) => {
  targetX = e.touches[0].clientX;
  targetY = e.touches[0].clientY;
}, { passive: true });

/* =============================================
   WEB AUDIO — Switch Click Sound
   ============================================= */
function playSwitchSound() {
  try {
    const AC  = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx  = new AC();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(1100, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.09);
  } catch (_) {}
}

/* =============================================
   STEP 1 — "Turn On The Light" → enters Search Mode
   The room goes FULLY dark, torch spotlight begins
   ============================================= */
function startSearchGame() {
  if (gameActive || lightsOn) return;
  gameActive = true;

  playSwitchSound();

  // Hide intro button/labels with fade
  lightBtn.style.opacity       = '0';
  lightBtn.style.pointerEvents  = 'none';
  const introLabel = document.querySelector('.intro-label');
  const introHint  = document.querySelector('.intro-hint');
  if (introLabel) introLabel.style.opacity = '0';
  if (introHint)  introHint.style.opacity  = '0';

  // Random switch position (avoids extreme edges — 25–75% wide, 35–70% tall)
  const sx = 25 + Math.random() * 50;
  const sy = 35 + Math.random() * 35;
  switchBoard.style.left = `${sx}%`;
  switchBoard.style.top  = `${sy}%`;

  // Prepare the portfolio background (fully visible under torch overlay)
  document.body.classList.add('torch-mode', 'light-theme', 'light-mode');
  portfolioWrap.classList.add('search-mode');

  // AUTO-REVEAL TIMER: turn on lights automatically after 10 seconds
  searchTimer = setTimeout(() => {
    if (!lightsOn) {
      handleSwitchClick();
    }
  }, 10000);

  // Get torch overlay ready (starts opaque black to match intro overlay)
  torchOverlay.style.opacity = '1';
  // Apply initial spotlight centered at current cursor position
  applyTorchSpotlight();
  torchOverlay.classList.add('active');

  // Activate torch cursor & highlight
  torchCursor.classList.add('active');
  torchHighlight.style.opacity = '1';

  // Fade out and remove the intro overlay
  introOverlay.style.transition = 'opacity 0.4s ease';
  introOverlay.style.opacity    = '0';
  setTimeout(() => {
    introOverlay.style.display = 'none';
    introOverlay.style.transition = '';
    // Show game hint after intro fades
    gameContainer.classList.add('active');
  }, 420);

  // Start torch animation loop immediately
  startTorchLoop();
}

/* =============================================
   STEP 2 — Switch clicked → Cinematic Reveal
   ============================================= */
function handleSwitchClick() {
  if (!gameActive && searchTimer === null) return;
  gameActive = false;
  lightsOn   = true;

  // Clear the auto-reveal timer if it exists
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }

  playSwitchSound();
  switchBoard.classList.add('on');

  // Fade out switch UI
  gameContainer.style.transition = 'opacity 0.2s ease';
  gameContainer.style.opacity    = '0';
  setTimeout(() => gameContainer.classList.remove('active'), 200);

  // Show lamps and start pendulum physics
  lampsContainer.style.visibility = 'visible';
  physicsRunning = true;

  // Turn bulbs and halos on immediately to match fast reveal
  bulbL.classList.add('on'); coneL.classList.add('on'); haloL.classList.add('on');
  bulbR.classList.add('on'); coneR.classList.add('on'); haloR.classList.add('on');

  // Ambient glow radiates
  ambientGlow.classList.add('visible');

  // Fade out torch overlay rapidly
  torchOverlay.style.transition = 'opacity 0.2s ease';
  torchOverlay.style.opacity    = '0';

  setTimeout(() => {
    torchOverlay.classList.remove('active');
    torchHighlight.style.opacity = '0';
    torchCursor.classList.remove('active');

    stopTorchLoop();

    // FULL reveal of portfolio
    portfolioWrap.classList.remove('search-mode');
    portfolioWrap.classList.add('revealed');
    document.body.classList.remove('torch-mode');
    
    // Apply saved theme or default to light
    const savedTheme = localStorage.getItem('portfolio-theme') || 'light';
    if (savedTheme === 'light') {
      document.body.classList.add('light-theme', 'light-mode');
      updateThemeToggleUI(true);
    } else {
      document.body.classList.remove('light-theme', 'light-mode');
      updateThemeToggleUI(false);
    }
  }, 200);
}

/* =============================================
   FLICKER LAMP helper
   ============================================= */
function flickerLamp(bulb, cone, halo, cb) {
  const seq = [0, 1, 0, 1, 0, 1, 1, 1];
  let i = 0;
  const tick = () => {
    if (i < seq.length) {
      const on = seq[i++];
      bulb.classList.toggle('on', !!on);
      cone.style.opacity = on ? '0.6' : '0';
      halo.style.opacity = on ? '0.2' : '0';
      setTimeout(tick, 60 + Math.random() * 90);
    } else {
      bulb.classList.add('on');
      cone.classList.add('on');
      halo.classList.add('on');
      cone.style.opacity = '';
      halo.style.opacity = '';
      cb && cb();
    }
  };
  tick();
}

/* =============================================
   LIGHTS OFF — Reset to intro
   ============================================= */
function turnOffLights() {
  if (!lightsOn && !gameActive) return;

  stopTorchLoop();
  lightsOn       = false;
  gameActive     = false;
  physicsRunning = false;

  // Reset overlay states
  torchOverlay.style.transition = '';
  torchOverlay.style.opacity    = '0';
  torchOverlay.classList.remove('active');
  torchHighlight.style.opacity  = '0';
  torchCursor.classList.remove('active');
  ambientGlow.classList.remove('visible');

  // Reset lamps
  [bulbL, bulbR, coneL, coneR, haloL, haloR].forEach(el => el.classList.remove('on'));
  lampsContainer.style.visibility = 'hidden';
  switchBoard.classList.remove('on', 'found');
  pivotL.style.transform = '';
  pivotR.style.transform = '';
  pendulum.left.angle  = 0;  pendulum.left.vel  = 0;
  pendulum.right.angle = 0;  pendulum.right.vel = 0;

  // Reset game container
  gameContainer.style.opacity    = '';
  gameContainer.style.transition = '';
  gameContainer.classList.remove('active');

  // Reset portfolio
  portfolioWrap.classList.remove('revealed', 'search-mode');
  document.body.classList.remove('torch-mode', 'light-theme');

  // Restore intro overlay
  introOverlay.style.display      = 'flex';
  introOverlay.style.opacity      = '0';
  introOverlay.style.pointerEvents = 'auto';
  // Force reflow then fade in
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      introOverlay.style.transition = 'opacity 0.5s ease';
      introOverlay.style.opacity    = '1';
      setTimeout(() => {
        lightBtn.style.opacity        = '1';
        lightBtn.style.pointerEvents  = 'auto';
        const introLabel = document.querySelector('.intro-label');
        const introHint  = document.querySelector('.intro-hint');
        if (introLabel) introLabel.style.opacity = '1';
        if (introHint)  introHint.style.opacity  = '1';
        introOverlay.style.transition = '';
      }, 520);
    });
  });
}

/* ─── Event Listeners ─────────────────────────── */
lightBtn.addEventListener('click', startSearchGame);
switchBoard.addEventListener('click', handleSwitchClick);
introOverlay.addEventListener('click', (e) => {
  if (!gameActive && !lightsOn && e.target !== lightBtn && !lightBtn.contains(e.target)) {
    startSearchGame();
  }
});
lightsToggle.addEventListener('click', turnOffLights);

/* =============================================
   THEME TOGGLE SYSTEM (Dark / Light Mode)
   ============================================= */
function updateThemeToggleUI(isLight) {
  const icon = themeToggle.querySelector('.theme-icon');
  const text = themeToggle.querySelector('.theme-text');
  if (isLight) {
    icon.textContent = '🌙';
    text.textContent = 'Dark Mode';
  } else {
    icon.textContent = '☀️';
    text.textContent = 'Light Mode';
  }
}

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const isLight = document.body.classList.toggle('light-theme');
    document.body.classList.toggle('light-mode', isLight);
    
    updateThemeToggleUI(isLight);
    localStorage.setItem('portfolio-theme', isLight ? 'light' : 'dark');
  });
}

/* =============================================
   DUST PARTICLES (shown after lights on)
   ============================================= */
const dustCanvas = document.getElementById('dustCanvas');
const dCtx       = dustCanvas.getContext('2d');
let dW, dH;
const dustMotes  = [];
const DUST_COUNT = 60;

function resizeDust() {
  dW = dustCanvas.width  = window.innerWidth;
  dH = dustCanvas.height = window.innerHeight;
}
resizeDust();
window.addEventListener('resize', resizeDust, { passive: true });

class DustMote {
  constructor(init = false) { this.reset(init); }
  reset(init = false) {
    this.x     = Math.random() * dW;
    this.y     = init ? Math.random() * dH : dH * 0.2 + Math.random() * dH;
    this.size  = Math.random() * 1.6 + 0.3;
    this.vx    = (Math.random() - 0.5) * 0.2;
    this.vy    = -(Math.random() * 0.15 + 0.04);
    this.alpha = Math.random() * 0.3 + 0.05;
    this.phase = Math.random() * Math.PI * 2;
    this.spd   = Math.random() * 0.005 + 0.002;
  }
  update() {
    this.phase += this.spd;
    this.x     += this.vx + Math.sin(this.phase) * 0.15;
    this.y     += this.vy;
    if (this.y < -6 || this.x < -6 || this.x > dW + 6) this.reset(false);
  }
  draw() {
    const a = this.alpha * (0.6 + 0.4 * Math.sin(this.phase + 1));
    dCtx.save();
    dCtx.globalAlpha = a;
    dCtx.fillStyle   = 'rgba(220,190,130,1)';
    dCtx.beginPath();
    dCtx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    dCtx.fill();
    dCtx.restore();
  }
}

for (let i = 0; i < DUST_COUNT; i++) dustMotes.push(new DustMote(true));

function dustLoop() {
  dCtx.clearRect(0, 0, dW, dH);
  if (lightsOn) {
    dustMotes.forEach(d => { d.update(); d.draw(); });
  }
  requestAnimationFrame(dustLoop);
}
dustLoop();

/* =============================================
   NAVBAR & SCROLL EFFECTS
   ============================================= */
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
  navbar.classList.toggle('scrolled', window.scrollY > 30);
}, { passive: true });

const hamburger  = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobileMenu');
hamburger.addEventListener('click', () => mobileMenu.classList.toggle('open'));
document.querySelectorAll('.mobile-link').forEach(link => {
  link.addEventListener('click', () => mobileMenu.classList.remove('open'));
});

/* ─── Scroll Reveal ─────────────────────────── */
const revealObs = new IntersectionObserver((entries) => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
}, { threshold: 0.1 });
document.querySelectorAll('.project-card, .skill-card, .info-card, .about-text, .contact-card, .about-stats')
  .forEach(el => { el.classList.add('reveal'); revealObs.observe(el); });

/* ─── Skill Bar Reveal ──────────────────────── */
const skillObs = new IntersectionObserver((entries) => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('in-view'); });
}, { threshold: 0.28 });
document.querySelectorAll('.skill-card').forEach(c => skillObs.observe(c));

/* ─── Active Nav Link ───────────────────────── */
const sections  = document.querySelectorAll('section[id]');
const navLinks  = document.querySelectorAll('.nav-link');
const activeObs = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      navLinks.forEach(l => l.classList.remove('active'));
      const active = document.querySelector(`.nav-link[href="#${e.target.id}"]`);
      if (active) active.classList.add('active');
    }
  });
}, { threshold: 0.42 });
sections.forEach(s => activeObs.observe(s));

/* ─── Staggered card transitions ───────────── */
document.querySelectorAll('.project-card').forEach((c, i) => c.style.transitionDelay = `${i * 0.11}s`);
document.querySelectorAll('.skill-card').forEach((c, i) => c.style.transitionDelay = `${i * 0.07}s`);

/* =============================================
   CONTACT FORM HANDLER
   ============================================= */
const contactForm = document.getElementById('contact-form');
const formStatus  = document.getElementById('form-status');
const submitBtn   = document.getElementById('submit-btn');

if (contactForm) {
  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    // UI Loading State
    submitBtn.classList.add('loading');
    formStatus.textContent = '';
    formStatus.className = 'form-status';

    const formData = new FormData(contactForm);
    
    try {
      const response = await fetch(contactForm.action, {
        method: 'POST',
        body: formData,
        headers: {
          'Accept': 'application/json'
        }
      });

      if (response.ok) {
        // SUCCESS
        formStatus.textContent = "Thanks! Your message has been sent.";
        formStatus.classList.add('success');
        contactForm.reset(); // CLEAR THE FORM
        
        // Remove success message after 5 seconds
        setTimeout(() => {
          formStatus.textContent = '';
          formStatus.classList.remove('success');
        }, 5000);
      } else {
        // ERROR from server
        const data = await response.json();
        if (data.errors) {
          formStatus.textContent = data.errors.map(error => error.message).join(", ");
        } else {
          formStatus.textContent = "Oops! There was a problem submitting your form.";
        }
        formStatus.classList.add('error');
      }
    } catch (error) {
      // NETWORK ERROR
      formStatus.textContent = "Oops! There was a problem connecting to the server.";
      formStatus.classList.add('error');
    } finally {
      // RESET UI state
      submitBtn.classList.remove('loading');
    }
  });
}
