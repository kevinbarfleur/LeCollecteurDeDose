/**
 * Ouverture et fermeture de la vue détaillée d'une carte : la carte elle-même
 * grandit et se transforme en carte détaillée (bandeau de titre, fenêtre
 * d'illustration, ligne de type, boîte de texte, pied), sans quitter son
 * dessin : sa nébuleuse, ses reflets, ses particules restent les siens.
 *
 * Module sans dépendance : gsap est passé en paramètre, si bien que le même
 * fichier anime GameCard.vue et l'artefact de démonstration.
 *
 * Chaque type de carte s'ouvre à sa façon :
 * - standard : on la prend en main, elle se soulève, se pose, se transforme ;
 * - foil : en chemin elle pivote sous la lumière, ses reflets s'embrasent,
 *   et elle arrive dans un éclat de paillettes ;
 * - synthétisée : elle ne voyage pas. La projection se défait sur place,
 *   se déchire, disparaît, et se recompose au centre directement sous sa
 *   forme détaillée, trous et bord en feu ; son texte arrive en glitchant.
 *
 * Éléments attendus (els) :
 *   stage    conteneur positionné de la carte (porte la déchirure)
 *   card     la carte (rotations, variables --decay / --flare)
 *   overlay  voile du fond ; atmos : l'atmosphère tirée de la relique (facultatif)
 *   codex    la face détaillée ; body : son cadre ; parts : titre, type, texte, pied
 *   relic    la relique (son cadre d'image), qui monte dans la fenêtre d'illustration
 *   caption  le nom posé sur l'aperçu, qui laisse place au bandeau de titre
 *   ornament le filet gravé de l'aperçu (facultatif : remplacé par le cadre détaillé)
 *   halo, sparks : l'éclat de la foil (facultatifs)
 */

/** Emplacement de la carte détaillée : un peu plus grande que l'aperçu, au centre. */
export function cardDetailTargets(vw, vh, offset = 0) {
  const avail = vw - offset;
  // La croix de fermeture dépasse de 46 px au-dessus de la carte.
  const w = Math.min(440, avail - 32, (vh - 112) / 1.4);
  const h = w * 1.4;
  return { card: { left: (avail - w) / 2, top: (vh - h) / 2, width: w, height: h } };
}

// la relique, de l'aperçu à la fenêtre d'illustration (en % de la carte)
const RELIC_PREVIEW = { top: "7%", bottom: "25%", left: "5%", right: "5%" };
export const RELIC_DETAIL = { top: "14.5%", bottom: "44.5%", left: "9%", right: "9%" };

const box = (r) => ({ left: r.left, top: r.top, width: r.width, height: r.height });

/** Pose ou retire un état (classe) : par l'appli si elle le gère (Vue réécrit
 *  ses classes à chaque rendu), sinon directement sur l'élément. */
function flag(tl, o, el, name, on, at) {
  if (!el && !o.setFlag) return;
  tl.call(() => (o.setFlag ? o.setFlag(name, on) : el.classList.toggle(name, on)), null, at);
}

/** Une suite d'accrocs : chaque filtre de déchirure tient `step` secondes. */
function tears(tl, el, at, seq, step) {
  seq.forEach((id, i) => tl.set(el, { filter: id ? `url("#lc-tear-${id}")` : "none" }, at + i * step));
  tl.set(el, { filter: "none" }, at + seq.length * step);
}

/** Les reflets de la foil suivent la carte qui pivote (pointeur simulé). */
function sweepLight(tl, setPointer, at, duration, path) {
  if (!setPointer) return;
  const p = { x: path.x[0], y: path.y[0], c: path.c[0] };
  tl.to(
    p,
    { keyframes: { x: path.x, y: path.y, c: path.c }, duration, ease: "power1.inOut", onUpdate: () => setPointer(p.x, p.y, p.c) },
    at
  );
}

/** L'éclat de la foil à l'arrivée : un halo du rang et une couronne de paillettes. */
function foilBurst(tl, els, at) {
  if (els.halo) {
    tl.fromTo(els.halo, { opacity: 0, scale: 0.75 }, { opacity: 0.9, scale: 1.12, duration: 0.35, ease: "power2.out" }, at);
    tl.to(els.halo, { opacity: 0, scale: 1.3, duration: 1, ease: "power2.in" }, at + 0.35);
  }
  if (els.sparks) {
    tl.fromTo(els.sparks, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1.04, duration: 0.3, ease: "power2.out" }, at + 0.05);
    tl.to(els.sparks, { opacity: 0, scale: 1.14, duration: 0.9, ease: "power1.in" }, at + 0.35);
  }
}

