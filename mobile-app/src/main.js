const ROM_URL = './rom/cooking_maamen.nds';
const EMU_DATA_PATH = './emulatorjs/';

const toastEl = document.getElementById('toast');

let isGameRunning = false;
let toastTimer = null;

function showToast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('visible');
  }, 1900);
}

function getEmulator() {
  return window.EJS_emulator || null;
}

function simulateDsButton(buttonIndex, pressed) {
  const emu = getEmulator();
  if (!emu || !emu.gameManager) return;
  try {
    emu.gameManager.simulateInput(0, buttonIndex, pressed ? 1 : 0);
  } catch (err) {
    console.warn('simulateInput failed:', err);
  }
}

/* Persist in-game SRAM when app goes to background */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    const emu = getEmulator();
    if (emu && typeof emu.saveSaveFiles === 'function') {
      try {
        emu.saveSaveFiles();
      } catch (_) {}
    }
  }
});

/* Ensure touch-to-stylus works reliably on Android WebView */
function attachCanvasTouchBridge() {
  const gameEl = document.getElementById('game');
  if (!gameEl) return;

  const observer = new MutationObserver(() => {
    const canvas = gameEl.querySelector('canvas');
    if (canvas && !canvas.dataset.touchBridged) {
      canvas.dataset.touchBridged = '1';
      canvas.style.touchAction = 'none';

      // Forward touch events to mouse events for RetroArch/DeSmuME pointer accuracy
      const dispatchMouse = (type, touch) => {
        const evt = new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: touch.clientX,
          clientY: touch.clientY,
          screenX: touch.screenX,
          screenY: touch.screenY,
          button: 0,
          buttons: type === 'mouseup' ? 0 : 1,
        });
        canvas.dispatchEvent(evt);
      };

      canvas.addEventListener(
        'touchstart',
        (e) => {
          if (e.touches.length > 0) {
            e.preventDefault();
            dispatchMouse('mousemove', e.touches[0]);
            dispatchMouse('mousedown', e.touches[0]);
          }
        },
        { passive: false }
      );

      canvas.addEventListener(
        'touchmove',
        (e) => {
          if (e.touches.length > 0) {
            e.preventDefault();
            dispatchMouse('mousemove', e.touches[0]);
          }
        },
        { passive: false }
      );

      const endTouch = (e) => {
        if (e.changedTouches.length > 0) {
          e.preventDefault();
          dispatchMouse('mouseup', e.changedTouches[0]);
        }
      };

      canvas.addEventListener('touchend', endTouch, { passive: false });
      canvas.addEventListener('touchcancel', endTouch, { passive: false });
    }
  });

  observer.observe(gameEl, { childList: true, subtree: true });
}

/* Boot EmulatorJS with baked-in Cooking Maamen ROM */
function bootEmulator() {
  attachCanvasTouchBridge();

  window.EJS_player = '#game';
  window.EJS_core = 'desmume2015';
  window.EJS_gameName = 'Cooking Maamen';
  window.EJS_gameUrl = ROM_URL;
  window.EJS_pathtodata = EMU_DATA_PATH;
  window.EJS_color = '#e84a5f';
  window.EJS_backgroundColor = '#ffbfd0';
  window.EJS_startOnLoaded = true;
  window.EJS_threads = false;
  window.EJS_language = 'en-US';
  window.EJS_disableAutoLang = false;
  window.EJS_disableDatabases = true;
  window.EJS_VirtualGamepadSettings = [];
  window.EJS_defaultOptions = {
    desmume_screens_layout: 'top/bottom',
    desmume_pointer_type: 'touch',
    desmume_pointer_mouse: 'enabled',
    desmume_pointer_stylus_jitter: 'disabled',
    desmume_mic_mode: 'random',
    desmume_frameskip: '1',
    'save-state-location': 'browser',
  };

  window.EJS_ready = () => {
    const startBtn = document.querySelector('#game .ejs_start_button');
    if (startBtn) startBtn.click();
  };

  window.EJS_onGameStart = () => {
    isGameRunning = true;
    // Auto-skip blanked publisher splash screens straight to title / main menu
    const pulseA = (delayMs) => {
      setTimeout(() => {
        simulateDsButton(8, true);
        setTimeout(() => simulateDsButton(8, false), 90);
      }, delayMs);
    };
    pulseA(550);
    pulseA(1050);
    pulseA(1550);
    pulseA(2050);
  };

  const loader = document.createElement('script');
  loader.src = `${EMU_DATA_PATH}loader.js`;
  loader.onerror = () => {
    showToast('Failed to load emulator runtime');
  };
  document.body.appendChild(loader);
}

bootEmulator();
