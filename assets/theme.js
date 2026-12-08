/**
 * HALF HOLY - Bespoke OS 2.0 Web Components
 * Zero heavy frameworks. Native browser standards for maximum performance.
 */

// Fallback hover prefetch for browsers without native Speculation Rules (Firefox / older Safari)
if (!HTMLScriptElement.supports || !HTMLScriptElement.supports('speculationrules')) {
  const prefetchedUrls = new Set();
  document.addEventListener('pointerenter', (e) => {
    const link = e.target.closest('a[href^="/"]');
    if (!link || prefetchedUrls.has(link.href)) return;
    if (link.href.includes('/cart') || link.href.includes('/checkout') || link.href.includes('/admin')) return;
    prefetchedUrls.add(link.href);
    const prefetchLink = document.createElement('link');
    prefetchLink.rel = 'prefetch';
    prefetchLink.href = link.href;
    document.head.appendChild(prefetchLink);
  }, { passive: true, capture: true });
}

/**
 * Cart Drawer Custom Element
 */
class CartDrawer extends HTMLElement {
  constructor() {
    super();
    this.overlay = this.querySelector('[data-cart-overlay]');

    if (this.overlay) {
      this.overlay.addEventListener('click', () => this.close());
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.classList.contains('active')) this.close();
    });

    this.addEventListener('click', async (e) => {
      const closeBtn = e.target.closest('[data-cart-close]');
      if (closeBtn) {
        if (!closeBtn.getAttribute('href')) {
          e.preventDefault();
        }
        this.close();
        return;
      }

      const removeBtn = e.target.closest('[data-cart-remove]');
      if (removeBtn) {
        e.preventDefault();
        const line = removeBtn.dataset.line;
        removeBtn.disabled = true;
        try {
          const changeUrl = window.routes.cart_change_url.endsWith('.js') ? window.routes.cart_change_url : `${window.routes.cart_change_url}.js`;
          await fetch(changeUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify({ line: parseInt(line, 10), quantity: 0 })
          });
          await this.updateCart();
        } catch (err) {
          console.error(err);
        }
        return;
      }

      const qtyBtn = e.target.closest('[data-cart-qty-change]');
      if (qtyBtn) {
        e.preventDefault();
        const delta = parseInt(qtyBtn.dataset.cartQtyChange, 10);
        const currentQty = parseInt(qtyBtn.dataset.currentQty, 10);
        const newQty = Math.max(0, currentQty + delta);
        const line = qtyBtn.dataset.line;
        qtyBtn.disabled = true;
        try {
          const changeUrl = window.routes.cart_change_url.endsWith('.js') ? window.routes.cart_change_url : `${window.routes.cart_change_url}.js`;
          await fetch(changeUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify({ line: parseInt(line, 10), quantity: newQty })
          });
          await this.updateCart();
        } catch (err) {
          console.error(err);
        }
        return;
      }
    });
  }

  open() {
    this.classList.remove('hidden');
    this.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      this.classList.add('active');
      document.body.style.overflow = 'hidden';
      const closeBtn = this.querySelector('[data-cart-close]');
      if (closeBtn) closeBtn.focus();
    });
  }

  close() {
    this.classList.remove('active');
    this.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    setTimeout(() => {
      this.classList.add('hidden');
    }, 400);
  }

  async updateCart() {
    try {
      this.classList.add('is-loading');
      const res = await fetch(`${window.routes.cart_url}?sections=cart-drawer-items`);
      const data = await res.json();
      const html = data['cart-drawer-items'];
      const container = this.querySelector('[data-cart-items-container]');
      if (container && html) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const sectionEl = doc.querySelector('.shopify-section');
        container.innerHTML = sectionEl ? sectionEl.innerHTML : html;
      }
      const cartRes = await fetch(window.routes.cart_url + '.js');
      const cartData = await cartRes.json();
      document.querySelectorAll('[data-cart-count]').forEach(el => {
        el.textContent = `(${cartData.item_count})`;
      });
    } catch (e) {
      console.error(e);
    } finally {
      this.classList.remove('is-loading');
    }
  }
}
customElements.define('cart-drawer', CartDrawer);

/**
 * Product Form Custom Element (AJAX Add To Cart with Selling Plan Modal Support)
 */
class ProductForm extends HTMLElement {
  constructor() {
    super();
    this.form = this.querySelector('form');
    this.sellingPlanInput = this.querySelector('[data-selling-plan-input]');
    this.modal = this.querySelector('[data-subscription-modal]');
    this.openModalBtn = this.querySelector('[data-open-sub-modal]');
    this.confirmBtn = this.querySelector('[data-sub-modal-confirm]');

    this.initModal();

    if (this.form) {
      this.form.addEventListener('submit', this.onSubmit.bind(this));
    }
  }