/** La carte passe de l'aperçu à la carte détaillée (ou l'inverse), en fondu enchaîné. */
function morph(tl, els, at, toDetail, o) {
  const { relic, caption, ornament, body, parts } = els;
  if (toDetail) {
    tl.to(caption, { opacity: 0, y: 8, duration: 0.25, ease: "power1.in" }, at);
    if (ornament) tl.to(ornament, { opacity: 0, duration: 0.35, ease: "power1.out" }, at);
    tl.fromTo(relic, RELIC_PREVIEW, { ...RELIC_DETAIL, duration: 0.6, ease: "power3.inOut" }, at);
    tl.fromTo(body, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: "power2.out" }, at + 0.1);
    tl.fromTo(parts, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out", stagger: 0.07 }, at + 0.22);
    if (o.kind === "foil") flag(tl, o, els.codex, "codex--shine", true, at + 0.4);
  } else {
    tl.to(parts, { opacity: 0, y: 6, duration: 0.18, ease: "power1.in", stagger: { each: 0.03, from: "end" } }, at);
    tl.to(body, { opacity: 0, duration: 0.3, ease: "power1.in" }, at + 0.08);
    tl.to(relic, { ...RELIC_PREVIEW, duration: 0.45, ease: "power3.inOut" }, at + 0.05);
    tl.to(caption, { opacity: 1, y: 0, duration: 0.3, ease: "power1.out" }, at + 0.25);
    if (ornament) tl.to(ornament, { opacity: 1, duration: 0.3, ease: "power1.out" }, at + 0.25);
  }
}

/** Bascule immédiate d'une forme à l'autre (pendant que la synthétisée est invisible). */
function snapForm(tl, els, at, toDetail) {
  const { relic, caption, ornament, body, parts } = els;
  tl.set(relic, toDetail ? RELIC_DETAIL : RELIC_PREVIEW, at);
  tl.set(caption, { opacity: toDetail ? 0 : 1, y: 0 }, at);
  if (ornament) tl.set(ornament, { opacity: toDetail ? 0 : 1 }, at);
  tl.set(body, { opacity: toDetail ? 1 : 0 }, at);
  tl.set(parts, { opacity: toDetail ? 1 : 0, y: 0 }, at);
}

/** Le voyage d'une carte standard ou foil ; rend l'instant où elle se pose. */
function flight(tl, els, o, from, to) {
  const foil = o.kind === "foil";
  const d = foil ? 0.78 : 0.6;
  tl.fromTo(els.stage, box(from), { ...box(to), duration: d, ease: "power3.inOut" }, 0);
  // prise en main : elle bascule un peu vers l'arrière, puis se repose
  tl.fromTo(els.card, { rotateX: 0 }, { keyframes: { rotateX: [0, 9, -2, 0] }, duration: d, ease: "power1.inOut" }, 0);
  if (foil) {
    // elle pivote sous la lumière : ses propres reflets s'embrasent puis se calment
    tl.fromTo(els.card, { rotateY: 0 }, { keyframes: { rotateY: [0, -26, 16, 0] }, duration: d + 0.1, ease: "power1.inOut" }, 0);
    sweepLight(tl, o.setPointer, 0, d + 0.3, { x: [30, 90, 18, 55], y: [32, 64, 38, 48], c: [0.3, 1, 0.95, 0.45] });
    foilBurst(tl, els, d - 0.12);
  }
  return d;
}

/** La synthétisée se défait sur place puis se recompose ailleurs, sous son autre forme. */
function teleport(tl, els, o, to, toDetail) {
  const { stage, card } = els;
  flag(tl, o, card, "game-card--phasing", true, 0);
  // 1. la projection se désagrège : trous pleins, bord en feu, accrocs, puis plus rien
  tl.fromTo(card, { "--decay": 0.3, "--flare": 0.2 }, { "--decay": 1, "--flare": 1, duration: 0.3, ease: "power2.in" }, 0);
  tears(tl, stage, 0.04, toDetail ? [5, 1, 6, 2] : [3, 1, 6, 2], 0.065);
  tl.to(stage, { opacity: 0, scale: 1.05, duration: 0.14, ease: "power2.in" }, 0.24);
  // 2. elle se reforme à l'arrivée, déjà sous sa nouvelle forme, en se déchirant de moins en moins
  const t = 0.44;
  tl.set(stage, { ...box(to), scale: 0.97 }, t);
  snapForm(tl, els, t, toDetail);
  if (toDetail) flag(tl, o, els.codex, "codex--glitch-in", true, t);
  tl.fromTo(card, { "--decay": 1, "--flare": 1 }, { "--decay": 0, "--flare": 0.55, duration: 0.8, ease: "power2.out" }, t);
  tl.to(stage, { opacity: 1, scale: 1, duration: 0.14, ease: "power1.out" }, t);
  tears(tl, stage, t, [2, 4, 0, 6, 3, 0, 5, 1], 0.075);
  tl.to(card, { "--flare": 0, duration: 0.5, ease: "power1.out" }, t + 0.75);
  flag(tl, o, card, "game-card--phasing", false, t + 1.1);
  return t + 1.1;
}

