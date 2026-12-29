import { config as c } from "./config";
import type { Action } from "./game";

// One owner per gesture. Listening on the play surface also covers the
// non-interactive HUD. Native buttons keep their normal tap behaviour.
export function bindSwipes(
  surface: HTMLElement,
  send: (action: Action) => void,
  doubleTap?: () => void,
) {
  let finger: number | null = null,
    pointer: number | null = null,
    x = 0,
    y = 0,
    locked = false;
  let last = -Infinity,
    pressed = 0;
  function release(cancelled: boolean) {
    const now = performance.now();
    if (cancelled || locked || now - pressed > 250) {
      last = -Infinity;
      return;
    }
    if (now - last <= 330) {
      last = -Infinity;
      doubleTap?.();
    } else last = now;
  }
  function start(a: number, b: number) {
    pressed = performance.now();
    x = a;
    y = b;
    locked = false;
  }
  function move(a: number, b: number) {
    const dx = a - x,
      dy = b - y;
    if (locked || Math.max(Math.abs(dx), Math.abs(dy)) < c.swipePixels) return;
    locked = true;
    send(
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? "right"
          : "left"
        : dy > 0
          ? "slide"
          : "jump",
    );
  }
  function button(e: Event) {
    return (
      e.target instanceof Element &&
      e.target.closest("button,a,input,select,textarea")
    );
  }
  function down(e: TouchEvent) {
    if (button(e)) return;
    if (e.cancelable) e.preventDefault();
    if (finger !== null || pointer !== null) return;
    const t = e.changedTouches[0];
    if (t) {
      finger = t.identifier;
      start(t.clientX, t.clientY);
    }
  }
  function drag(e: TouchEvent) {
    if (finger === null) return;
    if (e.cancelable) e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === finger) {
        move(t.clientX, t.clientY);
        break;
      }
    }
  }
  function end(e: TouchEvent) {
    for (let i = 0; i < e.changedTouches.length; i++)
      if (e.changedTouches[i].identifier === finger) {
        // A fast flick can finish before Android dispatches a move event.
        const t = e.changedTouches[i];
        if (e.type === "touchend" && !locked) move(t.clientX, t.clientY);
        finger = null;
        release(e.type === "touchcancel");
      }
  }
  function mouseDown(e: PointerEvent) {
    if (
      e.pointerType === "touch" ||
      button(e) ||
      !e.isPrimary ||
      e.button !== 0 ||
      finger !== null
    )
      return;
    pointer = e.pointerId;
    surface.setPointerCapture(pointer);
    start(e.clientX, e.clientY);
  }
  function mouseMove(e: PointerEvent) {
    if (e.pointerId === pointer) move(e.clientX, e.clientY);
  }
  function mouseEnd(e: PointerEvent) {
    if (e.pointerId === pointer) {
      pointer = null;
      release(e.type === "pointercancel");
    }
  }
  function reset() {
    finger = pointer = null;
    last = -Infinity;
  }
  surface.addEventListener("touchstart", down, { passive: false });
  surface.addEventListener("touchmove", drag, { passive: false });
  surface.addEventListener("touchend", end);
  surface.addEventListener("touchcancel", end);
  surface.addEventListener("pointerdown", mouseDown);
  surface.addEventListener("pointermove", mouseMove);
  surface.addEventListener("pointerup", mouseEnd);
  surface.addEventListener("pointercancel", mouseEnd);
  window.addEventListener("blur", reset);
  return () => {
    surface.removeEventListener("touchstart", down);
    surface.removeEventListener("touchmove", drag);
    surface.removeEventListener("touchend", end);
    surface.removeEventListener("touchcancel", end);
    surface.removeEventListener("pointerdown", mouseDown);
    surface.removeEventListener("pointermove", mouseMove);
    surface.removeEventListener("pointerup", mouseEnd);
    surface.removeEventListener("pointercancel", mouseEnd);
    window.removeEventListener("blur", reset);
  };
}
