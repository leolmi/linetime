import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, input, model, signal, viewChild } from '@angular/core';
import { MAX_IMAGE_CHARS } from '@linetime/shared';
import { TPipe } from '../core/i18n';
import { Icon } from './ui';

type Ratio = '4:3' | '1:1' | '3:4';

/** Dimensioni in pixel della foto salvata per ogni formato: miniatura, lato massimo 200px. */
const OUTPUT: Record<Ratio, [number, number]> = { '4:3': [200, 150], '1:1': [200, 200], '3:4': [150, 200] };
const RATIOS = Object.keys(OUTPUT) as Ratio[];
/** Area di lavoro (pixel CSS) e margine attorno al riquadro di ritaglio. */
const VIEW_W = 560;
const VIEW_H = 420;
const MARGIN = 28;
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 6;

type Source = ImageBitmap | HTMLImageElement;

/** Carica un'immagine da file o data URL (rispettando l'orientamento EXIF). */
async function loadImage(blob: Blob): Promise<Source> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

const sizeOf = (s: Source) => (s instanceof HTMLImageElement ? [s.naturalWidth, s.naturalHeight] : [s.width, s.height]);

/**
 * Foto di un prodotto: anteprima cliccabile che apre l'editor (ritaglio nel riquadro,
 * rotazione a 90° e fine, zoom, spostamento). Salva un JPEG già ritagliato come data URL.
 */