export function playCardOpen(gsap, els, o) {
  const { stage, card, overlay, atmos, body, parts, caption, ornament, relic } = els;
  const from = o.from;
  const to = o.to.card;
  const tl = gsap.timeline();

  gsap.set(stage, { ...box(from), position: "fixed", zIndex: 1000, opacity: 1, scale: 1, filter: "none" });
  gsap.set(card, { position: "absolute", left: 0, top: 0, width: "100%", height: "100%", rotateX: 0, rotateY: 0, scale: 1 });
  gsap.set(overlay, { opacity: 0 });
  if (atmos) gsap.set(atmos, { opacity: 0 });
  gsap.set(relic, RELIC_PREVIEW);
  gsap.set(caption, { opacity: 1, y: 0 });
  if (ornament) gsap.set(ornament, { opacity: 1 });
  gsap.set(body, { opacity: 0 });
  gsap.set(parts, { opacity: 0 });
  for (const name of ["codex--glitch-in", "codex--shine"]) {
    if (o.setFlag) o.setFlag(name, false);
    else if (els.codex) els.codex.classList.remove(name);
  }

  if (o.reduced) {
    tl.to(overlay, { opacity: 1, duration: 0.2 }, 0);
    if (atmos) tl.to(atmos, { opacity: 1, duration: 0.3 }, 0);
    tl.set(stage, box(to), 0);
    snapForm(tl, els, 0.05, true);
    return tl;
  }

  tl.to(overlay, { opacity: 1, duration: 0.45, ease: "power2.out" }, 0);
  if (atmos) tl.to(atmos, { opacity: 1, duration: 1, ease: "power2.out" }, 0.15);
  if (o.kind === "synth") {
    teleport(tl, els, o, to, true);
  } else {
    const landed = flight(tl, els, o, from, to);
    // la transformation commence pendant qu'elle se pose
    morph(tl, els, landed - 0.2, true, o);
  }
  return tl;
}

export function playCardClose(gsap, els, o) {
  const { stage, card, overlay, atmos } = els;
  const from = o.from; // l'emplacement d'origine, dans la grille
  const current = stage.getBoundingClientRect();
  const tl = gsap.timeline();

  // la carte se redresse (inclinaison, zoom)
  tl.to(card, { rotateX: 0, rotateY: 0, scale: 1, duration: 0.2, ease: "power2.out" }, 0);

  if (o.reduced) {
    snapForm(tl, els, 0, false);
    tl.set(stage, box(from), 0.1).to(overlay, { opacity: 0, duration: 0.2 }, 0.05);
    if (atmos) tl.to(atmos, { opacity: 0, duration: 0.2 }, 0.05);
    return tl;
  }

  if (o.kind === "synth") {
    teleport(tl, els, o, from, false);
    tl.to(overlay, { opacity: 0, duration: 0.5, ease: "power2.in" }, 0.3);
    if (atmos) tl.to(atmos, { opacity: 0, duration: 0.4, ease: "power2.in" }, 0.2);
    // elle doit être stable au moment de reprendre sa place
    tl.set(card, { "--decay": 0.15, "--flare": 0 }, 1.3);
    return tl;
  }

  // elle redevient un aperçu, puis regagne sa place
  morph(tl, els, 0, false, o);
  const d = 0.5;
  const start = 0.3;
  tl.fromTo(stage, box(current), { ...box(from), duration: d, ease: "power3.inOut" }, start);
  if (o.kind === "foil") {
    tl.to(card, { keyframes: { rotateY: [0, 14, 0] }, duration: d, ease: "power1.inOut" }, start);
    sweepLight(tl, o.setPointer, start, d, { x: [50, 80, 50], y: [50, 40, 50], c: [0.5, 0.9, 0.5] });
  }
  tl.to(overlay, { opacity: 0, duration: 0.4, ease: "power2.in" }, start + 0.1);
  if (atmos) tl.to(atmos, { opacity: 0, duration: 0.35, ease: "power2.in" }, start + 0.05);
  return tl;
}