  initModal() {
    if (!this.modal) return;

    if (this.openModalBtn) {
      this.openModalBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.openModal();
      });
    }

    const closeTriggers = this.modal.querySelectorAll('[data-sub-modal-close]');
    closeTriggers.forEach(btn => {
      btn.addEventListener('click', () => this.closeModal());
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.modal.classList.contains('hidden')) {
        this.closeModal();
      }
    });

    // Option cards selection
    const planCards = this.modal.querySelectorAll('[data-plan-card]');
    planCards.forEach(card => {
      card.addEventListener('click', () => {
        planCards.forEach(c => c.classList.remove('is-selected'));
        card.classList.add('is-selected');

        const radio = card.querySelector('input[type="radio"]');
        if (radio) {
          radio.checked = true;
          if (this.sellingPlanInput && radio.value && !radio.value.startsWith('sample-')) {
            this.sellingPlanInput.value = radio.value;
          }
        }
      });
    });

    // Confirm button inside modal
    if (this.confirmBtn) {
      this.confirmBtn.addEventListener('click', this.onConfirmSubscription.bind(this));
    }
  }

  openModal() {
    if (!this.modal) return;
    this.modal.classList.remove('hidden');
    this.modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  closeModal() {
    if (!this.modal) return;
    this.modal.classList.add('hidden');
    this.modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  async onConfirmSubscription(e) {
    if (e) e.preventDefault();
    if (!this.form) return;

    const btn = this.confirmBtn;
    const btnSpan = btn ? btn.querySelector('[data-sub-confirm-text]') : null;
    const originalText = btnSpan ? btnSpan.textContent : (btn ? btn.textContent : 'Confirm Subscription');

    if (btn) {
      btn.disabled = true;
      if (btnSpan) btnSpan.textContent = 'ADDING...';
    }

    try {
      const formData = new FormData(this.form);
      const activeRadio = this.modal.querySelector('input[name="modal_selling_plan"]:checked');
      const planId = (activeRadio && activeRadio.value) || (this.sellingPlanInput ? this.sellingPlanInput.value : '');

      if (planId && !planId.startsWith('sample-')) {
        formData.set('selling_plan', planId);
      } else {
        formData.delete('selling_plan');
      }

      const url = window.routes.cart_add_url.endsWith('.js') ? window.routes.cart_add_url : `${window.routes.cart_add_url}.js`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Accept': 'application/json' },
        body: formData
      });
      const data = await res.json();

      if (res.ok) {
        this.closeModal();
        const cartDrawer = document.querySelector('cart-drawer');
        if (cartDrawer) {
          await cartDrawer.updateCart();
          cartDrawer.open();
        }
      } else {
        alert(data.description || 'Could not add subscription to cart.');
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (btn) {
        btn.disabled = false;
        if (btnSpan) btnSpan.textContent = originalText;
      }
    }
  }

  async onSubmit(e) {
    e.preventDefault();
    const submitBtn = e.submitter || this.form.querySelector('[type="submit"]');
    const originalText = submitBtn ? submitBtn.innerText : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerText = 'ADDING...';
    }

    try {
      const formData = new FormData(this.form);
      // One-time purchase - omit selling plan
      formData.delete('selling_plan');

      const url = window.routes.cart_add_url.endsWith('.js') ? window.routes.cart_add_url : `${window.routes.cart_add_url}.js`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Accept': 'application/json' },
        body: formData
      });
      const data = await res.json();

      if (res.ok) {
        const cartDrawer = document.querySelector('cart-drawer');
        if (cartDrawer) {
          await cartDrawer.updateCart();
          cartDrawer.open();
        }
      } else {
        alert(data.description || 'Could not add to cart.');
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerText = originalText;
      }
    }
  }
}
customElements.define('product-form', ProductForm);

/**
 * Variant Selector Custom Element
 */
class VariantSelector extends HTMLElement {
  constructor() {
    super();
    this.addEventListener('change', this.onVariantChange.bind(this));
  }

