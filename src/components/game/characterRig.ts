import * as THREE from 'three';
import { RoleplayAction } from '../../types/game';

export type CharacterVariant = 'aadhu' | 'momo';

export interface CharacterRig {
  rg: THREE.Group;
  lArmG: THREE.Group;
  rArmG: THREE.Group;
  lLegG: THREE.Group;
  rLegG: THREE.Group;
  jacketMat: THREE.MeshLambertMaterial;
}

export interface CharacterBillboard {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  lastSignature: string;
}

/**
 * Adds simple comic eyes, brows/cheeks, and smile to a low-poly character head.
 */
function addComicFace(
  rg: THREE.Group,
  options: {
    skinMat: THREE.MeshLambertMaterial;
    hairMat: THREE.MeshLambertMaterial;
    toothSmile?: boolean;
    rosyCheeks?: boolean;
  }
): void {
  const darkMat = new THREE.MeshLambertMaterial({ color: '#111827' });
  const whiteMat = new THREE.MeshLambertMaterial({ color: '#FFFFFF' });

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), options.skinMat);
  head.position.y = 1.94;
  head.castShadow = true;
  rg.add(head);

  // Expressive Eyes + Catchlights
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), darkMat);
    eye.position.set(sx * 0.11, 1.97, 0.295);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), whiteMat);
    shine.position.set(sx * 0.11 + 0.014, 1.985, 0.328);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.025), options.hairMat);
    brow.position.set(sx * 0.11, 2.04, 0.295);
    brow.rotation.z = sx * -0.06;
    rg.add(eye, shine, brow);
  }

  // Cheerful smile
  if (options.toothSmile) {
    const smileBg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.03), darkMat);
    smileBg.position.set(0, 1.84, 0.295);
    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.034), whiteMat);
    teeth.position.set(0, 1.845, 0.298);
    rg.add(smileBg, teeth);
  } else {
    const mouthMat = new THREE.MeshLambertMaterial({ color: '#991B1B' });
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.016, 6, 10, Math.PI), mouthMat);
    smile.rotation.z = Math.PI;
    smile.position.set(0, 1.86, 0.298);
    rg.add(smile);
  }

  if (options.rosyCheeks) {
    const cheekMat = new THREE.MeshLambertMaterial({ color: '#FDA4AF' });
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), cheekMat);
      cheek.scale.set(1.2, 0.75, 0.5);
      cheek.position.set(sx * 0.18, 1.89, 0.255);
      rg.add(cheek);
    }
  }
}

/**
 * Creates a rigged low-poly comic adventurer character (with optional named portrait variants).
 * Uses per-rig materials so departing remote players can be disposed cleanly without
 * disturbing scene-wide shared materials.
 */
