// touch.js — mobile controls: virtual joystick, action buttons, drag-to-look.
// The joystick feeds the same input struct as WASD, so gameplay logic is shared.

export class TouchControls {
  constructor({ canvas, camRig, onAttack, onDodge, onBlock, onPause }) {
    this.canvas = canvas;
    this.camRig = camRig;
    this.onAttack = onAttack;
    this.onDodge = onDodge;
    this.onBlock = onBlock;
    this.onPause = onPause;

    this.move = { x: 0, y: 0 };
    this.mag = 0;
    this.blocking = false;
    this.visible = false;

    this.el = {
      ui: document.getElementById('touch-ui'),
      zone: document.getElementById('joy-zone'),
      base: document.getElementById('joy-base'),
      knob: document.getElementById('joy-knob'),
      attack: document.getElementById('btn-attack'),
      dodge: document.getElementById('btn-dodge'),
      block: document.getElementById('btn-block'),
      pause: document.getElementById('btn-pause'),
      hint: document.getElementById('rotate-hint'),
    };

    this._joyId = null;
    this._joyCenter = { x: 0, y: 0 };
    this._dragId = null;
    this._dragLast = { x: 0, y: 0 };

    this._wireJoystick();
    this._wireButtons();
    this._wireLook();
    this._wireOrientation();
  }

  _wireJoystick() {
    const zone = this.el.zone;
    if (!zone) return;
    const radius = 52;

    const start = (e) => {
      if (this._joyId !== null) return;
      this._joyId = e.pointerId;
      try { zone.setPointerCapture?.(e.pointerId); } catch (err) { /* synthetic / old browser */ }
      const r = this.el.base.getBoundingClientRect();
      this._joyCenter.x = r.left + r.width / 2;
      this._joyCenter.y = r.top + r.height / 2;
      this._moveJoy(e.clientX, e.clientY, radius);
      e.preventDefault();
    };
    const move = (e) => {
      if (e.pointerId !== this._joyId) return;
      this._moveJoy(e.clientX, e.clientY, radius);
      e.preventDefault();
    };
    const end = (e) => {
      if (e.pointerId !== this._joyId) return;
      this._joyId = null;
      this.move.x = 0;
      this.move.y = 0;
      this.mag = 0;
      this.el.knob.style.transform = 'translate(-50%, -50%)';
      e.preventDefault();
    };

    zone.addEventListener('pointerdown', start, { passive: false });
    zone.addEventListener('pointermove', move, { passive: false });
    zone.addEventListener('pointerup', end, { passive: false });
    zone.addEventListener('pointercancel', end, { passive: false });
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _moveJoy(cx, cy, radius) {
    let dx = cx - this._joyCenter.x;
    let dy = cy - this._joyCenter.y;
    const len = Math.hypot(dx, dy);
    if (len > radius) { dx *= radius / len; dy *= radius / len; }
    this.move.x = dx / radius;
    this.move.y = -dy / radius;
    this.mag = Math.min(1, len / radius);
    if (this.el.knob) {
      this.el.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }
  }

  _wireButtons() {
    const bindHold = (el, down, up) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        try { el.setPointerCapture?.(e.pointerId); } catch (err) { /* synthetic */ }
        el.classList.add('pressed');
        down?.();
        e.preventDefault();
      }, { passive: false });
      const release = (e) => {
        el.classList.remove('pressed');
        up?.();
        e.preventDefault();
      };
      el.addEventListener('pointerup', release, { passive: false });
      el.addEventListener('pointercancel', release, { passive: false });
      el.addEventListener('pointerleave', (e) => {
        if (e.buttons === 0) return;
        el.classList.remove('pressed');
        up?.();
      });
    };

    bindHold(this.el.attack, () => this.onAttack?.(), null);
    bindHold(this.el.dodge, () => this.onDodge?.(), null);
    bindHold(this.el.block,
      () => { this.blocking = true; this.onBlock?.(true); },
      () => { this.blocking = false; this.onBlock?.(false); }
    );
    if (this.el.pause) {
      this.el.pause.addEventListener('pointerdown', (e) => {
        this.onPause?.();
        e.preventDefault();
      }, { passive: false });
    }
  }

  _wireLook() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      if (this._dragId !== null) return;
      this._dragId = e.pointerId;
      this._dragLast.x = e.clientX;
      this._dragLast.y = e.clientY;
    }, { passive: true });

    c.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._dragId) return;
      const dx = e.clientX - this._dragLast.x;
      const dy = e.clientY - this._dragLast.y;
      this._dragLast.x = e.clientX;
      this._dragLast.y = e.clientY;
      this.camRig.yaw -= dx * 0.006;
      this.camRig.pitch = Math.max(-0.25, Math.min(1.05, this.camRig.pitch - dy * 0.005));
    }, { passive: true });

    const end = (e) => {
      if (e.pointerId === this._dragId) this._dragId = null;
    };
    c.addEventListener('pointerup', end, { passive: true });
    c.addEventListener('pointercancel', end, { passive: true });
  }

  _wireOrientation() {
    const update = () => {
      if (!this.el.hint) return;
      const portrait = window.matchMedia('(orientation: portrait)').matches;
      this.el.hint.classList.toggle('show', this.visible && portrait);
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', () => setTimeout(update, 200));
    this._updateHint = update;
  }

  setVisible(v) {
    this.visible = v;
    if (this.el.ui) this.el.ui.classList.toggle('hidden', !v);
    this._updateHint?.();
    if (!v) {
      this.move.x = 0;
      this.move.y = 0;
      this.mag = 0;
      this.blocking = false;
    }
  }

  /** auto-run when the stick is pushed near the rim */
  get wantsRun() {
    return this.mag > 0.86;
  }
}