  onVariantChange() {
    const selectedOptions = Array.from(this.querySelectorAll('input:checked')).map(el => el.value);
    const variantsData = JSON.parse(this.querySelector('[type="application/json"]').textContent);

    const currentVariant = variantsData.find(variant => {
      return !variant.options.map((option, index) => {
        return selectedOptions[index] === option;
      }).includes(false);
    });

    if (!currentVariant) return;

    // Update hidden master input
    const masterInput = document.querySelector(`input[name="id"]`);
    if (masterInput) masterInput.value = currentVariant.id;

    // Update Price
    const priceContainer = document.querySelector('[data-product-price]');
    if (priceContainer) {
      priceContainer.textContent = (currentVariant.price / 100).toFixed(2) + ' ' + (window.Shopify?.currency?.active || 'USD');
    }

    // Update URL without full page reload
    window.history.replaceState({}, '', `${this.dataset.url}?variant=${currentVariant.id}`);

    // Update Gallery image if variant has featured image
    if (currentVariant.featured_media) {
      const activeImg = document.querySelector(`[data-media-id="${currentVariant.featured_media.id}"]`);
      if (activeImg) {
        activeImg.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    // Update Add to Cart / Subscribe button states
    const submitBtn = document.querySelector('[data-add-to-cart-btn]');
    const oneTimeBtn = document.querySelector('.product-purchase__btn--one-time');

    if (submitBtn) {
      submitBtn.disabled = !currentVariant.available;
      const subSpan = submitBtn.querySelector('span');
      if (subSpan) {
        subSpan.textContent = currentVariant.available ? (submitBtn.dataset.originalText || 'Subscribe and Save') : 'SOLD OUT';
      } else {
        submitBtn.textContent = currentVariant.available ? (submitBtn.dataset.originalText || 'Subscribe and Save') : 'SOLD OUT';
      }
    }

    if (oneTimeBtn) {
      oneTimeBtn.disabled = !currentVariant.available;
      oneTimeBtn.textContent = currentVariant.available ? '+ Add to Cart' : 'SOLD OUT';
    }

    // Update Modal prices
    const modalCards = document.querySelectorAll('[data-plan-card]');
    modalCards.forEach(card => {
      const radio = card.querySelector('.subscription-modal__radio');
      const priceEl = card.querySelector('[data-card-price]');
      if (radio && priceEl) {
        const discount = parseFloat(radio.dataset.discount) || 0;
        const discountedCents = Math.round(currentVariant.price * (100 - discount) / 100);
        priceEl.textContent = (discountedCents / 100).toFixed(2);
      }
    });
  }
}
customElements.define('variant-selector', VariantSelector);

/**
 * Accordion Drawer for PDP
 */
class AccordionDrawer extends HTMLElement {
  connectedCallback() {
    const allDetails = Array.from(this.querySelectorAll('details'));

    function closeItem(target) {
      if (!target.open || target.classList.contains('is-closing')) return;

      target.classList.add('is-closing');
      target.classList.remove('is-open');
      target.style.overflow = 'hidden';

      const startHeight = `${target.offsetHeight}px`;
      const targetSummary = target.querySelector('summary');
      const endHeight = `${targetSummary.offsetHeight}px`;

      if (target._faqAnim) target._faqAnim.cancel();

      target._faqAnim = target.animate(
        { height: [startHeight, endHeight] },
        { duration: 400, easing: 'ease-in-out' }
      );

      target._faqAnim.onfinish = () => {
        target.open = false;
        target.classList.remove('is-closing');
        target._faqAnim = null;
        target.style.height = '';
        target.style.overflow = '';
      };

      target._faqAnim.oncancel = () => {
        target.classList.remove('is-closing');
        target._faqAnim = null;
      };
    }

    function openItem(target) {
      target.classList.remove('is-closing');
      target.classList.add('is-open');
      target.style.overflow = 'hidden';

      const startHeight = `${target.offsetHeight}px`;
      target.open = true;

      window.requestAnimationFrame(() => {
        const targetSummary = target.querySelector('summary');
        const targetContent = target.querySelector('.faq__content');
        const endHeight = `${targetSummary.offsetHeight + targetContent.offsetHeight}px`;

        if (target._faqAnim) target._faqAnim.cancel();

        target._faqAnim = target.animate(
          { height: [startHeight, endHeight] },
          { duration: 400, easing: 'ease-in-out' }
        );

        target._faqAnim.onfinish = () => {
          target.open = true;
          target._faqAnim = null;
          target.style.height = '';
          target.style.overflow = '';
        };

        target._faqAnim.oncancel = () => {
          target._faqAnim = null;
        };
      });
    }

    allDetails.forEach((details) => {
      const summary = details.querySelector('summary');
      const content = details.querySelector('.faq__content');
      if (!summary || !content) return;

      if (details.open) {
        details.classList.add('is-open');
      }

      summary.addEventListener('click', (e) => {
        e.preventDefault();

        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          const willOpen = !details.open;
          allDetails.forEach((other) => {
            if (other !== details) {
              other.open = false;
              other.classList.remove('is-open', 'is-closing');
            }
          });
          details.open = willOpen;
          details.classList.toggle('is-open', willOpen);
          return;
        }

        const isCurrentlyOpen = details.open && !details.classList.contains('is-closing');

        if (isCurrentlyOpen) {
          closeItem(details);
        } else {
          allDetails.forEach((other) => {
            if (other !== details && (other.open || other.classList.contains('is-open'))) {
              closeItem(other);
            }
          });
          openItem(details);
        }
      });
    });
  }
}
customElements.define('accordion-drawer', AccordionDrawer);

/**
 * Attach horizontal swipe detection without interfering with vertical scroll.
 */
function attachHorizontalSwipe(el, { onNext, onPrev, threshold = 40 }) {
  if (!el) return;
  let startX = 0;
  let startY = 0;

  el.addEventListener('touchstart', (e) => {
    const touch = e.changedTouches[0];
    startX = touch.screenX;
    startY = touch.screenY;
  }, { passive: true });

  el.addEventListener('touchend', (e) => {
    const touch = e.changedTouches[0];
    const dx = touch.screenX - startX;
    const dy = touch.screenY - startY;

    if (Math.abs(dx) <= threshold || Math.abs(dx) <= Math.abs(dy)) return;

    if (dx < 0) {
      onNext?.();
    } else {
      onPrev?.();
    }
  }, { passive: true });
}

/**
 * Finger-following infinite horizontal swipe carousel.
 */
class InfiniteSwipeTrack {
  constructor({ viewport, track, slides, cloneCount = 1, slideRatio = 1, slideWidth = null, gap = 0, initialIndex = 0, onChange }) {
    this.viewport = viewport;
    this.track = track;
    this.slides = slides;
    this.count = slides.length;
    this.cloneCount = this.count > 1 ? cloneCount : 0;
    this.slideRatio = slideRatio;
    this.slideWidth = slideWidth;
    this.gap = gap;
    this.onChange = onChange;
    this.realIndex = Math.max(0, Math.min(initialIndex, this.count - 1));
    this.trackIndex = this.realIndex + this.cloneCount;
    this.isAnimating = false;
    this.snapTimer = null;

    if (this.count > 1) {
      this.buildClones();
    }
    this.allSlides = Array.from(this.track.children);

    this.jumpTo(this.trackIndex);
    this.bindEvents();
  }

  buildClones() {
    const before = [];
    const after = [];
    for (let i = 0; i < this.cloneCount; i++) {
      const prevIdx = ((this.count - this.cloneCount + i) % this.count + this.count) % this.count;
      const prevClone = this.slides[prevIdx].cloneNode(true);
      prevClone.setAttribute('aria-hidden', 'true');
      prevClone.dataset.clone = 'true';
      before.push(prevClone);

      const nextIdx = i % this.count;
      const nextClone = this.slides[nextIdx].cloneNode(true);
      nextClone.setAttribute('aria-hidden', 'true');
      nextClone.dataset.clone = 'true';
      after.push(nextClone);
    }
    before.forEach(c => this.track.insertBefore(c, this.track.firstChild));
    after.forEach(c => this.track.appendChild(c));
  }

  getMetrics() {
    const vw = this.viewport.clientWidth || window.innerWidth;
    const ratio = typeof this.slideRatio === 'function' ? this.slideRatio() : this.slideRatio;
    const slideWidth = this.slideWidth
      ? (typeof this.slideWidth === 'function' ? this.slideWidth(vw) : this.slideWidth)
      : vw * ratio;
    const step = slideWidth + this.gap;
    const centerOffset = (vw - slideWidth) / 2;
    return { vw, slideWidth, step, centerOffset };
  }

  getTranslateX(tIdx) {
    const { step, centerOffset } = this.getMetrics();
    return centerOffset - tIdx * step;
  }