@Component({
  selector: 'lt-photo-field',
  imports: [TPipe, Icon],
  template: `
    <button type="button" class="thumb" [class.over]="overThumb()" [style.width.px]="width()" (click)="open()"
            [title]="(image() ? 'photo.edit' : 'photo.add') | t"
            (dragover)="fileOver($event, overThumb)" (dragleave)="overThumb.set(false)" (drop)="dropOnThumb($event)">
      @if (image(); as src) {
        <img [src]="src" alt="" />
      } @else {
        <lt-icon name="add_a_photo" [size]="28" />
      }
    </button>

    <dialog #dlg class="lt-dialog" tabindex="-1" (cancel)="close()" (paste)="paste($event)">
      <h2>{{ 'photo.title' | t }}</h2>
      <div class="stage" [class.over]="overStage()" (dragover)="fileOver($event, overStage)" (dragleave)="overStage.set(false)"
           (drop)="dropOnStage($event)">
        <canvas #cv [class.hidden]="!src()" (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)"
                (pointercancel)="up($event)" (wheel)="wheel($event)"></canvas>
        @if (!src()) {
          <div class="empty muted">
            <lt-icon name="add_photo_alternate" [size]="48" />
            <p>{{ (failed() ? 'photo.error' : 'photo.drop') | t }}</p>
            <button type="button" class="lt-btn primary" (click)="file.click()"><lt-icon name="upload" />{{ 'photo.choose' | t }}</button>
          </div>
        }
      </div>
      <input #file type="file" accept="image/*" hidden (change)="pickFile(file)" />

      <div class="tools" [class.disabled]="!src()">
        <div class="tabs" role="radiogroup" [attr.aria-label]="'photo.ratio' | t" [title]="'photo.ratio' | t">
          @for (r of ratios; track r) {
            <button type="button" role="radio" [class.on]="ratio() === r" [attr.aria-checked]="ratio() === r" (click)="ratio.set(r)">{{ r }}</button>
          }
        </div>
        <button type="button" class="lt-btn icon" (click)="turn(-1)" [title]="'photo.rotateLeft' | t"><lt-icon name="rotate_left" /></button>
        <button type="button" class="lt-btn icon" (click)="turn(1)" [title]="'photo.rotateRight' | t"><lt-icon name="rotate_right" /></button>
        <label class="slider" [title]="'photo.angle' | t">
          <lt-icon name="screen_rotation_alt" [size]="18" class="muted" />
          <input type="range" min="-45" max="45" step="0.5" [value]="angle()" (input)="angle.set(+$any($event.target).value)"
                 (dblclick)="angle.set(0)" [attr.aria-label]="'photo.angle' | t" />
          <span class="mono small">{{ angle() }}°</span>
        </label>
        <label class="slider" [title]="'photo.zoom' | t">
          <lt-icon name="zoom_in" [size]="18" class="muted" />
          <input type="range" [min]="minZoom" [max]="maxZoom" step="0.01" [value]="zoom()" (input)="setZoom(+$any($event.target).value)"
                 [attr.aria-label]="'photo.zoom' | t" />
          <span class="mono small">{{ zoomLabel() }}</span>
        </label>
        <button type="button" class="lt-btn icon" (click)="reset()" [title]="'photo.reset' | t"><lt-icon name="restart_alt" /></button>
      </div>
      @if (src()) {
        <p class="muted small hint">{{ 'photo.hint' | t }}</p>
      }

      <div class="row gap foot">
        @if (image()) {
          <button type="button" class="lt-btn danger" (click)="remove()"><lt-icon name="delete" />{{ 'photo.remove' | t }}</button>
        }
        @if (src()) {
          <button type="button" class="lt-btn" (click)="file.click()"><lt-icon name="upload" />{{ 'photo.choose' | t }}</button>
        }
        <span class="grow"></span>
        <button type="button" class="lt-btn" (click)="close()">{{ 'common.cancel' | t }}</button>
        <button type="button" class="lt-btn primary" [disabled]="!src()" (click)="apply()"><lt-icon name="check" />{{ 'photo.apply' | t }}</button>
      </div>
    </dialog>
  `,
  styles: `
    :host { display: block; flex: none; }
    .thumb {
      display: flex; align-items: center; justify-content: center; aspect-ratio: 4 / 3; padding: 0; overflow: hidden;
      border: 1px dashed var(--border); border-radius: var(--radius); background: var(--g-field); color: var(--text-muted);
      cursor: pointer;
    }
    .thumb:has(img) { border-style: solid; background: var(--g-soft); }
    .thumb:hover, .thumb.over { color: var(--primary); border-color: var(--primary); }
    .thumb img { width: 100%; height: 100%; object-fit: contain; }
    dialog { width: min(620px, 94vw); }
    h2 { margin-top: 0; }
    .stage {
      position: relative; aspect-ratio: ${VIEW_W} / ${VIEW_H}; border-radius: var(--radius); overflow: hidden;
      background: var(--g-field); outline: 2px dashed transparent; outline-offset: -6px;
    }
    .stage.over { outline-color: var(--primary); }
    canvas { display: block; width: 100%; height: 100%; cursor: grab; touch-action: none; }
    canvas:active { cursor: grabbing; }
    canvas.hidden { display: none; }
    .empty { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .5rem; text-align: center; padding: 1rem; }
    .empty p { margin: 0 0 .5rem; }
    .tools { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-top: .75rem; }
    .tools.disabled { opacity: .45; pointer-events: none; }
    .tools .tabs { flex: none; }
    .tools .tabs > button { padding: .25rem .6rem; }
    .slider { display: inline-flex; align-items: center; gap: .3rem; flex: 1; min-width: 150px; }
    .slider input { flex: 1; min-width: 60px; accent-color: var(--primary); }
    .slider .mono { min-width: 3.2em; text-align: right; }
    .hint { margin: .4rem 0 0; }
    .foot { margin-top: 1rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhotoField {
  /** Foto attuale (data URL), assente = nessuna foto. */
  readonly image = model<string | undefined>();
  /** Larghezza dell'anteprima in pixel. */
  readonly width = input(120);

  protected readonly ratios = RATIOS;
  protected readonly minZoom = MIN_ZOOM;
  protected readonly maxZoom = MAX_ZOOM;

  protected readonly src = signal<Source | null>(null);
  protected readonly failed = signal(false);
  protected readonly ratio = signal<Ratio>('4:3');
  /** Quarti di giro (0-3) e rotazione fine in gradi. */
  private readonly quarter = signal(0);
  protected readonly angle = signal(0);
  /** Zoom rispetto all'immagine che copre il riquadro. */
  protected readonly zoom = signal(1);
  /** Spostamento del centro dell'immagine, in frazioni della larghezza del riquadro. */
  private readonly offset = signal({ x: 0, y: 0 });
  protected readonly overThumb = signal(false);
  protected readonly overStage = signal(false);
  protected readonly zoomLabel = computed(() => `${Math.round(this.zoom() * 100)}%`);

  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private drag: { id: number; x: number; y: number } | null = null;

  constructor() {
    effect(() => this.render());
  }

  // --- apertura e caricamento ---

  protected async open(file?: Blob) {
    this.failed.set(false);
    this.src.set(null);
    this.dlg().nativeElement.showModal();
    const current = this.image();
    if (file) await this.load(file);
    else if (current) await this.load(await (await fetch(current)).blob(), true);
  }

  /** Carica una nuova immagine; `keepRatio`: riapertura della foto salvata, il formato segue le sue proporzioni. */
  private async load(blob: Blob, keepRatio = false) {
    try {
      const img = await loadImage(blob);
      const [w, h] = sizeOf(img);
      if (!w || !h) throw new Error('empty');
      this.failed.set(false);
      if (keepRatio) {
        const r = w / h;
        this.ratio.set(RATIOS.reduce((best, x) => (Math.abs(this.aspect(x) - r) < Math.abs(this.aspect(best) - r) ? x : best)));
      }
      this.src.set(img);
      this.reset();
    } catch {
      this.src.set(null);
      this.failed.set(true);
    }
  }

  private aspect(r: Ratio) {
    const [w, h] = OUTPUT[r];
    return w / h;
  }

  protected pickFile(input: HTMLInputElement) {
    const f = input.files?.[0];
    input.value = '';
    if (f) this.load(f);
  }

  private imageFile(dt: DataTransfer | null): File | null {
    return [...(dt?.files ?? [])].find((f) => f.type.startsWith('image/')) ?? null;
  }

  protected fileOver(ev: DragEvent, flag: { set(v: boolean): void }) {
    if (!ev.dataTransfer?.types.includes('Files')) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'copy';
    flag.set(true);
  }

  protected dropOnThumb(ev: DragEvent) {
    ev.preventDefault();
    this.overThumb.set(false);
    const f = this.imageFile(ev.dataTransfer);
    if (f) this.open(f);
  }

  protected dropOnStage(ev: DragEvent) {
    ev.preventDefault();
    this.overStage.set(false);
    const f = this.imageFile(ev.dataTransfer);
    if (f) this.load(f);
  }

  protected paste(ev: ClipboardEvent) {
    const item = [...(ev.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
    const f = item?.getAsFile();
    if (!f) return;
    ev.preventDefault();
    this.load(f);
  }

  // --- trasformazioni ---

  protected reset() {
    this.quarter.set(0);
    this.angle.set(0);
    this.zoom.set(1);
    this.offset.set({ x: 0, y: 0 });
  }

  protected turn(dir: 1 | -1) {
    this.quarter.update((q) => (q + dir + 4) % 4);
    // lo spostamento ruota con l'immagine
    const { x, y } = this.offset();
    this.offset.set(dir === 1 ? { x: -y, y: x } : { x: y, y: -x });
  }

  protected setZoom(z: number) {
    this.zoom.set(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)));
  }

  protected wheel(ev: WheelEvent) {
    ev.preventDefault();
    this.setZoom(this.zoom() * Math.exp(-ev.deltaY * 0.0015));
  }

  protected down(ev: PointerEvent) {
    (ev.target as HTMLElement).setPointerCapture(ev.pointerId);
    this.drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
  }

  protected move(ev: PointerEvent) {
    if (!this.drag || this.drag.id !== ev.pointerId) return;
    const rect = this.canvas().nativeElement.getBoundingClientRect();
    const k = VIEW_W / rect.width; // pixel CSS -> pixel dell'area di lavoro
    const fw = this.frame().w;
    const dx = ((ev.clientX - this.drag.x) * k) / fw;
    const dy = ((ev.clientY - this.drag.y) * k) / fw;
    this.drag = { ...this.drag, x: ev.clientX, y: ev.clientY };
    this.offset.update((o) => ({ x: o.x + dx, y: o.y + dy }));
  }

  protected up(ev: PointerEvent) {
    if (this.drag?.id === ev.pointerId) this.drag = null;
  }

  // --- disegno ---

  private frameRatio() {
    return OUTPUT[this.ratio()];
  }

  /** Riquadro di ritaglio nell'area di lavoro, centrato. */
  private frame() {
    const [ow, oh] = this.frameRatio();
    const s = Math.min((VIEW_W - 2 * MARGIN) / ow, (VIEW_H - 2 * MARGIN) / oh);
    const w = ow * s;
    const h = oh * s;
    return { x: (VIEW_W - w) / 2, y: (VIEW_H - h) / 2, w, h };
  }

  /** Disegna l'immagine trasformata in un riquadro w×h con il centro in (cx, cy). */
  private draw(ctx: CanvasRenderingContext2D, img: Source, cx: number, cy: number, w: number, h: number) {
    const [iw, ih] = sizeOf(img);
    const q = this.quarter();
    const [rw, rh] = q % 2 ? [ih, iw] : [iw, ih];
    const scale = Math.max(w / rw, h / rh) * this.zoom();
    const { x, y } = this.offset();
    ctx.save();
    ctx.translate(cx + x * w, cy + y * w);
    ctx.rotate(((q * 90 + this.angle()) * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, -iw / 2, -ih / 2);
    ctx.restore();
  }

  private render() {
    const img = this.src();
    const f = this.frame();
    // dipendenze del disegno
    this.zoom();
    this.angle();
    this.offset();
    this.quarter();
    const cv = this.canvas().nativeElement;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(VIEW_W * dpr);
    cv.height = Math.round(VIEW_H * dpr);
    const ctx = cv.getContext('2d');
    if (!ctx || !img) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.fillRect(f.x, f.y, f.w, f.h);
    this.draw(ctx, img, f.x + f.w / 2, f.y + f.h / 2, f.w, f.h);
    // fuori dal riquadro: velato
    ctx.fillStyle = 'rgb(0 0 0 / 55%)';
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.rect(f.x, f.y, f.w, f.h);
    ctx.fill('evenodd');
    // regola dei terzi e bordo
    ctx.strokeStyle = 'rgb(255 255 255 / 35%)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const t of [1 / 3, 2 / 3]) {
      ctx.moveTo(f.x + f.w * t, f.y);
      ctx.lineTo(f.x + f.w * t, f.y + f.h);
      ctx.moveTo(f.x, f.y + f.h * t);
      ctx.lineTo(f.x + f.w, f.y + f.h * t);
    }
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(f.x, f.y, f.w, f.h);
  }

  /** Foto finale: JPEG del solo riquadro, alla risoluzione del formato (qualità ridotta se troppo grande). */
  private export(): string | null {
    const img = this.src();
    if (!img) return null;
    const [w, h] = this.frameRatio();
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    this.draw(ctx, img, w / 2, h / 2, w, h);
    for (const quality of [0.85, 0.75, 0.6, 0.45]) {
      const url = cv.toDataURL('image/jpeg', quality);
      if (url.length <= MAX_IMAGE_CHARS) return url;
    }
    return null;
  }

  // --- chiusura ---

  protected apply() {
    const url = this.export();
    if (!url) return;
    this.image.set(url);
    this.close();
  }

  protected remove() {
    this.image.set(undefined);
    this.close();
  }

  protected close() {
    this.dlg().nativeElement.close();
    this.src.set(null);
    this.drag = null;
  }
}
