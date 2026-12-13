import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/**
 * Sliding selection indicator for a `.segmented` pill group: one thumb element that glides (transform only) to the
 * active item instead of the highlight jumping between buttons. The width snaps; the position animates.
 */
@Directive({ selector: '[appSegmentedThumb]' })
export class SegmentedThumb {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const thumb = document.createElement('span');
    thumb.className = 'segmented__thumb';
    thumb.setAttribute('aria-hidden', 'true');
    let first = true;
    const place = () => {
      const active = this.host.querySelector<HTMLElement>('.segmented__item--active');
      if (!active) { thumb.style.opacity = '0'; return; }
      if (first) thumb.style.transition = 'none';
      thumb.style.opacity = '1';
      thumb.style.width = `${active.offsetWidth}px`;
      thumb.style.transform = `translateX(${active.offsetLeft}px)`;
      if (first) { void thumb.offsetWidth; thumb.style.transition = ''; first = false; }
    };
    afterNextRender(() => {
      this.host.classList.add('segmented--thumb');
      this.host.prepend(thumb);
      place();
      const mo = new MutationObserver(place);
      mo.observe(this.host, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
      const ro = new ResizeObserver(place);
      ro.observe(this.host);
      this.cleanup = () => { mo.disconnect(); ro.disconnect(); };
    });
    inject(DestroyRef).onDestroy(() => this.cleanup());
  }
  private cleanup: () => void = () => {};
}