  setActiveSlide(tIdx, instant = false) {
    this.allSlides.forEach((slide, i) => {
      const active = i === tIdx;
      if (instant) slide.style.transition = 'none';
      slide.classList.toggle('is-active', active);
    });
    if (instant) {
      this.track.offsetHeight;
      requestAnimationFrame(() => {
        this.allSlides.forEach(s => { s.style.transition = ''; });
      });
    }
  }

  jumpTo(tIdx) {
    this.trackIndex = tIdx;
    this.track.style.transition = 'none';
    this.track.style.transform = `translate3d(${this.getTranslateX(tIdx)}px, 0, 0)`;
    this.setActiveSlide(tIdx, true);
  }

  animateTo(tIdx) {
    if (this.snapTimer) {
      clearTimeout(this.snapTimer);
      this.snapTimer = null;
    }

    this.trackIndex = tIdx;
    this.realIndex = ((tIdx - this.cloneCount) % this.count + this.count) % this.count;
    this.isAnimating = true;

    this.track.style.transition = 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)';
    this.track.style.transform = `translate3d(${this.getTranslateX(tIdx)}px, 0, 0)`;
    this.setActiveSlide(tIdx, false);
    this.onChange?.(this.realIndex);

    this.snapTimer = setTimeout(() => this.settleLoop(), 340);
  }

  settleLoop() {
    if (this.snapTimer) {
      clearTimeout(this.snapTimer);
      this.snapTimer = null;
    }
    this.isAnimating = false;
    if (this.count <= 1) return;

    if (this.trackIndex < this.cloneCount || this.trackIndex >= this.cloneCount + this.count) {
      this.jumpTo(this.realIndex + this.cloneCount);
    }
  }

  goTo(realIdx) {
    if (this.count <= 1) return;
    const normalized = ((realIdx % this.count) + this.count) % this.count;
    if (normalized === this.realIndex && !this.isAnimating) return;
    this.settleLoop();
    this.animateTo(normalized + this.cloneCount);
  }

  bindEvents() {
    this.track.addEventListener('transitionend', (e) => {
      if (e.target === this.track && e.propertyName === 'transform') {
        this.settleLoop();
      }
    });

    window.addEventListener('resize', () => {
      this.jumpTo(this.realIndex + this.cloneCount);
    }, { passive: true });

    if (this.count <= 1) return;

    let startX = 0;
    let startY = 0;
    let currentDx = 0;
    let isHorizontal = null;
    let baseTranslate = 0;

    this.viewport.addEventListener('touchstart', (e) => {
      this.settleLoop();
      const touch = e.changedTouches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      currentDx = 0;
      isHorizontal = null;
      baseTranslate = this.getTranslateX(this.trackIndex);
      this.track.style.transition = 'none';
    }, { passive: true });

    this.viewport.addEventListener('touchmove', (e) => {
      const touch = e.changedTouches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (isHorizontal === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        isHorizontal = Math.abs(dx) > Math.abs(dy);
      }

      if (!isHorizontal) return;
      e.preventDefault();

      const { step } = this.getMetrics();
      currentDx = Math.max(-step, Math.min(step, dx));
      this.track.style.transform = `translate3d(${baseTranslate + currentDx}px, 0, 0)`;
    }, { passive: false });

    const onTouchEnd = () => {
      if (!isHorizontal) return;
      const { step } = this.getMetrics();
      const threshold = Math.min(48, step * 0.18);

      if (currentDx < -threshold) {
        this.animateTo(this.trackIndex + 1);
      } else if (currentDx > threshold) {
        this.animateTo(this.trackIndex - 1);
      } else {
        this.animateTo(this.trackIndex);
      }
      isHorizontal = null;
    };

    this.viewport.addEventListener('touchend', onTouchEnd, { passive: true });
    this.viewport.addEventListener('touchcancel', onTouchEnd, { passive: true });
  }
}

class ProductGallery extends HTMLElement {
  connectedCallback() {
    this.thumbs = Array.from(this.querySelectorAll('[data-thumb-index]'));
    this.mainImg = this.querySelector('[data-main-image]');
    this.featuredMedia = this.querySelector('[data-featured-media]');
    this.currentIndex = Math.max(0, this.thumbs.findIndex(t => t.classList.contains('is-active')));

    this.thumbs.forEach(thumb => {
      thumb.addEventListener('click', () => this.selectThumb(thumb));
      thumb.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.selectThumb(thumb);
        }
      });
    });

    this.initMobileCarousel();

    const samplePicker = this.querySelector('[data-sample-variant-picker]');
    if (samplePicker) {
      samplePicker.querySelectorAll('[data-option-group]').forEach(btn => {
        btn.addEventListener('click', () => {
          const group = btn.dataset.optionGroup;
          samplePicker.querySelectorAll(`[data-option-group="${group}"]`).forEach(b => b.classList.remove('is-selected'));
          btn.classList.add('is-selected');
        });
      });
    }
  }

  initMobileCarousel() {
    if (!this.featuredMedia || !this.thumbs.length) return;

    const viewport = document.createElement('div');
    viewport.className = 'product-purchase__mobile-viewport';

    const track = document.createElement('div');
    track.className = 'product-purchase__mobile-track';

    const slides = this.thumbs.map((thumb, i) => {
      const slide = document.createElement('div');
      slide.className = 'product-purchase__mobile-slide';
      const img = document.createElement('img');
      img.className = 'product-purchase__mobile-slide-img';
      img.src = thumb.dataset.fullSrc || thumb.querySelector('img')?.src || '';
      img.alt = thumb.querySelector('img')?.alt || `Product image ${i + 1}`;
      img.decoding = 'async';
      img.loading = i === this.currentIndex ? 'eager' : 'lazy';
      slide.appendChild(img);
      track.appendChild(slide);
      return slide;
    });

    viewport.appendChild(track);
    this.featuredMedia.appendChild(viewport);

    this.mobileCarousel = new InfiniteSwipeTrack({
      viewport,
      track,
      slides,
      cloneCount: 2,
      slideRatio: 0.8,
      gap: 6,
      initialIndex: this.currentIndex,
      onChange: (index) => {
        this.syncThumbState(this.thumbs[index]);
      }
    });
  }

  syncThumbState(thumb) {
    if (!thumb) return;
    const idx = this.thumbs.indexOf(thumb);
    if (idx !== -1) this.currentIndex = idx;

    this.thumbs.forEach(t => {
      t.classList.remove('is-active');
      t.setAttribute('aria-selected', 'false');
    });
    thumb.classList.add('is-active');
    thumb.setAttribute('aria-selected', 'true');
    const fullSrc = thumb.dataset.fullSrc;
    if (fullSrc && this.mainImg) {
      this.mainImg.src = fullSrc;
      this.mainImg.srcset = '';
    }
  }

  selectThumb(thumb) {
    if (!thumb) return;
    this.syncThumbState(thumb);
    if (this.mobileCarousel) {
      this.mobileCarousel.goTo(this.currentIndex);
    }
  }
}
customElements.define('product-gallery', ProductGallery);


