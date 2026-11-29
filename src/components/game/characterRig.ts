import * as THREE from 'three';
import { RoleplayAction } from '../../types/game';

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
 * Creates a rigged low-poly comic adventurer character.
 * Uses per-rig materials so departing remote players can be disposed cleanly without
 * disturbing scene-wide shared materials.
 */
export function createCharacterRig(primaryColor: string, isMain: boolean): CharacterRig {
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

export function createCharacterBillboard(): CharacterBillboard {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 160;
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.y = 3.1;
  sprite.scale.set(3.2, 1.42, 1);

  return { sprite, canvas, texture, lastSignature: '' };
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
  const cleanSpeech = speechText ? speechText.trim().slice(0, 46) : '';
  const sig = `${displayName}|${roleLabel || ''}|${isLiveHuman ? 1 : 0}|${cleanSpeech}`;
  if (sig === bb.lastSignature) return;
  bb.lastSignature = sig;

  const ctx = bb.canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, bb.canvas.width, bb.canvas.height);

  // 1. Speech bubble (top half if speaking)
  if (cleanSpeech) {
    // Hard offset comic drop shadow
    ctx.fillStyle = '#111827';
    drawRoundedBox(ctx, 20, 14, 326, 62, 16);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    drawRoundedBox(ctx, 14, 8, 326, 62, 16);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Pointer triangle down towards head
    ctx.beginPath();
    ctx.moveTo(166, 70);
    ctx.lineTo(180, 86);
    ctx.lineTo(194, 70);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.font = 'bold 21px sans-serif';
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const truncated = cleanSpeech.length > 26 ? `${cleanSpeech.slice(0, 24)}…` : cleanSpeech;
    ctx.fillText(truncated, 177, 40);
  }

  // 2. Comic Nameplate Tag (bottom pill)
  const tagY = 94;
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
