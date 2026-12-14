/**
 * Unified Mobile-First Touch + PC Keyboard/Mouse Input Manager.
 */
export class InputManager {
  constructor(canvasContainer) {
    this.container = canvasContainer;
    this.keys = new Set();

    // Virtual joystick vector (-1..1)
    this.joyX = 0;
    this.joyY = 0;

    // Camera look delta accumulated per frame
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    // Action states
    this.fireHeld = false;
    this.fireJustPressed = false;
    this.jumpQueued = false;
    this.crouchQueued = false;
    this.proneQueued = false;
    this.reloadQueued = false;
    this.scopeToggleQueued = false;
    this.cycleScopeQueued = 0; // +1 or -1
    this.switchWeaponQueued = false;
    this.healMedkitQueued = false;
    this.healBandageQueued = false;
    this.armorPlateQueued = false;
    this.abilityQueued = false;
    this.interactQueued = false;
    this.grenadeQueued = false;
    this.glooQueued = false;

    // Touch look tracking on right side of screen
    this.lookTouchId = null;
    this.lastTouchX = 0;
    this.lastTouchY = 0;
    this.isMouseDragging = false;
    this.pointerLocked = false;

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'Space') this.jumpQueued = true;
      if (e.code === 'KeyC') this.crouchQueued = true;
      if (e.code === 'KeyZ') this.proneQueued = true;
      if (e.code === 'KeyR') this.reloadQueued = true;
      if (e.code === 'KeyH') this.healMedkitQueued = true;
      if (e.code === 'KeyB') this.healBandageQueued = true;
      if (e.code === 'KeyG' || e.code === 'Digit4') this.armorPlateQueued = true;
      if (e.code === 'KeyV') this.cycleScopeQueued = 1;
      if (e.code === 'KeyE') this.abilityQueued = true;
      if (e.code === 'KeyF') this.interactQueued = true;
      if (e.code === 'KeyT' || e.code === 'Digit5') this.grenadeQueued = true;
      if (e.code === 'KeyX' || e.code === 'Digit6') this.glooQueued = true;
      if (e.code === 'KeyQ' || e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
        this.switchWeaponQueued = e.code;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // Pointer lock & mouse look for PC testing
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.container;
    });

    this.container.addEventListener('mousedown', (e) => {
      // Request pointer lock on left click if not touching HUD buttons
      if (e.button === 0) {
        if (!this.pointerLocked && this.container.requestPointerLock) {
          this.container.requestPointerLock().catch?.(() => {});
        }
        if (this.pointerLocked) {
          this.fireHeld = true;
          this.fireJustPressed = true;
        } else {
          this.isMouseDragging = true;
          this.lastTouchX = e.clientX;
          this.lastTouchY = e.clientY;
        }
      } else if (e.button === 2) {
        this.scopeToggleQueued = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.fireHeld = false;
        this.isMouseDragging = false;
      }
    });

    this.container.addEventListener('contextmenu', (e) => e.preventDefault());

    this.container.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > 4) {
          this.cycleScopeQueued = e.deltaY < 0 ? 1 : -1;
        }
      },
      { passive: true }
    );

    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this.lookDeltaX += e.movementX;
        this.lookDeltaY += e.movementY;
      } else if (this.isMouseDragging) {
        const dx = e.clientX - this.lastTouchX;
        const dy = e.clientY - this.lastTouchY;
        this.lastTouchX = e.clientX;
        this.lastTouchY = e.clientY;
        this.lookDeltaX += dx * 1.4;
        this.lookDeltaY += dy * 1.4;
      }
    });

    // Touch drag on viewport (right-side aim / anywhere on canvas)
    this.container.addEventListener(
      'touchstart',
      (e) => {
        for (const touch of e.changedTouches) {
          if (this.lookTouchId === null) {
            this.lookTouchId = touch.identifier;
            this.lastTouchX = touch.clientX;
            this.lastTouchY = touch.clientY;
          }
        }
      },
      { passive: true }
    );

    this.container.addEventListener(
      'touchmove',
      (e) => {
        for (const touch of e.changedTouches) {
          if (touch.identifier === this.lookTouchId) {
            const dx = touch.clientX - this.lastTouchX;
            const dy = touch.clientY - this.lastTouchY;
            this.lastTouchX = touch.clientX;
            this.lastTouchY = touch.clientY;
            this.lookDeltaX += dx * 1.65;
            this.lookDeltaY += dy * 1.65;
          }
        }
      },
      { passive: true }
    );

    const endTouch = (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this.lookTouchId) {
          this.lookTouchId = null;
        }
      }
    };
    this.container.addEventListener('touchend', endTouch, { passive: true });
    this.container.addEventListener('touchcancel', endTouch, { passive: true });
  }

  setJoystick(x, y) {
    this.joyX = x;
    this.joyY = y;
  }

  getMoveVector() {
    let x = this.joyX;
    let y = this.joyY; // +y = forward
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y, magnitude: Math.min(1, len) };
  }

  isSprinting() {
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) return true;
    return Math.hypot(this.joyX, this.joyY) > 0.88;
  }

  consumeLookDelta() {
    const dx = this.lookDeltaX;
    const dy = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  clearFrameQueues() {
    this.fireJustPressed = false;
    this.jumpQueued = false;
    this.crouchQueued = false;
    this.proneQueued = false;
    this.reloadQueued = false;
    this.scopeToggleQueued = false;
    this.cycleScopeQueued = 0;
    this.switchWeaponQueued = false;
    this.healMedkitQueued = false;
    this.healBandageQueued = false;
    this.armorPlateQueued = false;
    this.abilityQueued = false;
    this.interactQueued = false;
    this.grenadeQueued = false;
    this.glooQueued = false;
  }
}