class CampaignGallery extends HTMLElement {
  connectedCallback() {
    this.initDesktop();
    this.initMobile();
  }

  initDesktop() {
    const stickyCol = this.querySelector('.campaign-gallery__sticky-col');
    const scrollItems = Array.from(this.querySelectorAll('[data-scroll-item]'));
    const stackBtns = Array.from(this.querySelectorAll('[data-stack-btn]'));
    if (!stickyCol || !scrollItems.length || !stackBtns.length) return;

    stackBtns.forEach((btn, index) => {
      btn.addEventListener('click', () => {
        if (scrollItems[index]) {
          scrollItems[index].scrollIntoView({ behavior: 'smooth' });
        }
      });
    });

    const thumbHeight = 82;
    const totalThumbs = stackBtns.length;

    const updateStack = () => {
      if (window.innerWidth <= 767) return;

      const vh = window.innerHeight;
      const baseStackTop = Math.max(64, (vh - totalThumbs * thumbHeight) / 2);
      const stickyRect = stickyCol.getBoundingClientRect();

      let closestIndex = 0;
      let minDistance = Infinity;

      scrollItems.forEach((item, index) => {
        const itemRect = item.getBoundingClientRect();
        const itemCenterInSticky = (itemRect.top + itemRect.height / 2) - stickyRect.top;
        const stackY = baseStackTop + index * thumbHeight;
        const targetY = itemCenterInSticky - thumbHeight / 2;
        const finalY = Math.max(stackY, targetY);

        const btn = stackBtns[index];
        if (btn) {
          btn.style.transform = `translate3d(0, ${Math.round(finalY)}px, 0)`;
        }

        const dist = Math.abs(itemRect.top + itemRect.height / 2 - vh / 2);
        if (dist < minDistance) {
          minDistance = dist;
          closestIndex = index;
        }
      });

      stackBtns.forEach((b, i) => {
        b.classList.toggle('is-active', i === closestIndex);
      });

      scrollItems.forEach((item, i) => {
        item.classList.toggle('is-active', i === closestIndex);
      });
    };

    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          updateStack();
          ticking = false;
        });
        ticking = true;
      }
    };

    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          window.addEventListener('scroll', onScroll, { passive: true });
          window.addEventListener('resize', onScroll, { passive: true });
          updateStack();
        } else {
          window.removeEventListener('scroll', onScroll);
          window.removeEventListener('resize', onScroll);
        }
      });
    }, { rootMargin: '300px 0px' });

    sectionObserver.observe(this);
    updateStack();
  }

  initMobile() {
    const mobileStage = this.querySelector('.campaign-gallery__mobile-stage');
    const mobileTabs = Array.from(this.querySelectorAll('[data-mobile-tab]'));
    const mobileTabsWrap = this.querySelector('.campaign-gallery__mobile-tabs');
    const mobileSlides = Array.from(this.querySelectorAll('[data-mobile-slide]'));
    if (!mobileStage || !mobileTabs.length || !mobileSlides.length) return;

    const track = document.createElement('div');
    track.className = 'campaign-gallery__mobile-track';
    mobileSlides.forEach(slide => track.appendChild(slide));
    mobileStage.appendChild(track);

    const setActiveTab = (index) => {
      mobileTabs.forEach((t, i) => {
        const isActive = i === index;
        t.classList.toggle('is-active', isActive);
        t.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });

      const activeTab = mobileTabs[index];
      if (mobileTabsWrap && activeTab && mobileTabsWrap.scrollWidth > mobileTabsWrap.clientWidth) {
        const targetLeft = activeTab.offsetLeft - (mobileTabsWrap.clientWidth - activeTab.clientWidth) / 2;
        mobileTabsWrap.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
      }
    };

    const carousel = new InfiniteSwipeTrack({
      viewport: mobileStage,
      track,
      slides: mobileSlides,
      cloneCount: 1,
      slideRatio: 1,
      gap: 0,
      initialIndex: 0,
      onChange: setActiveTab
    });

    mobileTabs.forEach((tab, index) => {
      tab.addEventListener('click', () => {
        setActiveTab(index);
        carousel.goTo(index);
      });
    });
  }
}
customElements.define('campaign-gallery', CampaignGallery);


