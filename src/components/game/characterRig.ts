import * as THREE from 'three';
import { RoleplayAction } from '../../types/game';
import aadhuFaceUrl from '../../assets/faces/aadhu.png';
import momoFaceUrl from '../../assets/faces/momo.png';
import senjuFaceUrl from '../../assets/faces/senju.png';

export type CharacterVariant = 'aadhu' | 'momo' | 'senju';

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

const faceTextureLoader = new THREE.TextureLoader();

/**
 * Wraps a real photo face texture cleanly onto a curved front spherical cap over the 3D head
 * so characters remain unmistakably recognizable from front & three-quarter angles day or night.
 */
function addPastedPhotoFace(
  rg: THREE.Group,
  skinMat: THREE.MeshLambertMaterial,
  faceUrl: string,
  headRadius = 0.34,
  headY = 1.94
): void {
  const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 18, 14), skinMat);
  head.position.y = headY;
  head.castShadow = true;

  const faceTex = faceTextureLoader.load(faceUrl);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.needsUpdate = true;

  const faceMat = new THREE.MeshLambertMaterial({
    map: faceTex,
    emissive: '#FFFFFF',
    emissiveMap: faceTex,
    emissiveIntensity: 0.68,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const facePatch = new THREE.Mesh(
    new THREE.SphereGeometry(
      headRadius + 0.008,
      22,
      16,
      Math.PI * 0.20,
      Math.PI * 0.60,
      Math.PI * 0.19,
      Math.PI * 0.62
    ),
    faceMat
  );
  facePatch.position.y = headY;

  rg.add(head, facePatch);
}

/**
 * Generates Senju's charcoal "CTRL / ALT / DEL - DELETE NEGATIVITY" T-shirt chest texture.
 */
function createCtrlAltDelShirtTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#403B3E';
    ctx.fillRect(0, 0, 256, 256);

    const drawStripedBand = (y: number, h: number, color: string, label: string, sub: string) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(28, y, 200, h);
      ctx.clip();
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      for (let x = -40; x < 280; x += 9) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 28, y + h);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = '#18181B';
      ctx.font = 'bold 28px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 128, y + h / 2);

      ctx.fillStyle = '#E5E7EB';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(sub, 128, y + h + 12);
    };

    drawStripedBand(32, 42, '#D99B66', 'C  T  R  L', 'ALTER YOURSELF');
    drawStripedBand(98, 42, '#EA580C', 'A  L  T', 'ALTER YOUR THINKING');
    drawStripedBand(164, 42, '#F3F4F6', 'D  E  L', 'DELETE NEGATIVITY');
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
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
    const skinMat = new THREE.MeshLambertMaterial({ color: '#E2B9A1' });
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

    // Signature orange & blue motorbike umbrella held HIGH & tilted back so Aadhu's face stays 100% visible
    const umbrellaG = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.05, 6), handleMat);
    pole.position.y = 0.68;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 10, Math.PI), handleMat);
    hook.rotation.z = Math.PI;
    hook.position.set(-0.08, -0.34, 0);
    // Alternating 8-panel orange & blue canopy raised cleanly above head height
    for (let i = 0; i < 8; i++) {
      const wedge = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 0.32, 3, 1, false, 0, Math.PI / 4),
        i % 2 === 0 ? orangeMat : blueMat
      );
      wedge.position.y = 1.72;
      wedge.rotation.y = (i * Math.PI) / 4;
      wedge.castShadow = true;
      umbrellaG.add(wedge);
    }
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.14, 6), handleMat);
    tip.position.y = 1.91;
    umbrellaG.add(pole, hook, tip);
    umbrellaG.position.set(-0.04, -0.42, -0.10);
    umbrellaG.rotation.set(-0.42, 0, -0.14);
    rArmG.add(umbrellaG);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.16, 8), skinMat);
    neck.position.y = 1.64;
    rg.add(neck);

    addPastedPhotoFace(rg, skinMat, aadhuFaceUrl, 0.38, 1.98);

    // Back/top hair dome sized cleanly for Aadhu's expressive comic kid head
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.392, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    hairTop.position.set(0, 2.00, -0.06);
    hairTop.rotation.x = -0.36;
    hairTop.castShadow = true;
    rg.add(hairTop);

    rg.userData.customVariant = 'aadhu';
    return { rg, lArmG, rArmG, lLegG, rLegG, jacketMat };
  }

  if (variant === 'momo') {
    const rg = new THREE.Group();
    const jacketMat = new THREE.MeshLambertMaterial({ color: '#93C5FD' }); // Light ice-blue tee
    const accentMat = new THREE.MeshLambertMaterial({ color: '#1E293B' }); // Dark "1973" sleeve/chest print
    const skinMat = new THREE.MeshLambertMaterial({ color: '#D6A684' });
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

    addPastedPhotoFace(rg, skinMat, momoFaceUrl, 0.34, 1.94);

    // Tight close-cropped buzzcut cap around top/back skull
    const buzzCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.50),
      hairMat
    );
    buzzCap.position.set(0, 1.955, -0.04);
    buzzCap.rotation.x = -0.32;
    buzzCap.castShadow = true;
    rg.add(buzzCap);

    rg.userData.customVariant = 'momo';
    return { rg, lArmG, rArmG, lLegG, rLegG, jacketMat };
  }

  if (variant === 'senju') {
    const rg = new THREE.Group();
    const jacketMat = new THREE.MeshLambertMaterial({ color: '#403B3E' }); // Charcoal tee
    const skinMat = new THREE.MeshLambertMaterial({ color: '#CFA088' });
    const pantsMat = new THREE.MeshLambertMaterial({ color: '#3F505B' });  // Slate-teal joggers
    const stripeMat = new THREE.MeshLambertMaterial({ color: '#1E293B' });
    const hairMat = new THREE.MeshLambertMaterial({ color: '#1C191C' });
    const phoneMat = new THREE.MeshLambertMaterial({ color: '#06B6D4' });  // Cyan smartphone case
    const cordMat = new THREE.MeshLambertMaterial({ color: '#0F172A' });

    const makeLeg = (xOffset: number) => {
      const legGroup = new THREE.Group();
      legGroup.position.set(xOffset, 0.84, 0);

      const pantsMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.105, 0.68, 8), pantsMat);
      pantsMesh.position.y = -0.34;
      pantsMesh.castShadow = true;

      const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.62, 0.08), stripeMat);
      sideStripe.position.set(xOffset > 0 ? 0.12 : -0.12, -0.34, 0);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.31), cordMat);
      shoe.position.set(0, -0.74, 0.05);
      shoe.castShadow = true;

      legGroup.add(pantsMesh, sideStripe, shoe);
      return legGroup;
    };

    const lLegG = makeLeg(0.20);
    const rLegG = makeLeg(-0.20);
    rg.add(lLegG, rLegG);

    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.35, 0.18, 10), pantsMat);
    hips.position.y = 0.86;
    hips.castShadow = true;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.72, 10), jacketMat);
    torso.position.y = 1.32;
    torso.castShadow = true;

    // Exact "CTRL / ALT / DEL" diagonal stripe graphic front panel on chest
    const shirtTex = createCtrlAltDelShirtTexture();
    const chestPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.48),
      new THREE.MeshBasicMaterial({ map: shirtTex })
    );
    chestPanel.position.set(0, 1.33, 0.378);

    // Subtle wired earphone cord draped toward torso pocket
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 6), cordMat);
    cord.position.set(-0.18, 1.38, 0.36);
    cord.rotation.z = 0.25;

    rg.add(hips, torso, chestPanel, cord);

    const makeArm = (xOffset: number, withPhone: boolean) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(xOffset, 1.54, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.28, 8), jacketMat);
      sleeve.position.y = -0.14;
      sleeve.castShadow = true;
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.46, 8), skinMat);
      forearm.position.y = -0.45;
      forearm.castShadow = true;
      armGroup.add(sleeve, forearm);

      if (withPhone) {
        const phone = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.03), phoneMat);
        phone.position.set(0.04, -0.66, 0.06);
        phone.rotation.set(0.15, -0.2, 0);
        const camBump = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.036), cordMat);
        camBump.position.set(0.01, -0.58, 0.062);
        armGroup.add(phone, camBump);
      }
      return armGroup;
    };

    const lArmG = makeArm(0.47, false);
    const rArmG = makeArm(-0.47, true);
    rg.add(lArmG, rArmG);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.15, 8), skinMat);
    neck.position.y = 1.72;
    rg.add(neck);

    addPastedPhotoFace(rg, skinMat, senjuFaceUrl, 0.34, 1.98);

    // Sculpted short dark crop hair framing the pasted face
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.354, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    hairTop.position.set(0, 2.005, -0.04);
    hairTop.rotation.x = -0.32;
    hairTop.castShadow = true;
    rg.add(hairTop);

    rg.userData.customVariant = 'senju';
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
    if (rig.rg.userData?.customVariant === 'aadhu') {
      // Wave free left arm so right hand keeps Aadhu's umbrella upright overhead
      rig.rArmG.rotation.x = 0;
      rig.rArmG.rotation.z = 0;
      rig.lArmG.rotation.x = -2.65;
      rig.lArmG.rotation.z = 0.35 - Math.sin(time * 12) * 0.35;
    } else {
      rig.lArmG.rotation.x = 0;
      rig.lArmG.rotation.z = 0;
      rig.rArmG.rotation.x = -2.65;
      rig.rArmG.rotation.z = -0.35 + Math.sin(time * 12) * 0.35;
    }
    return;
  }

  if (action === 'dance') {
    rig.rg.position.y = Math.abs(Math.sin(time * 9)) * 0.22;
    rig.lArmG.rotation.x = Math.sin(time * 9) * 0.9 - 0.8;
    rig.lArmG.rotation.z = 0.25;
    if (rig.rg.userData?.customVariant === 'aadhu') {
      rig.rArmG.rotation.x = -0.2 + Math.sin(time * 9) * 0.18;
      rig.rArmG.rotation.z = -0.12;
    } else {
      rig.rArmG.rotation.x = -Math.sin(time * 9) * 0.9 - 0.8;
      rig.rArmG.rotation.z = -0.25;
    }
    rig.lLegG.rotation.x = Math.sin(time * 9) * 0.35;
    rig.rLegG.rotation.x = -Math.sin(time * 9) * 0.35;
    return;
  }

  // Idle breathing
  rig.rg.position.y = Math.sin(time * 2.2) * 0.02;
  if (rig.rg.userData?.customVariant === 'senju') {
    // Iconic mirror-selfie stance: right hand raised holding phone, left hand resting on hip
    rig.rArmG.rotation.x = -0.95;
    rig.rArmG.rotation.z = 0.24;
    rig.lArmG.rotation.x = 0.16;
    rig.lArmG.rotation.z = 0.38;
  } else {
    rig.lArmG.rotation.x = 0;
    rig.rArmG.rotation.x = 0;
    rig.lArmG.rotation.z = 0;
    rig.rArmG.rotation.z = 0;
  }
  rig.lLegG.rotation.x = 0;
  rig.rLegG.rotation.x = 0;
}

/**
 * Traverses an Object3D subtree and disposes all geometries, materials, and textures.
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        if (!mat) return;
        const std = mat as THREE.MeshLambertMaterial;
        std.map?.dispose();
        std.emissiveMap?.dispose();
        mat.dispose();
      });
    } else if ((obj as THREE.Sprite).isSprite) {
      const s = obj as THREE.Sprite;
      const mat = s.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  });
}
