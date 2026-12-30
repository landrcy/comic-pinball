import * as THREE from 'three';
import { PALETTE } from './shaders.js';

export const MAP_ORDER = ['classic', 'doubledecker', 'giant'];

const BALL_R = 0.62;

/**
 * Helper to create rollover divider walls + rounded cap posts cleanly.
 */
function makeRolloverDividers(xList, zTop, zBot, deck = 0) {
  const walls = [];
  const posts = [];
  for (const dx of xList) {
    walls.push(
      { x1: dx - 0.16, z1: zTop, x2: dx - 0.16, z2: zBot, restitution: 0.60, deck, color: PALETTE.paper, h: 1.1 },
      { x1: dx + 0.16, z1: zTop, x2: dx + 0.16, z2: zBot, restitution: 0.60, deck, color: PALETTE.paper, h: 1.1 }
    );
    posts.push(
      { x: dx, z: zTop, r: 0.22, restitution: 0.74, deck },
      { x: dx, z: zBot, r: 0.22, restitution: 0.74, deck }
    );
  }
  return { walls, posts };
}

const classicRolloverDivs = makeRolloverDividers([-4.2, -1.4, 1.4, 4.2], -22.2, -19.4, 0);
const ddRolloverDivs = makeRolloverDividers([-4.2, -1.4, 1.4, 4.2], -22.5, -20.0, 0);
const giantRolloverDivs = makeRolloverDividers([-5.6, -2.8, 0.0, 2.8, 5.6], -29.4, -26.6, 0);