class HomeProductSlider extends HTMLElement {
  connectedCallback() {
    const viewport = this.querySelector('[data-slider-viewport]');
    const track = this.querySelector('[data-slider-track]');
    const slides = Array.from(this.querySelectorAll('[data-slider-slide]'));
    const thumbs = Array.from(this.querySelectorAll('[data-slider-thumb]'));
    if (!viewport || !track || !slides.length) return;

    const initialIndex = parseInt(this.dataset.initialIndex || '0', 10);

    const setActiveThumb = (index) => {
      thumbs.forEach((thumb, i) => {
        const isActive = i === index;
        thumb.classList.toggle('is-active', isActive);
        thumb.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
    };

    const carousel = new InfiniteSwipeTrack({
      viewport,
      track,
      slides,
      cloneCount: 2,
      slideWidth: (vw) => (window.innerWidth <= 767 ? vw : 360),
      gap: 4,
      initialIndex,
      onChange: setActiveThumb
    });

    thumbs.forEach((thumb, index) => {
      thumb.addEventListener('click', () => {
        setActiveThumb(index);
        carousel.goTo(index);
      });
    });

    track.addEventListener('click', (e) => {
      const slide = e.target.closest('[data-slider-slide]');
      if (!slide) return;
      const idx = parseInt(slide.dataset.slideIndex, 10);
      if (!Number.isNaN(idx) && idx !== carousel.realIndex) {
        setActiveThumb(idx);
        carousel.goTo(idx);
      }
    });
  }
}
customElements.define('home-product-slider', HomeProductSlider);


class HomeFeaturedGallery extends HTMLElement {
  connectedCallback() {
    this.initDesktopGallery();
    this.initMobileGallery();
    this.initSamplePicker();
  }

  initSamplePicker() {
    const samplePicker = this.querySelector('[data-sample-variant-picker]');
    if (!samplePicker) return;
    samplePicker.querySelectorAll('[data-option-group]').forEach(btn => {
      btn.addEventListener('click', () => {
        const group = btn.dataset.optionGroup;
        samplePicker.querySelectorAll(`[data-option-group="${group}"]`).forEach(b => b.classList.remove('is-selected'));
        btn.classList.add('is-selected');
      });
    });
  }

  initDesktopGallery() {
    const scrollItems = Array.from(this.querySelectorAll('[data-scroll-item]'));
    if (!scrollItems.length) return;

    const updateActiveItem = () => {
      if (window.innerWidth <= 767) return;
      const vh = window.innerHeight;
      let closestIndex = 0;
      let minDistance = Infinity;

      scrollItems.forEach((item, index) => {
        const rect = item.getBoundingClientRect();
        const dist = Math.abs(rect.top + rect.height / 2 - vh / 2);
        if (dist < minDistance) {
          minDistance = dist;
          closestIndex = index;
        }
      });

      scrollItems.forEach((item, i) => {
        item.classList.toggle('is-active', i === closestIndex);
      });
    };

    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          updateActiveItem();
          ticking = false;
        });
        ticking = true;
      }
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          window.addEventListener('scroll', onScroll, { passive: true });
          window.addEventListener('resize', onScroll, { passive: true });
          updateActiveItem();
        } else {
          window.removeEventListener('scroll', onScroll);
          window.removeEventListener('resize', onScroll);
        }
      });
    }, { rootMargin: '300px 0px' });

    observer.observe(this);
    updateActiveItem();
  }

  initMobileGallery() {
    const mobileStage = this.querySelector('.home-featured__mobile-stage');
    const mobileTabs = Array.from(this.querySelectorAll('[data-mobile-tab]'));
    const mobileTabsWrap = this.querySelector('.home-featured__mobile-tabs');
    const mobileSlides = Array.from(this.querySelectorAll('[data-mobile-slide]'));
    if (!mobileStage || !mobileTabs.length || !mobileSlides.length) return;

    const track = document.createElement('div');
    track.className = 'home-featured__mobile-track';
    mobileSlides.forEach(slide => track.appendChild(slide));
    mobileStage.appendChild(track);

    const setActiveTab = (index) => {
      mobileTabs.forEach((t, i) => {
        const isActive = i === index;
        t.classList.toggle('is-active', isActive);
        t.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });

      const activeTab = mobileTabs[index];
      if (mobileTabsWrap && activeTab && mobileTabsWrap.scrollWidth > mobileTabsWrap.clientWidth) {
        const targetLeft = activeTab.offsetLeft - (mobileTabsWrap.clientWidth - activeTab.clientWidth) / 2;
        mobileTabsWrap.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
      }
    };

    const carousel = new InfiniteSwipeTrack({
      viewport: mobileStage,
      track,
      slides: mobileSlides,
      cloneCount: 1,
      slideRatio: 1,
      gap: 0,
      initialIndex: 0,
      onChange: setActiveTab
    });

    mobileTabs.forEach((tab, index) => {
      tab.addEventListener('click', () => {
        setActiveTab(index);
        carousel.goTo(index);
      });
    });
  }
}
customElements.define('home-featured-gallery', HomeFeaturedGallery);


/**
 * Hero Section Custom Element (Auto-switching Gallery & Click-to-switch)
 */
class HeroSection extends HTMLElement {
  constructor() {
    super();
    this.slides = Array.from(this.querySelectorAll('[data-hero-slide]'));
    this.thumbs = Array.from(this.querySelectorAll('[data-hero-thumb]'));
    this.titleEl = this.querySelector('[data-hero-product-title]');
    this.linkEl = this.querySelector('[data-hero-product-link]');
    this.modal = this.querySelector('[data-hero-floating-modal]');
    this.modalClose = this.querySelector('[data-hero-modal-close]');
    this.speed = parseInt(this.dataset.autoplaySpeed, 10) || 4000;
    this.currentIndex = 0;
    this.timer = null;
  }

