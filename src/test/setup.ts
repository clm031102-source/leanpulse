import '@testing-library/jest-dom/vitest';

// jsdom has no page to scroll
window.scrollTo = () => {};
Element.prototype.scrollTo ??= () => {};

// nor fingers: a mouse event that also knows which one it was
if (typeof PointerEvent === 'undefined') {
  class FingerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    readonly isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? '';
      this.isPrimary = init.isPrimary ?? false;
    }
  }
  Object.assign(window, { PointerEvent: FingerEvent });
}