export const MAPS = {
  // =========================================================================
  // MAP 1: CLASSIC — Proven Williams WPC Fan Layout + New Arcade Toys
  // =========================================================================
  classic: {
    id: 'classic',
    name: 'CLASSIC',
    leftWallX: -11.0,
    rightWallX: 11.0,
    shooterLeftX: 11.4,
    shooterRightX: 13.2,
    shooterCenterX: 12.3,
    topArchZ: -14.0,
    topArchCx: 1.1,
    topArchRx: 12.1,
    topArchRz: 10.6,
    drainZ: 21.8,
    plungerRestZ: 19.2,
    apronStartZ: 17.0,
    drainHalfW: 2.7,
    playfieldWidth: 26.0,
    playfieldLength: 48.0,
    playfieldCx: 1.0,
    playfieldCz: -1.5,
    upperDeck: null,

    walls: [
      ...classicRolloverDivs.walls,
      // Center-to-ramp separator fins
      { x1: -3.65, z1: -6.8, x2: -4.4, z2: -10.2, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.15 },
      { x1: 3.65, z1: -6.8, x2: 4.4, z2: -10.2, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.15 },
      // Outer orbit inner guide fins
      { x1: -7.45, z1: -6.8, x2: -7.8, z2: -11.4, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.15 },
      { x1: 7.45, z1: -6.8, x2: 7.8, z2: -11.4, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.15 },
      // Symmetrical Italian Bottom Inlane / Outlane Rails
      { x1: -9.1, z1: 8.6, x2: -9.1, z2: 13.6, restitution: 0.52, deck: 0, color: PALETTE.metal, h: 0.95 },
      { x1: -9.1, z1: 13.6, x2: -4.55, z2: 16.8, restitution: 0.42, deck: 0, color: PALETTE.metal, h: 0.95 },
      { x1: 9.1, z1: 8.6, x2: 9.1, z2: 13.6, restitution: 0.52, deck: 0, color: PALETTE.metal, h: 0.95 },
      { x1: 9.1, z1: 13.6, x2: 4.55, z2: 16.8, restitution: 0.42, deck: 0, color: PALETTE.metal, h: 0.95 },
    ],

    posts: [
      ...classicRolloverDivs.posts,
      // Twin ramp entrance rubber guide posts
      { x: -7.45, z: -6.8, r: 0.36, restitution: 0.80, deck: 0 },
      { x: -3.65, z: -6.8, r: 0.36, restitution: 0.80, deck: 0 },
      { x: 3.65, z: -6.8, r: 0.36, restitution: 0.80, deck: 0 },
      { x: 7.45, z: -6.8, r: 0.36, restitution: 0.80, deck: 0 },
      // Separator & orbit fin end posts
      { x: -4.4, z: -10.2, r: 0.28, restitution: 0.78, deck: 0 },
      { x: 4.4, z: -10.2, r: 0.28, restitution: 0.78, deck: 0 },
      { x: -7.8, z: -11.4, r: 0.28, restitution: 0.78, deck: 0 },
      { x: 7.8, z: -11.4, r: 0.28, restitution: 0.78, deck: 0 },
      // Inlane / outlane entry posts
      { x: -9.1, z: 8.6, r: 0.28, restitution: 0.85, deck: 0 },
      { x: -10.35, z: 8.0, r: 0.24, restitution: 0.88, deck: 0 },
      { x: 9.1, z: 8.6, r: 0.28, restitution: 0.85, deck: 0 },
      { x: 10.35, z: 8.0, r: 0.24, restitution: 0.88, deck: 0 },
    ],

    bumpers: [
      { id: 0, x: -3.1, z: -13.6, r: 1.38, color: PALETTE.crimson, score: 400, kick: 28.5, deck: 0, flash: 0, recoil: 0 },
      { id: 1, x: 3.1, z: -13.6, r: 1.38, color: PALETTE.crimson, score: 400, kick: 28.5, deck: 0, flash: 0, recoil: 0 },
      { id: 2, x: 0.0, z: -17.4, r: 1.38, color: PALETTE.crimson, score: 500, kick: 29.5, deck: 0, flash: 0, recoil: 0 },
    ],

    slingshots: [
      {
        id: 0,
        side: -1,
        color: PALETTE.magenta,
        a: { x: -7.2, z: 8.2 },
        b: { x: -7.2, z: 12.8 },
        c: { x: -4.2, z: 14.4 },
        kick: 25.5,
        deck: 0,
        flash: 0,
      },
      {
        id: 1,
        side: 1,
        color: PALETTE.magenta,
        a: { x: 7.2, z: 8.2 },
        b: { x: 7.2, z: 12.8 },
        c: { x: 4.2, z: 14.4 },
        kick: 25.5,
        deck: 0,
        flash: 0,
      },
    ],

    dropTargets: [
      { id: 0, bank: 'center', x: -2.0, z: -8.2, angle: Math.PI / 2, halfLen: 0.80, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
      { id: 1, bank: 'center', x: 0.0, z: -8.2, angle: Math.PI / 2, halfLen: 0.80, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
      { id: 2, bank: 'center', x: 2.0, z: -8.2, angle: Math.PI / 2, halfLen: 0.80, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
    ],

    standupTargets: [
      { id: 0, bank: 'left', x: -10.52, z: 1.0, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 1, bank: 'left', x: -10.52, z: 3.1, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 2, bank: 'left', x: -10.52, z: 5.2, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 3, bank: 'right', x: 10.52, z: 1.0, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 4, bank: 'right', x: 10.52, z: 3.1, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 5, bank: 'right', x: 10.52, z: 5.2, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
    ],

    rollovers: [
      { id: 0, x: -2.8, z: -20.8, color: PALETTE.cyan, deck: 0, lit: false, flash: 0 },
      { id: 1, x: 0.0, z: -20.8, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 2, x: 2.8, z: -20.8, color: PALETTE.magenta, deck: 0, lit: false, flash: 0 },
    ],

    orbits: [
      { id: 0, side: -1, x: -9.3, z: -9.5, r: 1.45, deck: 0, flash: 0 },
      { id: 1, side: 1, x: 9.3, z: -9.5, r: 1.45, deck: 0, flash: 0 },
    ],

    flippers: [
      {
        id: 'left',
        side: -1,
        px: -4.55,
        pz: 16.8,
        len: 3.65,
        rBase: 0.58,
        rTip: 0.34,
        restAngle: 0.44,
        activeAngle: -0.50,
        angle: 0.44,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 0,
      },
      {
        id: 'right',
        side: 1,
        px: 4.55,
        pz: 16.8,
        len: 3.65,
        rBase: 0.58,
        rTip: 0.34,
        restAngle: Math.PI - 0.44,
        activeAngle: Math.PI + 0.50,
        angle: Math.PI - 0.44,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 0,
      },
    ],

    ramps: [
      {
        id: 'left',
        side: -1,
        entryXMin: -7.1,
        entryXMax: -4.0,
        entryZ: -6.8,
        entryDeck: 0,
        exitDeck: 0,
        exitVx: 0.15,
        exitVz: 15.0,
        points: [
          new THREE.Vector3(-5.55, BALL_R, -6.8),
          new THREE.Vector3(-6.4, 2.35, -12.6),
          new THREE.Vector3(-8.4, 3.25, -17.6),
          new THREE.Vector3(-10.2, 2.85, -12.2),
          new THREE.Vector3(-10.25, 2.0, -2.5),
          new THREE.Vector3(-9.6, 1.25, 5.2),
          new THREE.Vector3(-8.2, BALL_R, 10.4),
        ],
      },
      {
        id: 'right',
        side: 1,
        entryXMin: 4.0,
        entryXMax: 7.1,
        entryZ: -6.8,
        entryDeck: 0,
        exitDeck: 0,
        exitVx: -0.15,
        exitVz: 15.0,
        points: [
          new THREE.Vector3(5.55, BALL_R, -6.8),
          new THREE.Vector3(6.4, 2.35, -12.6),
          new THREE.Vector3(8.4, 3.25, -17.6),
          new THREE.Vector3(10.2, 2.85, -12.2),
          new THREE.Vector3(10.25, 2.0, -2.5),
          new THREE.Vector3(9.6, 1.25, 5.2),
          new THREE.Vector3(8.2, BALL_R, 10.4),
        ],
      },
    ],

    spinners: [
      { id: 'classic_spin_l', x: -9.2, z: -4.2, halfW: 1.45, deck: 0, angle: 0, omega: 0, spins: 0, spinAccum: 0, flash: 0, color: PALETTE.yellow },
    ],

    captiveBalls: [
      { id: 'classic_cap_l', laneX: -8.9, zStart: -11.5, zEnd: -15.8, ballZ: -11.5, vz: 0, r: 0.62, deck: 0, color: PALETTE.cyan, flash: 0, targetFlash: 0, cooldown: 0 },
    ],

    magnets: [
      { id: 'classic_mag_l', x: -5.6, z: -1.8, r: 1.55, pullR: 3.4, deck: 0, holdBallId: null, holdTimer: 0, lockCount: 0, cooldown: 0, flash: 0, color: PALETTE.cyan },
    ],

    kickbacks: [
      { id: 'classic_kb_l', x: -10.05, z: 13.0, deck: 0, lit: true, flash: 0, cooldown: 0 },
    ],
  },

  // =========================================================================
  // MAP 2: DOUBLE DECKER (2-DECK) — Two Stacked Playfields + Climbing Ramps!
  // =========================================================================
  doubledecker: {
    id: 'doubledecker',
    name: '2-DECK',
    leftWallX: -11.0,
    rightWallX: 11.0,
    shooterLeftX: 11.4,
    shooterRightX: 13.2,
    shooterCenterX: 12.3,
    topArchZ: -14.0,
    topArchCx: 1.1,
    topArchRx: 12.1,
    topArchRz: 10.6,
    drainZ: 21.8,
    plungerRestZ: 19.2,
    apronStartZ: 17.0,
    drainHalfW: 2.7,
    playfieldWidth: 26.0,
    playfieldLength: 48.0,
    playfieldCx: 1.0,
    playfieldCz: -1.5,
    upperDeck: {
      y: 2.65,
      xMin: -8.4,
      xMax: 8.4,
      zMin: -20.2,
      zMax: -3.2,
      dropHole: { x: 0.0, z: -17.6, r: 1.15 },
    },

    walls: [
      ...ddRolloverDivs.walls,
      // Lower deck climbing-ramp lane dividers
      { x1: -7.15, z1: -3.2, x2: -7.75, z2: -7.8, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.15 },
      { x1: 7.15, z1: -3.2, x2: 7.75, z2: -7.8, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.15 },
      { x1: -3.65, z1: -3.2, x2: -4.2, z2: -6.5, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.15 },
      { x1: 3.65, z1: -3.2, x2: 4.2, z2: -6.5, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.15 },
      // Lower deck Italian Bottom Inlane / Outlane Rails
      { x1: -9.1, z1: 8.6, x2: -9.1, z2: 13.6, restitution: 0.52, deck: 0, color: PALETTE.metal, h: 0.95 },
      { x1: -9.1, z1: 13.6, x2: -4.55, z2: 16.8, restitution: 0.42, deck: 0, color: PALETTE.metal, h: 0.95 },
      { x1: 9.1, z1: 8.6, x2: 9.1, z2: 13.6, restitution: 0.52, deck: 0, color: PALETTE.metal, h: 0.95 },
      { x1: 9.1, z1: 13.6, x2: 4.55, z2: 16.8, restitution: 0.42, deck: 0, color: PALETTE.metal, h: 0.95 },
      // Upper deck angled flipper guide rails feeding Upper Left & Upper Right Flippers!
      { x1: -8.4, z1: -7.2, x2: -4.1, z2: -4.6, restitution: 0.46, deck: 1, color: PALETTE.cyan, h: 0.95 },
      { x1: 8.4, z1: -7.2, x2: 4.1, z2: -4.6, restitution: 0.46, deck: 1, color: PALETTE.cyan, h: 0.95 },
      // Upper deck deflector only over narrow outer gap behind left captive rail
      { x1: -8.4, z1: -14.3, x2: -7.02, z2: -13.2, restitution: 0.58, deck: 1, color: PALETTE.yellow, h: 0.95 },
    ],

    posts: [
      ...ddRolloverDivs.posts,
      // Lower deck climbing ramp entrance posts
      { x: -7.15, z: -3.2, r: 0.34, restitution: 0.80, deck: 0 },
      { x: -3.65, z: -3.2, r: 0.34, restitution: 0.80, deck: 0 },
      { x: 3.65, z: -3.2, r: 0.34, restitution: 0.80, deck: 0 },
      { x: 7.15, z: -3.2, r: 0.34, restitution: 0.80, deck: 0 },
      { x: -7.75, z: -7.8, r: 0.28, restitution: 0.78, deck: 0 },
      { x: 7.75, z: -7.8, r: 0.28, restitution: 0.78, deck: 0 },
      { x: -4.2, z: -6.5, r: 0.28, restitution: 0.78, deck: 0 },
      { x: 4.2, z: -6.5, r: 0.28, restitution: 0.78, deck: 0 },
      // Lower deck inlane / outlane posts
      { x: -9.1, z: 8.6, r: 0.28, restitution: 0.85, deck: 0 },
      { x: -10.35, z: 8.0, r: 0.24, restitution: 0.88, deck: 0 },
      { x: 9.1, z: 8.6, r: 0.28, restitution: 0.85, deck: 0 },
      { x: 10.35, z: 8.0, r: 0.24, restitution: 0.88, deck: 0 },
      // Upper deck flipper pivot guards
      { x: -4.1, z: -4.6, r: 0.26, restitution: 0.78, deck: 1 },
      { x: 4.1, z: -4.6, r: 0.26, restitution: 0.78, deck: 1 },
    ],

    bumpers: [
      // Lower Deck (deck 0) bumpers tucked cleanly beneath translucent upper deck
      { id: 0, x: -3.2, z: -10.0, r: 1.32, color: PALETTE.crimson, score: 400, kick: 28.0, deck: 0, flash: 0, recoil: 0 },
      { id: 1, x: 3.2, z: -10.0, r: 1.32, color: PALETTE.crimson, score: 400, kick: 28.0, deck: 0, flash: 0, recoil: 0 },
      { id: 2, x: 0.0, z: -13.6, r: 1.32, color: PALETTE.crimson, score: 500, kick: 29.0, deck: 0, flash: 0, recoil: 0 },
      // Upper Deck (deck 1) 3 Mini-Bumpers (generous 2.0+ clearance around captive lane!)
      { id: 3, x: -2.7, z: -13.2, r: 0.98, color: PALETTE.cyan, score: 650, kick: 23.5, deck: 1, flash: 0, recoil: 0 },
      { id: 4, x: 2.7, z: -13.2, r: 0.98, color: PALETTE.cyan, score: 650, kick: 23.5, deck: 1, flash: 0, recoil: 0 },
      { id: 5, x: 0.0, z: -10.4, r: 0.98, color: PALETTE.magenta, score: 750, kick: 24.5, deck: 1, flash: 0, recoil: 0 },
    ],

    slingshots: [
      {
        id: 0,
        side: -1,
        color: PALETTE.magenta,
        a: { x: -7.2, z: 8.2 },
        b: { x: -7.2, z: 12.8 },
        c: { x: -4.2, z: 14.4 },
        kick: 25.5,
        deck: 0,
        flash: 0,
      },
      {
        id: 1,
        side: 1,
        color: PALETTE.magenta,
        a: { x: 7.2, z: 8.2 },
        b: { x: 7.2, z: 12.8 },
        c: { x: 4.2, z: 14.4 },
        kick: 25.5,
        deck: 0,
        flash: 0,
      },
    ],

    dropTargets: [
      { id: 0, bank: 'center', x: -2.0, z: 0.5, angle: Math.PI / 2, halfLen: 0.78, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
      { id: 1, bank: 'center', x: 0.0, z: 0.5, angle: Math.PI / 2, halfLen: 0.78, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
      { id: 2, bank: 'center', x: 2.0, z: 0.5, angle: Math.PI / 2, halfLen: 0.78, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
    ],

    standupTargets: [
      { id: 0, bank: 'left', x: -10.52, z: 1.5, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 1, bank: 'left', x: -10.52, z: 4.0, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 2, bank: 'right', x: 10.52, z: 1.5, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 3, bank: 'right', x: 10.52, z: 4.0, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
    ],

    rollovers: [
      { id: 0, x: -2.8, z: -21.2, color: PALETTE.cyan, deck: 0, lit: false, flash: 0 },
      { id: 1, x: 0.0, z: -21.2, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 2, x: 2.8, z: -21.2, color: PALETTE.magenta, deck: 0, lit: false, flash: 0 },
    ],

    orbits: [
      { id: 0, side: -1, x: -9.4, z: -9.5, r: 1.45, deck: 0, flash: 0 },
      { id: 1, side: 1, x: 9.4, z: -9.5, r: 1.45, deck: 0, flash: 0 },
    ],

    flippers: [
      // Lower Deck Main Flippers
      {
        id: 'left',
        side: -1,
        px: -4.55,
        pz: 16.8,
        len: 3.65,
        rBase: 0.58,
        rTip: 0.34,
        restAngle: 0.44,
        activeAngle: -0.50,
        angle: 0.44,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 0,
      },
      {
        id: 'right',
        side: 1,
        px: 4.55,
        pz: 16.8,
        len: 3.65,
        rBase: 0.58,
        rTip: 0.34,
        restAngle: Math.PI - 0.44,
        activeAngle: Math.PI + 0.50,
        angle: Math.PI - 0.44,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 0,
      },
      // Upper Deck Dedicated Flippers (deck 1!)
      {
        id: 'upper_left',
        side: -1,
        px: -4.1,
        pz: -4.6,
        len: 3.3,
        rBase: 0.50,
        rTip: 0.30,
        restAngle: 0.42,
        activeAngle: -0.52,
        angle: 0.42,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 1,
      },
      {
        id: 'upper_right',
        side: 1,
        px: 4.1,
        pz: -4.6,
        len: 3.3,
        rBase: 0.50,
        rTip: 0.30,
        restAngle: Math.PI - 0.42,
        activeAngle: Math.PI + 0.52,
        angle: Math.PI - 0.42,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 1,
      },
    ],

    // 2 Climbing Ramps: Deck 0 -> smoothly onto Deck 1 (y = 2.65 + BALL_R = 3.27)!
    ramps: [
      {
        id: 'climb_left',
        side: -1,
        entryXMin: -6.8,
        entryXMax: -4.0,
        entryZ: -3.2,
        entryDeck: 0,
        exitDeck: 1,
        exitVx: 6.5,
        exitVz: 4.5,
        points: [
          new THREE.Vector3(-5.4, BALL_R, -3.2),
          new THREE.Vector3(-6.4, 1.45, -7.0),
          new THREE.Vector3(-7.6, 2.45, -11.4),
          new THREE.Vector3(-7.3, 3.15, -13.8),
          new THREE.Vector3(-6.8, 2.65 + BALL_R, -14.8),
        ],
      },
      {
        id: 'climb_right',
        side: 1,
        entryXMin: 4.0,
        entryXMax: 6.8,
        entryZ: -3.2,
        entryDeck: 0,
        exitDeck: 1,
        exitVx: -5.8,
        exitVz: 5.0,
        points: [
          new THREE.Vector3(5.4, BALL_R, -3.2),
          new THREE.Vector3(6.4, 1.45, -7.0),
          new THREE.Vector3(7.6, 2.45, -11.4),
          new THREE.Vector3(7.3, 3.15, -13.8),
          new THREE.Vector3(6.8, 2.65 + BALL_R, -14.8),
        ],
      },
    ],

    spinners: [
      { id: 'dd_spin_u', x: 6.2, z: -9.8, halfW: 1.45, deck: 1, angle: 0, omega: 0, spins: 0, spinAccum: 0, flash: 0, color: PALETTE.cyan },
    ],

    captiveBalls: [
      { id: 'dd_cap_u', laneX: -6.4, zStart: -8.5, zEnd: -13.2, ballZ: -8.5, vz: 0, r: 0.62, deck: 1, color: PALETTE.yellow, flash: 0, targetFlash: 0, cooldown: 0 },
    ],

    magnets: [
      { id: 'dd_mag_c', x: 0.0, z: -5.6, r: 1.55, pullR: 3.4, deck: 0, holdBallId: null, holdTimer: 0, lockCount: 0, cooldown: 0, flash: 0, color: PALETTE.magenta },
    ],

    kickbacks: [
      { id: 'dd_kb_l', x: -10.05, z: 13.0, deck: 0, lit: true, flash: 0, cooldown: 0 },
    ],
  },

  // =========================================================================
  // MAP 3: GIANT — Massive Mega-Board with 4 Flippers, 5 Bumpers, Dual Towers!
  // =========================================================================
  giant: {
    id: 'giant',
    name: 'GIANT',
    leftWallX: -14.5,
    rightWallX: 14.5,
    shooterLeftX: 14.9,
    shooterRightX: 16.8,
    shooterCenterX: 15.85,
    topArchZ: -20.0,
    topArchCx: 1.15,
    topArchRx: 15.65,
    topArchRz: 13.5,
    drainZ: 25.5,
    plungerRestZ: 22.8,
    apronStartZ: 20.2,
    drainHalfW: 3.1,
    playfieldWidth: 34.0,
    playfieldLength: 62.0,
    playfieldCx: 1.15,
    playfieldCz: -3.5,
    upperDeck: null,

    walls: [
      ...giantRolloverDivs.walls,
      // Twin ramp inner separator fins
      { x1: -5.0, z1: -9.2, x2: -5.8, z2: -13.2, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.2 },
      { x1: 5.0, z1: -9.2, x2: 5.8, z2: -13.2, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.2 },
      // Twin ramp outer fins separating ramps from outer spinner/captive lanes
      { x1: -9.2, z1: -9.2, x2: -9.8, z2: -14.4, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.2 },
      { x1: 9.2, z1: -9.2, x2: 9.8, z2: -14.4, restitution: 0.62, deck: 0, color: PALETTE.slate, h: 1.2 },
      // Mid-Left & Mid-Right Upper Flipper angled wall feeders (prevents balls trapping behind pivots!)
      { x1: -14.5, z1: 0.2, x2: -12.6, z2: 1.5, restitution: 0.48, deck: 0, color: PALETTE.cyan, h: 1.05 },
      { x1: 14.5, z1: 0.2, x2: 12.6, z2: 1.5, restitution: 0.48, deck: 0, color: PALETTE.cyan, h: 1.05 },
      // Bottom Inlane / Outlane Rails (outlane width 2.1, inlane width 3.2)
      { x1: -12.4, z1: 11.2, x2: -12.4, z2: 16.4, restitution: 0.52, deck: 0, color: PALETTE.metal, h: 0.98 },
      { x1: -12.4, z1: 16.4, x2: -5.2, z2: 20.0, restitution: 0.42, deck: 0, color: PALETTE.metal, h: 0.98 },
      { x1: 12.4, z1: 11.2, x2: 12.4, z2: 16.4, restitution: 0.52, deck: 0, color: PALETTE.metal, h: 0.98 },
      { x1: 12.4, z1: 16.4, x2: 5.2, z2: 20.0, restitution: 0.42, deck: 0, color: PALETTE.metal, h: 0.98 },
    ],

    posts: [
      ...giantRolloverDivs.posts,
      // Twin ramp entrance posts
      { x: -9.2, z: -9.2, r: 0.38, restitution: 0.80, deck: 0 },
      { x: -5.0, z: -9.2, r: 0.38, restitution: 0.80, deck: 0 },
      { x: 5.0, z: -9.2, r: 0.38, restitution: 0.80, deck: 0 },
      { x: 9.2, z: -9.2, r: 0.38, restitution: 0.80, deck: 0 },
      { x: -5.8, z: -13.2, r: 0.30, restitution: 0.78, deck: 0 },
      { x: 5.8, z: -13.2, r: 0.30, restitution: 0.78, deck: 0 },
      { x: -9.8, z: -14.4, r: 0.30, restitution: 0.78, deck: 0 },
      { x: 9.8, z: -14.4, r: 0.30, restitution: 0.78, deck: 0 },
      // Mid-upper flipper pivot guards
      { x: -12.6, z: 1.5, r: 0.28, restitution: 0.76, deck: 0 },
      { x: 12.6, z: 1.5, r: 0.28, restitution: 0.76, deck: 0 },
      // Lower inlane / outlane entry posts
      { x: -12.4, z: 11.2, r: 0.30, restitution: 0.85, deck: 0 },
      { x: -13.7, z: 10.6, r: 0.26, restitution: 0.88, deck: 0 },
      { x: 12.4, z: 11.2, r: 0.30, restitution: 0.85, deck: 0 },
      { x: 13.7, z: 10.6, r: 0.26, restitution: 0.88, deck: 0 },
    ],

    // 5 Pop Bumpers in a Pentagon Nest (z: -15.5..-22.8)
    bumpers: [
      { id: 0, x: -4.4, z: -15.5, r: 1.45, color: PALETTE.crimson, score: 450, kick: 29.5, deck: 0, flash: 0, recoil: 0 },
      { id: 1, x: 4.4, z: -15.5, r: 1.45, color: PALETTE.crimson, score: 450, kick: 29.5, deck: 0, flash: 0, recoil: 0 },
      { id: 2, x: -5.6, z: -20.2, r: 1.45, color: PALETTE.magenta, score: 500, kick: 30.0, deck: 0, flash: 0, recoil: 0 },
      { id: 3, x: 5.6, z: -20.2, r: 1.45, color: PALETTE.magenta, score: 500, kick: 30.0, deck: 0, flash: 0, recoil: 0 },
      { id: 4, x: 0.0, z: -22.8, r: 1.50, color: PALETTE.yellow, score: 650, kick: 31.5, deck: 0, flash: 0, recoil: 0 },
    ],

    slingshots: [
      {
        id: 0,
        side: -1,
        color: PALETTE.magenta,
        a: { x: -9.2, z: 11.0 },
        b: { x: -9.2, z: 15.8 },
        c: { x: -5.4, z: 17.6 },
        kick: 27.0,
        deck: 0,
        flash: 0,
      },
      {
        id: 1,
        side: 1,
        color: PALETTE.magenta,
        a: { x: 9.2, z: 11.0 },
        b: { x: 9.2, z: 15.8 },
        c: { x: 5.4, z: 17.6 },
        kick: 27.0,
        deck: 0,
        flash: 0,
      },
    ],

    // 2 Drop-Target Banks: Center 4-Drop Bank + Upper-Right 3-Drop Bank
    dropTargets: [
      { id: 0, bank: 'center', x: -3.0, z: -10.8, angle: Math.PI / 2, halfLen: 0.78, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
      { id: 1, bank: 'center', x: -1.0, z: -10.8, angle: Math.PI / 2, halfLen: 0.78, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
      { id: 2, bank: 'center', x: 1.0, z: -10.8, angle: Math.PI / 2, halfLen: 0.78, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
      { id: 3, bank: 'center', x: 3.0, z: -10.8, angle: Math.PI / 2, halfLen: 0.78, color: PALETTE.yellow, deck: 0, down: false, dropAnim: 0, flash: 0 },
      // Upper-Right 3-Drop Bank (cross-table shot from Mid-Left Upper Flipper!)
      { id: 4, bank: 'upper_right', x: 7.8, z: -4.6, angle: -0.34, halfLen: 0.75, color: PALETTE.cyan, deck: 0, down: false, dropAnim: 0, flash: 0 },
      { id: 5, bank: 'upper_right', x: 8.45, z: -2.7, angle: -0.34, halfLen: 0.75, color: PALETTE.cyan, deck: 0, down: false, dropAnim: 0, flash: 0 },
      { id: 6, bank: 'upper_right', x: 9.1, z: -0.8, angle: -0.34, halfLen: 0.75, color: PALETTE.cyan, deck: 0, down: false, dropAnim: 0, flash: 0 },
    ],

    standupTargets: [
      { id: 0, bank: 'left', x: -14.0, z: 4.8, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 1, bank: 'left', x: -14.0, z: 7.0, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 2, bank: 'left', x: -14.0, z: 9.2, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 3, bank: 'right', x: 14.0, z: 4.8, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 4, bank: 'right', x: 14.0, z: 7.0, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 5, bank: 'right', x: 14.0, z: 9.2, angle: 0.0, halfLen: 0.80, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
    ],

    // 4 Upper Rollover Lanes (z: -28.0)
    rollovers: [
      { id: 0, x: -4.2, z: -28.0, color: PALETTE.cyan, deck: 0, lit: false, flash: 0 },
      { id: 1, x: -1.4, z: -28.0, color: PALETTE.yellow, deck: 0, lit: false, flash: 0 },
      { id: 2, x: 1.4, z: -28.0, color: PALETTE.magenta, deck: 0, lit: false, flash: 0 },
      { id: 3, x: 4.2, z: -28.0, color: PALETTE.crimson, deck: 0, lit: false, flash: 0 },
    ],

    orbits: [
      { id: 0, side: -1, x: -13.2, z: -16.5, r: 1.55, deck: 0, flash: 0 },
      { id: 1, side: 1, x: 13.2, z: -16.5, r: 1.55, deck: 0, flash: 0 },
    ],

    // 4 Flippers: 2 Main Bottom + Mid-Left & Mid-Right Upper Flippers!
    flippers: [
      {
        id: 'left',
        side: -1,
        px: -5.2,
        pz: 20.0,
        len: 4.15,
        rBase: 0.62,
        rTip: 0.36,
        restAngle: 0.44,
        activeAngle: -0.50,
        angle: 0.44,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 0,
      },
      {
        id: 'right',
        side: 1,
        px: 5.2,
        pz: 20.0,
        len: 4.15,
        rBase: 0.62,
        rTip: 0.36,
        restAngle: Math.PI - 0.44,
        activeAngle: Math.PI + 0.50,
        angle: Math.PI - 0.44,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 0,
      },
      {
        id: 'mid_left',
        side: -1,
        px: -12.6,
        pz: 1.5,
        len: 3.4,
        rBase: 0.52,
        rTip: 0.32,
        restAngle: 0.46,
        activeAngle: -0.48,
        angle: 0.46,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 0,
      },
      {
        id: 'mid_right',
        side: 1,
        px: 12.6,
        pz: 1.5,
        len: 3.4,
        rBase: 0.52,
        rTip: 0.32,
        restAngle: Math.PI - 0.46,
        activeAngle: Math.PI + 0.48,
        angle: Math.PI - 0.46,
        omega: 0,
        pressed: false,
        flash: 0,
        deck: 0,
      },
    ],

    // 2 Tall Sweeping Wireform Ramps
    ramps: [
      {
        id: 'giant_left',
        side: -1,
        entryXMin: -8.8,
        entryXMax: -5.4,
        entryZ: -9.2,
        entryDeck: 0,
        exitDeck: 0,
        exitVx: 0.2,
        exitVz: 15.5,
        points: [
          new THREE.Vector3(-7.1, BALL_R, -9.2),
          new THREE.Vector3(-8.2, 2.55, -16.5),
          new THREE.Vector3(-10.8, 3.85, -23.5),
          new THREE.Vector3(-13.4, 3.35, -16.2),
          new THREE.Vector3(-13.5, 2.4, -4.0),
          new THREE.Vector3(-12.6, 1.45, 6.2),
          new THREE.Vector3(-10.8, BALL_R, 13.2),
        ],
      },
      {
        id: 'giant_right',
        side: 1,
        entryXMin: 5.4,
        entryXMax: 8.8,
        entryZ: -9.2,
        entryDeck: 0,
        exitDeck: 0,
        exitVx: -0.2,
        exitVz: 15.5,
        points: [
          new THREE.Vector3(7.1, BALL_R, -9.2),
          new THREE.Vector3(8.2, 2.55, -16.5),
          new THREE.Vector3(10.8, 3.85, -23.5),
          new THREE.Vector3(13.4, 3.35, -16.2),
          new THREE.Vector3(13.5, 2.4, -4.0),
          new THREE.Vector3(12.6, 1.45, 6.2),
          new THREE.Vector3(10.8, BALL_R, 13.2),
        ],
      },
    ],

    // 2 Whirligig Spinners
    spinners: [
      { id: 'giant_spin_l', x: -12.2, z: -3.5, halfW: 1.55, deck: 0, angle: 0, omega: 0, spins: 0, spinAccum: 0, flash: 0, color: PALETTE.yellow },
      { id: 'giant_spin_r', x: 12.2, z: -3.5, halfW: 1.55, deck: 0, angle: 0, omega: 0, spins: 0, spinAccum: 0, flash: 0, color: PALETTE.cyan },
    ],

    // 2 Captive Ball Multiplier Towers
    captiveBalls: [
      { id: 'giant_cap_l', laneX: -12.2, zStart: -9.5, zEnd: -15.2, ballZ: -9.5, vz: 0, r: 0.62, deck: 0, color: PALETTE.cyan, flash: 0, targetFlash: 0, cooldown: 0 },
      { id: 'giant_cap_r', laneX: 12.2, zStart: -9.5, zEnd: -15.2, ballZ: -9.5, vz: 0, r: 0.62, deck: 0, color: PALETTE.magenta, flash: 0, targetFlash: 0, cooldown: 0 },
    ],

    // Center Gravity Magnet Lock Saucer
    magnets: [
      { id: 'giant_mag_c', x: 0.0, z: -6.5, r: 1.55, pullR: 3.8, deck: 0, holdBallId: null, holdTimer: 0, lockCount: 0, cooldown: 0, flash: 0, color: PALETTE.cyan },
    ],

    // Left-Outlane Kickback Saver
    kickbacks: [
      { id: 'giant_kb_l', x: -13.45, z: 16.0, deck: 0, lit: true, flash: 0, cooldown: 0 },
    ],
  },
};

export function getMapConfig(mapId) {
  return MAPS[mapId] || MAPS.classic;
}