  connectedCallback() {
    if (this.thumbs.length > 0) {
      this.thumbs.forEach((thumb, idx) => {
        thumb.addEventListener('click', (e) => {
          e.preventDefault();
          this.goToSlide(idx);
          this.resetAutoplay();
        });
      });
    }

    if (this.modal) {
      const showNewsletterModal = () => {
        this.modal.classList.remove('is-dismissed');
        this.modal.classList.add('is-visible');
      };

      if (window.location.hash === '#newsletter') {
        showNewsletterModal();
      } else {
        setTimeout(() => {
          if (!this.modal.classList.contains('is-dismissed')) {
            this.modal.classList.add('is-visible');
          }
        }, 3000);
      }

      window.addEventListener('hashchange', () => {
        if (window.location.hash === '#newsletter') {
          showNewsletterModal();
        }
      });

      document.querySelectorAll('a[href$="#newsletter"]').forEach((link) => {
        link.addEventListener('click', () => {
          showNewsletterModal();
        });
      });

      if (this.modalClose) {
        this.modalClose.addEventListener('click', () => {
          this.modal.classList.remove('is-visible');
          this.modal.classList.add('is-dismissed');
        });
      }
    }

    this.addEventListener('pointerenter', () => this.stopAutoplay());
    this.addEventListener('pointerleave', () => this.startAutoplay());

    attachHorizontalSwipe(this, {
      threshold: 50,
      onNext: () => {
        this.nextSlide();
        this.resetAutoplay();
      },
      onPrev: () => {
        this.prevSlide();
        this.resetAutoplay();
      }
    });

    this.startAutoplay();
  }

  goToSlide(index) {
    if (index === this.currentIndex || index < 0 || index >= this.slides.length) return;

    // Previous active
    const prevSlide = this.slides[this.currentIndex];
    const prevThumb = this.thumbs[this.currentIndex];
    if (prevSlide) {
      prevSlide.classList.remove('is-active');
      prevSlide.setAttribute('aria-hidden', 'true');
    }
    if (prevThumb) {
      prevThumb.classList.remove('is-active');
      prevThumb.setAttribute('aria-selected', 'false');
    }

    this.currentIndex = index;

    // Next active
    const nextSlide = this.slides[this.currentIndex];
    const nextThumb = this.thumbs[this.currentIndex];
    if (nextSlide) {
      nextSlide.classList.add('is-active');
      nextSlide.setAttribute('aria-hidden', 'false');
    }
    if (nextThumb) {
      nextThumb.classList.add('is-active');
      nextThumb.setAttribute('aria-selected', 'true');
    }

    // Update Title & Link with quick smooth fade
    if (nextSlide && (this.titleEl || this.linkEl)) {
      const nextTitle = nextSlide.dataset.productTitle || '';
      const nextUrl = nextSlide.dataset.productUrl || '#';

      if (this.titleEl) {
        this.titleEl.style.opacity = '0';
        setTimeout(() => {
          this.titleEl.textContent = nextTitle;
          this.titleEl.style.opacity = '1';
        }, 150);
      }
      if (this.linkEl) {
        this.linkEl.href = nextUrl;
      }
    }
  }

  nextSlide() {
    if (this.slides.length <= 1) return;
    const nextIndex = (this.currentIndex + 1) % this.slides.length;
    this.goToSlide(nextIndex);
  }

  prevSlide() {
    if (this.slides.length <= 1) return;
    const prevIndex = (this.currentIndex - 1 + this.slides.length) % this.slides.length;
    this.goToSlide(prevIndex);
  }

  startAutoplay() {
    this.stopAutoplay();
    if (this.slides.length > 1 && this.speed > 0) {
      this.timer = setInterval(() => this.nextSlide(), this.speed);
    }
  }

  stopAutoplay() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  resetAutoplay() {
    this.stopAutoplay();
    this.startAutoplay();
  }

  disconnectedCallback() {
    this.stopAutoplay();
  }
}
customElements.define('hero-section', HeroSection);

/**
 * Home Story Showcase Custom Element (Full-screen Story Frame Switcher)
 */
class HomeStoryShowcase extends HTMLElement {
  constructor() {
    super();
    this.slides = Array.from(this.querySelectorAll('[data-story-slide]'));
    this.thumbs = Array.from(this.querySelectorAll('[data-story-thumb]'));
    this.speed = parseInt(this.dataset.autoplaySpeed, 10) || 0;
    this.currentIndex = 0;
    this.timer = null;
  }

  connectedCallback() {
    this.thumbs.forEach((thumb, idx) => {
      thumb.addEventListener('click', (e) => {
        e.preventDefault();
        this.goToSlide(idx);
        this.resetAutoplay();
      });

      thumb.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          const nextIdx = (idx + 1) % this.thumbs.length;
          this.goToSlide(nextIdx);
          this.thumbs[nextIdx]?.focus();
          this.resetAutoplay();
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          const prevIdx = (idx - 1 + this.thumbs.length) % this.thumbs.length;
          this.goToSlide(prevIdx);
          this.thumbs[prevIdx]?.focus();
          this.resetAutoplay();
        }
      });
    });

    attachHorizontalSwipe(this, {
      threshold: 50,
      onNext: () => {
        this.nextSlide();
        this.resetAutoplay();
      },
      onPrev: () => {
        this.prevSlide();
        this.resetAutoplay();
      }
    });

    this.startAutoplay();
  }

  goToSlide(index) {
    if (index === this.currentIndex || index < 0 || index >= this.slides.length) return;

    const prevSlide = this.slides[this.currentIndex];
    const prevThumb = this.thumbs[this.currentIndex];
    if (prevSlide) {
      prevSlide.classList.remove('is-active');
      prevSlide.setAttribute('aria-hidden', 'true');
    }
    if (prevThumb) {
      prevThumb.classList.remove('is-active');
      prevThumb.setAttribute('aria-selected', 'false');
    }

    this.currentIndex = index;

    const nextSlide = this.slides[this.currentIndex];
    const nextThumb = this.thumbs[this.currentIndex];
    if (nextSlide) {
      nextSlide.classList.add('is-active');
      nextSlide.setAttribute('aria-hidden', 'false');
    }
    if (nextThumb) {
      nextThumb.classList.add('is-active');
      nextThumb.setAttribute('aria-selected', 'true');
    }
  }

  nextSlide() {
    if (this.slides.length <= 1) return;
    this.goToSlide((this.currentIndex + 1) % this.slides.length);
  }

  prevSlide() {
    if (this.slides.length <= 1) return;
    this.goToSlide((this.currentIndex - 1 + this.slides.length) % this.slides.length);
  }

  startAutoplay() {
    this.stopAutoplay();
    if (this.slides.length > 1 && this.speed > 0) {
      this.timer = setInterval(() => this.nextSlide(), this.speed);
    }
  }

  stopAutoplay() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  resetAutoplay() {
    this.stopAutoplay();
    this.startAutoplay();
  }

  disconnectedCallback() {
    this.stopAutoplay();
  }
}
customElements.define('home-story-showcase', HomeStoryShowcase);