export function createCharacterRig(
  primaryColor: string,
  isMain: boolean,
  variant?: CharacterVariant
): CharacterRig {
  if (variant === 'aadhu') {
    const rg = new THREE.Group();
    const jacketMat = new THREE.MeshLambertMaterial({ color: '#EF4444' }); // Red t-shirt
    const printMat = new THREE.MeshLambertMaterial({ color: '#6366F1' });  // Chest graphic print
    const skinMat = new THREE.MeshLambertMaterial({ color: '#F3C6A5' });
    const shortsMat = new THREE.MeshLambertMaterial({ color: '#CBD5E1' }); // Grey shorts
    const hairMat = new THREE.MeshLambertMaterial({ color: '#18181B' });
    const orangeMat = new THREE.MeshLambertMaterial({ color: '#F97316' });
    const blueMat = new THREE.MeshLambertMaterial({ color: '#2563EB' });
    const handleMat = new THREE.MeshLambertMaterial({ color: '#64748B' });

    const makeKidLeg = (xOffset: number) => {
      const legGroup = new THREE.Group();
      legGroup.position.set(xOffset, 0.82, 0);

      const shortsLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.13, 0.30, 8), shortsMat);
      shortsLeg.position.y = -0.17;
      shortsLeg.castShadow = true;

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.38, 8), skinMat);
      shin.position.y = -0.49;
      shin.castShadow = true;

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.27), skinMat);
      foot.position.set(0, -0.73, 0.06);
      foot.castShadow = true;

      legGroup.add(shortsLeg, shin, foot);
      return legGroup;
    };

    const lLegG = makeKidLeg(0.18);
    const rLegG = makeKidLeg(-0.18);
    rg.add(lLegG, rLegG);

    const shortsWaist = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.20, 10), shortsMat);
    shortsWaist.position.y = 0.84;
    shortsWaist.castShadow = true;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.34, 0.64, 10), jacketMat);
    torso.position.y = 1.24;
    torso.castShadow = true;
    const chestPrint = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.04), printMat);
    chestPrint.position.set(0, 1.24, 0.34);
    rg.add(shortsWaist, torso, chestPrint);

    const makeKidArm = (xOffset: number) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(xOffset, 1.44, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.11, 0.24, 8), jacketMat);
      sleeve.position.y = -0.12;
      sleeve.castShadow = true;
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.42, 8), skinMat);
      forearm.position.y = -0.42;
      forearm.castShadow = true;
      armGroup.add(sleeve, forearm);
      return armGroup;
    };

    const lArmG = makeKidArm(0.45);
    const rArmG = makeKidArm(-0.45);
    rg.add(lArmG, rArmG);

    // Signature orange & blue motorbike umbrella held in right hand
    const umbrellaG = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.65, 6), handleMat);
    pole.position.y = 0.48;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 10, Math.PI), handleMat);
    hook.rotation.z = Math.PI;
    hook.position.set(-0.08, -0.34, 0);
    // Alternating 8-panel orange & blue canopy (open wedges + crisp dark center ferrule)
    for (let i = 0; i < 8; i++) {
      const wedge = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 0.32, 3, 1, false, 0, Math.PI / 4),
        i % 2 === 0 ? orangeMat : blueMat
      );
      wedge.position.y = 1.25;
      wedge.rotation.y = (i * Math.PI) / 4;
      wedge.castShadow = true;
      umbrellaG.add(wedge);
    }
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.14, 6), handleMat);
    tip.position.y = 1.44;
    umbrellaG.add(pole, hook, tip);
    umbrellaG.position.set(-0.02, -0.52, 0.14);
    umbrellaG.rotation.set(0.14, 0, -0.18);
    rArmG.add(umbrellaG);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.14, 8), skinMat);
    neck.position.y = 1.63;
    rg.add(neck);

    addComicFace(rg, { skinMat, hairMat, rosyCheeks: true });

    // Neat thick dark hair + front bangs fringe
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.345, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairTop.position.set(0, 1.97, -0.02);
    hairTop.rotation.x = -0.18;
    hairTop.castShadow = true;
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.14), hairMat);
    bangs.position.set(0, 2.13, 0.25);
    bangs.rotation.x = 0.25;
    rg.add(hairTop, bangs);

    return { rg, lArmG, rArmG, lLegG, rLegG, jacketMat };
  }

  if (variant === 'momo') {
    const rg = new THREE.Group();
    const jacketMat = new THREE.MeshLambertMaterial({ color: '#93C5FD' }); // Light ice-blue tee
    const accentMat = new THREE.MeshLambertMaterial({ color: '#1E293B' }); // Dark "1973" sleeve/chest print
    const skinMat = new THREE.MeshLambertMaterial({ color: '#E2AF86' });
    const pantsMat = new THREE.MeshLambertMaterial({ color: '#111827' });  // Black jeans
    const shoesMat = new THREE.MeshLambertMaterial({ color: '#1F2937' });
    const soleMat = new THREE.MeshLambertMaterial({ color: '#F8FAFC' });
    const hairMat = new THREE.MeshLambertMaterial({ color: '#27272A' });   // Short buzzcut

    const makeLeg = (xOffset: number) => {
      const legGroup = new THREE.Group();
      legGroup.position.set(xOffset, 0.82, 0);

      const pantsMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.11, 0.62, 8), pantsMat);
      pantsMesh.position.y = -0.32;
      pantsMesh.castShadow = true;

      const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.13, 0.32), shoesMat);
      shoeUpper.position.set(0, -0.68, 0.05);
      shoeUpper.castShadow = true;

      const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.07, 0.34), soleMat);
      shoeSole.position.set(0, -0.77, 0.05);

      legGroup.add(pantsMesh, shoeUpper, shoeSole);
      return legGroup;
    };

    const lLegG = makeLeg(0.20);
    const rLegG = makeLeg(-0.20);
    rg.add(lLegG, rLegG);

    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.35, 0.18, 10), pantsMat);
    hips.position.y = 0.84;
    hips.castShadow = true;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.37, 0.68, 10), jacketMat);
    torso.position.y = 1.28;
    torso.castShadow = true;
    const chestGraphic = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.04), accentMat);
    chestGraphic.position.set(0.06, 1.45, 0.36);
    rg.add(hips, torso, chestGraphic);

    const makeArm = (xOffset: number, withStripe: boolean) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(xOffset, 1.48, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.26, 8), jacketMat);
      sleeve.position.y = -0.13;
      sleeve.castShadow = true;
      armGroup.add(sleeve);
      if (withStripe) {
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.123, 0.12, 0.07, 8), accentMat);
        stripe.position.y = -0.19;
        armGroup.add(stripe);
      }
      const hand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, 0.44, 8), skinMat);
      hand.position.y = -0.45;
      hand.castShadow = true;
      armGroup.add(hand);
      return armGroup;
    };

    const lArmG = makeArm(0.48, true);
    const rArmG = makeArm(-0.48, false);
    rg.add(lArmG, rArmG);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.14, 8), skinMat);
    neck.position.y = 1.68;
    rg.add(neck);

    addComicFace(rg, { skinMat, hairMat, toothSmile: true });

    // Tight close-cropped buzzcut cap
    const buzzCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.332, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hairMat
    );
    buzzCap.position.set(0, 1.955, -0.025);
    buzzCap.rotation.x = -0.22;
    buzzCap.castShadow = true;
    rg.add(buzzCap);

    return { rg, lArmG, rArmG, lLegG, rLegG, jacketMat };
  }

  const rg = new THREE.Group();

  const jacketMat   = new THREE.MeshLambertMaterial({ color: primaryColor });
  const skinMat     = new THREE.MeshLambertMaterial({ color: '#FCD34D' });
  const pantsMat    = new THREE.MeshLambertMaterial({ color: '#1E293B' });
  const shoesMat    = new THREE.MeshLambertMaterial({ color: '#F8FAFC' });
  const soleMat     = new THREE.MeshLambertMaterial({ color: '#EA580C' });
  const beltMat     = new THREE.MeshLambertMaterial({ color: '#0F172A' });
  const goldMat     = new THREE.MeshLambertMaterial({ color: '#FBBF24' });
  const lensMat     = new THREE.MeshLambertMaterial({ color: '#38BDF8' });
  const packMat     = new THREE.MeshLambertMaterial({ color: '#EA580C' });
  const packRollMat = new THREE.MeshLambertMaterial({ color: '#FBBF24' });
  const flaskMat    = new THREE.MeshLambertMaterial({ color: '#06B6D4' });

  const createLeg = (xOffset: number) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOffset, 0.82, 0);

    const pantsMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.58, 8), pantsMat);
    pantsMesh.position.y = -0.32;
    pantsMesh.castShadow = true;
    legGroup.add(pantsMesh);

    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.32), shoesMat);
    shoeUpper.position.set(0, -0.66, 0.05);
    shoeUpper.castShadow = true;
    legGroup.add(shoeUpper);

    const toeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.14, 8), shoesMat);
    toeCap.position.set(0, -0.66, 0.16);
    legGroup.add(toeCap);

    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.36), soleMat);
    shoeSole.position.set(0, -0.76, 0.06);
    shoeSole.castShadow = true;
    shoeSole.receiveShadow = true;
    legGroup.add(shoeSole);

    return legGroup;
  };

  const lLegG = createLeg( 0.20);
  const rLegG = createLeg(-0.20);
  rg.add(lLegG, rLegG);

  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.16, 10), pantsMat);
  hips.position.y = 0.84;
  hips.castShadow = true;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.08, 10), beltMat);
  belt.position.y = 0.90;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 0.04), goldMat);
  buckle.position.set(0, 0.90, 0.37);
  rg.add(hips, belt, buckle);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.36, 0.68, 10), jacketMat);
  torso.position.y = 1.28;
  torso.castShadow = true;
  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.64, 0.03), shoesMat);
  zipper.position.set(0, 1.28, 0.37);
  rg.add(torso, zipper);

  const createArm = (xOffset: number) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(xOffset, 1.48, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.40, 8), jacketMat);
    sleeve.position.y = -0.20;
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const hand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 8), skinMat);
    hand.position.y = -0.48;
    hand.castShadow = true;
    armGroup.add(hand);

    return armGroup;
  };

  const lArmG = createArm( 0.48);
  const rArmG = createArm(-0.48);
  rg.add(lArmG, rArmG);

  if (isMain) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.50, 0.28), packMat);
    pack.position.set(0, 1.34, -0.32);
    pack.castShadow = true;
    rg.add(pack);

    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.54, 10), packRollMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 1.63, -0.32);
    roll.castShadow = true;
    rg.add(roll);

    const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), flaskMat);
    flask.position.set(0.28, 1.28, -0.32);
    flask.castShadow = true;
    rg.add(flask);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.14, 8), skinMat);
  neck.position.y = 1.68;
  rg.add(neck);

  const hpBand = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 12), beltMat);
  hpBand.rotation.x = Math.PI / 2;
  hpBand.position.set(0, 1.70, 0);
  const hpLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), goldMat);
  hpLeft.rotation.z = Math.PI / 2;
  hpLeft.position.set(-0.25, 1.70, 0);
  const hpRight = hpLeft.clone();
  hpRight.position.x = 0.25;
  rg.add(hpBand, hpLeft, hpRight);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), skinMat);
  head.position.y = 1.94;
  head.castShadow = true;
  rg.add(head);

  const shadesFrame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.06), beltMat);
  shadesFrame.position.set(0, 1.96, 0.29);
  const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.03), lensMat);
  lensL.position.set(-0.08, 1.96, 0.32);
  const lensR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.03), lensMat);
  lensR.position.set( 0.08, 1.96, 0.32);
  rg.add(shadesFrame, lensL, lensR);

  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.33, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    goldMat
  );
  capCrown.position.y = 1.98;
  capCrown.castShadow = true;
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.04, 0.20), beltMat);
  capVisor.position.set(0, 2.02, 0.36);
  capVisor.castShadow = true;
  const capButton = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), beltMat);
  capButton.position.y = 2.32;
  rg.add(capCrown, capVisor, capButton);

  return { rg, lArmG, rArmG, lLegG, rLegG, jacketMat };
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

