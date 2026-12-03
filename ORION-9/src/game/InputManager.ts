export interface InputCallbacks {
  onToggleShop: () => void;
  onCycleCamera: () => void;
  onToggleZen: () => void;
  onToggleMute: () => void;
  onTurboSmelt?: () => void;
  onUserInteract: () => void;
}

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly callbacks: InputCallbacks;

  private joySteer = 0;
  private joyThrottle = 0;
  private touchMine = false;
  private touchBoost = false;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;

  constructor(callbacks: InputCallbacks) {
    this.callbacks = callbacks;

    this.onKeyDownBound = (e: KeyboardEvent) => {
      this.callbacks.onUserInteract();
      if (e.repeat) return;

      // Ignore hotkeys when typing in an input if any
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      this.keys.add(e.code);

      if (e.code === 'KeyB' || e.code === 'Tab') {
        e.preventDefault();
        this.callbacks.onToggleShop();
      } else if (e.code === 'KeyC') {
        this.callbacks.onCycleCamera();
      } else if (e.code === 'KeyH') {
        this.callbacks.onToggleZen();
      } else if (e.code === 'KeyM') {
        this.callbacks.onToggleMute();
      } else if (e.code === 'KeyF') {
        this.callbacks.onTurboSmelt?.();
      } else if (e.code === 'Space') {
        e.preventDefault();
      }
    };

    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.onBlurBound = () => {
      this.keys.clear();
      this.touchMine = false;
      this.touchBoost = false;
      this.joySteer = 0;
      this.joyThrottle = 0;
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
  }

  public setJoystick(steer: number, throttle: number): void {
    this.callbacks.onUserInteract();
    this.joySteer = Math.max(-1, Math.min(1, steer));
    this.joyThrottle = Math.max(-1, Math.min(1, throttle));
  }

  public setTouchMine(active: boolean): void {
    this.callbacks.onUserInteract();
    this.touchMine = active;
  }

  public setTouchBoost(active: boolean): void {
    this.callbacks.onUserInteract();
    this.touchBoost = active;
  }

  public getThrottle(): number {
    let k = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) k += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) k -= 1;
    if (Math.abs(this.joyThrottle) > 0.05) return this.joyThrottle;
    return k;
  }

  public getSteer(): number {
    let k = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) k += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) k -= 1;
    if (Math.abs(this.joySteer) > 0.05) return this.joySteer;
    return k;
  }

  public isMiningPressed(): boolean {
    return this.touchMine || this.keys.has('Space') || this.keys.has('KeyE');
  }

  public isBoostPressed(): boolean {
    return this.touchBoost || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
  }
}