/**
 * Home Featured Product Card Gallery (4-thumb vertical switcher per card)
 */
class HomeProductCardGallery extends HTMLElement {
  connectedCallback() {
    this.slides = Array.from(this.querySelectorAll('[data-card-slide]'));
    this.thumbs = Array.from(this.querySelectorAll('[data-card-thumb]'));
    this.currentIndex = 0;

    if (this.slides.length <= 1) return;

    this.thumbs.forEach((thumb, idx) => {
      thumb.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.goTo(idx);
      });
    });

    attachHorizontalSwipe(this, {
      threshold: 40,
      onNext: () => this.goTo((this.currentIndex + 1) % this.slides.length),
      onPrev: () => this.goTo((this.currentIndex - 1 + this.slides.length) % this.slides.length)
    });
  }

  goTo(index) {
    if (index === this.currentIndex || index < 0 || index >= this.slides.length) return;

    const prevSlide = this.slides[this.currentIndex];
    const prevThumb = this.thumbs[this.currentIndex];
    if (prevSlide) {
      prevSlide.classList.remove('is-active');
      prevSlide.setAttribute('aria-hidden', 'true');
    }
    if (prevThumb) {
      prevThumb.classList.remove('is-active');
      prevThumb.setAttribute('aria-selected', 'false');
    }

    this.currentIndex = index;

    const nextSlide = this.slides[this.currentIndex];
    const nextThumb = this.thumbs[this.currentIndex];
    if (nextSlide) {
      nextSlide.classList.add('is-active');
      nextSlide.setAttribute('aria-hidden', 'false');
    }
    if (nextThumb) {
      nextThumb.classList.add('is-active');
      nextThumb.setAttribute('aria-selected', 'true');
    }
  }
}
customElements.define('home-product-card-gallery', HomeProductCardGallery);

const initHeaderNav = () => {
  const header = document.querySelector('.site-header');
  if (!header) return;

  const menuTrigger = header.querySelector('[data-mobile-menu-trigger]');
  const aboutTriggers = header.querySelectorAll('[data-about-trigger]');
  const aboutPanel = header.querySelector('[data-about-panel]');

  const closeMobileMenu = () => {
    if (!menuTrigger) return;
    header.classList.remove('is-menu-open');
    menuTrigger.setAttribute('aria-expanded', 'false');
  };

  const closeAbout = () => {
    if (!aboutPanel || !header.classList.contains('is-about-open')) return;
    header.classList.remove('is-about-open');
    aboutPanel.setAttribute('aria-hidden', 'true');
    aboutTriggers.forEach((btn) => btn.setAttribute('aria-expanded', 'false'));
  };

  const openAbout = () => {
    if (!aboutPanel) return;
    closeMobileMenu();
    header.classList.add('is-about-open');
    aboutPanel.setAttribute('aria-hidden', 'false');
    aboutTriggers.forEach((btn) => btn.setAttribute('aria-expanded', 'true'));
  };

  if (menuTrigger) {
    menuTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAbout();
      const isOpen = header.classList.toggle('is-menu-open');
      menuTrigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    document.addEventListener('click', (e) => {
      if (header.classList.contains('is-menu-open') && !header.contains(e.target)) {
        closeMobileMenu();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && header.classList.contains('is-menu-open')) {
        closeMobileMenu();
      }
    });
  }

  if (aboutTriggers.length && aboutPanel) {
    aboutTriggers.forEach((trigger) => {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        if (header.classList.contains('is-about-open')) {
          closeAbout();
        } else {
          openAbout();
        }
      });
    });

    document.addEventListener('mousemove', (e) => {
      if (!header.classList.contains('is-about-open')) return;
      const rect = aboutPanel.getBoundingClientRect();
      if (e.clientY > rect.bottom + 60) {
        closeAbout();
      }
    }, { passive: true });

    document.addEventListener('click', (e) => {
      if (!header.classList.contains('is-about-open')) return;
      if (!aboutPanel.contains(e.target) && !e.target.closest('[data-about-trigger]')) {
        closeAbout();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && header.classList.contains('is-about-open')) {
        closeAbout();
      }
    });
  }

  const updateHeaderColor = () => {
    const headerHeight = header.offsetHeight || 40;
    const probeY = headerHeight / 2;

    const lightHeaderSections = document.querySelectorAll('[data-header-color="light"], .hero-section');
    let isOverLightHeaderSection = false;

    lightHeaderSections.forEach((sec) => {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= probeY && rect.bottom > probeY) {
        isOverLightHeaderSection = true;
      }
    });

    if (isOverLightHeaderSection) {
      header.classList.add('is-light');
    } else {
      header.classList.remove('is-light');
    }
  };

  window.addEventListener('scroll', updateHeaderColor, { passive: true });
  window.addEventListener('resize', updateHeaderColor, { passive: true });
  updateHeaderColor();
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHeaderNav);
} else {
  initHeaderNav();
}