export function createCharacterBillboard(yOffset = 3.1): CharacterBillboard {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 176;
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.y = yOffset;
  sprite.scale.set(3.2, 1.56, 1);

  return { sprite, canvas, texture, lastSignature: '' };
}

/**
 * Splits speech text into at most 2 readable lines so comic bubbles never truncate early.
 */
function wrapSpeechLines(text: string, maxCharsPerLine: number): string[] {
  if (text.length <= maxCharsPerLine) return [text];
  const words = text.split(/\s+/);
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if (!line2 && (line1 ? `${line1} ${w}` : w).length <= maxCharsPerLine) {
      line1 = line1 ? `${line1} ${w}` : w;
    } else {
      line2 = line2 ? `${line2} ${w}` : w;
    }
  }
  if (!line1) return [text.slice(0, maxCharsPerLine - 1) + '…'];
  if (line2.length > maxCharsPerLine) {
    line2 = line2.slice(0, maxCharsPerLine - 1).trimEnd() + '…';
  }
  return line2 ? [line1, line2] : [line1];
}

/**
 * Redraws a character's 3D nameplate + comic speech bubble onto its cached CanvasTexture
 * only when the name, role, live status, or speech bubble text actually changes.
 */
export function updateCharacterBillboard(
  bb: CharacterBillboard,
  displayName: string,
  roleLabel: string | undefined,
  isLiveHuman: boolean,
  speechText?: string
): void {
  const cleanSpeech = speechText ? speechText.trim().slice(0, 74) : '';
  const sig = `${displayName}|${roleLabel || ''}|${isLiveHuman ? 1 : 0}|${cleanSpeech}`;
  if (sig === bb.lastSignature) return;
  bb.lastSignature = sig;

  const ctx = bb.canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, bb.canvas.width, bb.canvas.height);

  // 1. Speech bubble (top half if speaking)
  if (cleanSpeech) {
    const lines = wrapSpeechLines(cleanSpeech, 31);
    const boxH = lines.length > 1 ? 74 : 60;
    const boxY = lines.length > 1 ? 6 : 16;

    // Hard offset comic drop shadow
    ctx.fillStyle = '#111827';
    drawRoundedBox(ctx, 14, boxY + 6, 336, boxH, 16);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    drawRoundedBox(ctx, 8, boxY, 336, boxH, 16);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Pointer triangle down towards head
    const tailTop = boxY + boxH;
    ctx.beginPath();
    ctx.moveTo(166, tailTop);
    ctx.lineTo(180, tailTop + 14);
    ctx.lineTo(194, tailTop);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.font = lines.length > 1 ? 'bold 16px sans-serif' : 'bold 19px sans-serif';
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (lines.length === 1) {
      ctx.fillText(lines[0], 176, boxY + boxH / 2);
    } else {
      ctx.fillText(lines[0], 176, boxY + 24);
      ctx.fillText(lines[1], 176, boxY + 50);
    }
  }

  // 2. Comic Nameplate Tag (bottom pill)
  const tagY = 108;
  ctx.fillStyle = '#111827';
  drawRoundedBox(ctx, 44, tagY, 272, 52, 14);
  ctx.fill();
  ctx.strokeStyle = isLiveHuman ? '#10B981' : '#FDE047';
  ctx.lineWidth = 4;
  ctx.stroke();

  if (isLiveHuman) {
    ctx.beginPath();
    ctx.arc(64, tagY + 26, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#10B981';
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (roleLabel) {
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(displayName.slice(0, 15), 184, tagY + 17);
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = isLiveHuman ? '#6EE7B7' : '#FDE047';
    ctx.fillText(roleLabel.slice(0, 20), 184, tagY + 37);
  } else {
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(displayName.slice(0, 16), 184, tagY + 26);
  }

  bb.texture.needsUpdate = true;
}

/**
 * Applies walk/sprint/roleplay poses uniformly to both the local avatar and remote players.
 */
export function applyCharacterPose(
  rig: CharacterRig,
  speed: number,
  maxSpeed: number,
  time: number,
  action: RoleplayAction,
  isBoosting: boolean
): void {
  if (speed > 0.15) {
    const animSpeed = isBoosting ? 25 : 16;
    const bob = Math.abs(Math.sin(time * animSpeed)) * 0.12 * Math.min(1.5, speed / Math.max(1, maxSpeed));
    const swing = Math.sin(time * animSpeed) * 0.65;
    rig.rg.position.y = bob;
    rig.lArmG.rotation.x = swing;
    rig.rArmG.rotation.x = -swing;
    rig.lArmG.rotation.z = 0;
    rig.rArmG.rotation.z = 0;
    rig.lLegG.rotation.x = -swing;
    rig.rLegG.rotation.x = swing;
    return;
  }

  if (action === 'sit') {
    rig.rg.position.y = -0.52;
    rig.lLegG.rotation.x = -Math.PI / 2.15;
    rig.rLegG.rotation.x = -Math.PI / 2.15;
    rig.lArmG.rotation.x = -0.35;
    rig.rArmG.rotation.x = -0.35;
    rig.lArmG.rotation.z = 0.08;
    rig.rArmG.rotation.z = -0.08;
    return;
  }

  if (action === 'wave') {
    rig.rg.position.y = 0;
    rig.lLegG.rotation.x = 0;
    rig.rLegG.rotation.x = 0;
    rig.lArmG.rotation.x = 0;
    rig.lArmG.rotation.z = 0;
    rig.rArmG.rotation.x = -2.65;
    rig.rArmG.rotation.z = -0.35 + Math.sin(time * 12) * 0.35;
    return;
  }

  if (action === 'dance') {
    rig.rg.position.y = Math.abs(Math.sin(time * 9)) * 0.22;
    rig.lArmG.rotation.x = Math.sin(time * 9) * 0.9 - 0.8;
    rig.rArmG.rotation.x = -Math.sin(time * 9) * 0.9 - 0.8;
    rig.lArmG.rotation.z = 0.25;
    rig.rArmG.rotation.z = -0.25;
    rig.lLegG.rotation.x = Math.sin(time * 9) * 0.35;
    rig.rLegG.rotation.x = -Math.sin(time * 9) * 0.35;
    return;
  }

  // Idle breathing
  rig.rg.position.y = Math.sin(time * 2.2) * 0.02;
  rig.lArmG.rotation.x = 0;
  rig.rArmG.rotation.x = 0;
  rig.lArmG.rotation.z = 0;
  rig.rArmG.rotation.z = 0;
  rig.lLegG.rotation.x = 0;
  rig.rLegG.rotation.x = 0;
}

/**
 * Traverses an Object3D subtree and disposes all geometries, materials, and Sprite textures.
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else {
        (m.material as THREE.Material)?.dispose();
      }
    } else if ((obj as THREE.Sprite).isSprite) {
      const s = obj as THREE.Sprite;
      const mat = s.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  });
}
