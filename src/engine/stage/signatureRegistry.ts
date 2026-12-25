import {
  AIR_SPIN_LEAP_OWNER_FAMILY,
  type SignatureBeat,
  type SignatureCelebrationHook,
  type SignatureCelebrationId,
  type SignatureCelebrationRegistry,
} from "@/contracts/celebrations";

/** The striker is small and near the edge of a phone in the closing shots, so he travels less there. */
const SCENE_TRAVEL = 0.7;

/** One list of beats serves the full-size striker and the closing shots of #13 and #14. */
const signature = (
  ownerSkinFamily: string,
  celebrationId: SignatureCelebrationId,
  durationMs: number,
  beats: readonly SignatureBeat[]
): SignatureCelebrationHook => ({
  celebrationId,
  ownerSkinFamily,
  exclusive: true,
  tiers: ["screamer", "half_field"],
  durationMs,
  beats,
  sceneBeats: beats.map(({ atMs, frame, face = "none", hopM, airMs, xM, wide }) => ({
    atMs, frame, face, hopM, airMs, xM: xM && xM * SCENE_TRAVEL, wide,
  })),
});

const HOOKS: readonly SignatureCelebrationHook[] = [
  // Crouch, one leap with half a turn, then a wide landing with his back and his number to us.
  signature(AIR_SPIN_LEAP_OWNER_FAMILY, "air_spin_leap", 1400, [
    { atMs: 0, frame: "sig_load", face: "focus" },
    { atMs: 200, frame: "sig_rise", face: "grin", hopM: 0.7, airMs: 380 },
    { atMs: 330, frame: "sig_turn", face: "grin" },
    { atMs: 440, frame: "sig_open" },
    { atMs: 580, frame: "sig_land", wide: true, dust: true, cue: "cheer_swell" },
    { atMs: 760, frame: "sig_stand", wide: true, zoom: true },
  ]),
  // Two waddling steps, a dive, then a slide on the belly with the flippers up.
  signature("animal_penguin", "belly_slide", 1500, [
    { atMs: 0, frame: "sig_waddle_a", face: "grin", xM: 0.06 },
    { atMs: 140, frame: "sig_waddle_b", face: "grin", xM: 0.14 },
    { atMs: 280, frame: "sig_dive", face: "wide", hopM: 0.3, xM: 0.6 },
    { atMs: 500, frame: "sig_slide", face: "happy", wide: true, dust: true, spray: true, xM: 1.7, cue: "turf_slide" },
    { atMs: 1000, frame: "sig_slide_up", face: "happy", wide: true, cue: "cheer_swell" },
  ]),
  // Head down, hands together, then both fingers to the sky.
  signature("homage_messi", "skyward_point", 1400, [
    { atMs: 0, frame: "sig_gather", face: "shut" },
    { atMs: 380, frame: "sig_raise", face: "calm" },
    { atMs: 500, frame: "sig_point", face: "calm", cue: "cheer_swell" },
    { atMs: 820, frame: "sig_point", face: "happy", zoom: true },
  ]),
  // Curls up, then rises with both paws high; the roar shakes him twice.
  signature("animal_bear", "grizzly_roar", 1400, [
    { atMs: 0, frame: "sig_curl", face: "shut" },
    { atMs: 340, frame: "sig_roar", face: "roar", dust: true, zoom: true, cue: "cheer_swell" },
    { atMs: 560, frame: "sig_shake", face: "roar", zoom: true },
    { atMs: 680, frame: "sig_roar", face: "roar", zoom: true },
    { atMs: 800, frame: "sig_shake", face: "roar", zoom: true },
    { atMs: 920, frame: "sig_roar", face: "roar", zoom: true },
  ]),
  // Hips left and right, twice, then the arms open.
  signature("homage_ronaldinho", "samba_shimmy", 1500, [
    { atMs: 0, frame: "sig_hip_l", face: "grin", xM: -0.05 },
    { atMs: 180, frame: "sig_mid", face: "grin", xM: 0 },
    { atMs: 260, frame: "sig_hip_r", face: "grin", xM: 0.05 },
    { atMs: 440, frame: "sig_mid", face: "grin", xM: 0 },
    { atMs: 520, frame: "sig_hip_l", face: "happy", xM: -0.05 },
    { atMs: 700, frame: "sig_mid", face: "happy", xM: 0 },
    { atMs: 780, frame: "sig_hip_r", face: "happy", xM: 0.05 },
    { atMs: 960, frame: "sig_salute", face: "happy", xM: 0, zoom: true, cue: "cheer_swell" },
  ]),
  // Rubs his arms as if it were freezing, then shrugs it off.
  signature("homage_palmer", "shivering_shrug", 1500, [
    { atMs: 0, frame: "sig_hug_a", face: "calm", zoom: true },
    { atMs: 130, frame: "sig_hug_b", face: "calm", zoom: true },
    { atMs: 260, frame: "sig_hug_a", face: "calm", zoom: true },
    { atMs: 390, frame: "sig_hug_b", face: "shut", zoom: true },
    { atMs: 520, frame: "sig_hug_a", face: "shut", zoom: true },
    { atMs: 650, frame: "sig_hug_b", face: "calm", zoom: true },
    { atMs: 780, frame: "sig_hug_a", face: "calm", zoom: true },
    { atMs: 940, frame: "sig_shrug", face: "grin", zoom: true, cue: "cheer_swell" },
  ]),
  // Fists on the chest in turn, then he shows his arms.
  signature("animal_gorilla", "chest_drum", 1400, [
    { atMs: 0, frame: "sig_drum_l", face: "focus" },
    { atMs: 130, frame: "sig_drum_r", face: "focus" },
    { atMs: 260, frame: "sig_drum_l", face: "roar" },
    { atMs: 390, frame: "sig_drum_r", face: "roar" },
    { atMs: 520, frame: "sig_drum_l", face: "roar" },
    { atMs: 650, frame: "sig_drum_r", face: "roar" },
    { atMs: 800, frame: "sig_flex", face: "grin", zoom: true, cue: "cheer_swell" },
  ]),
  // One heavy foot after the other, dust each time, then a roar.
  signature("club_dino", "dino_stomp", 1500, [
    { atMs: 0, frame: "sig_stomp_l", face: "focus" },
    { atMs: 190, frame: "sig_plant", face: "focus", dust: true },
    { atMs: 330, frame: "sig_stomp_r", face: "focus" },
    { atMs: 520, frame: "sig_plant", face: "focus", dust: true },
    { atMs: 660, frame: "sig_stomp_l", face: "focus" },
    { atMs: 850, frame: "sig_plant", face: "wide", dust: true },
    { atMs: 980, frame: "sig_roar", face: "roar", zoom: true, cue: "cheer_swell" },
  ]),
  // Trident high, planted with a thud, then a hand to the brow.
  signature("club_imp", "trident_salute", 1400, [
    { atMs: 0, frame: "sig_lift", face: "grin" },
    { atMs: 360, frame: "sig_plant", face: "focus", dust: true, zoom: true },
    { atMs: 600, frame: "sig_salute", face: "grin", zoom: true, cue: "cheer_swell" },
  ]),
  // Paws up, a swipe from each side, twice, then he waves one paw.
  signature("crossover_wildcat", "paw_swipe", 1400, [
    { atMs: 0, frame: "sig_ready", face: "focus" },
    { atMs: 240, frame: "sig_swipe_l", face: "roar", zoom: true },
    { atMs: 460, frame: "sig_ready", face: "focus", zoom: true },
    { atMs: 540, frame: "sig_swipe_r", face: "roar", zoom: true },
    { atMs: 800, frame: "sig_proud", face: "happy", zoom: true, cue: "cheer_swell" },
  ]),
  // Low crouch, one spring towards us with the claws out, then the roar.
  signature("club_lion", "lion_pounce", 1400, [
    { atMs: 0, frame: "sig_crouch", face: "focus" },
    { atMs: 180, frame: "sig_wind", face: "focus" },
    { atMs: 380, frame: "sig_leap", face: "wide", hopM: 0.6, airMs: 360, zoom: true },
    { atMs: 740, frame: "sig_crouch", face: "focus", dust: true, zoom: true },
    { atMs: 880, frame: "sig_roar", face: "roar", zoom: true, cue: "cheer_swell" },
  ]),
  // Fist on the chest, down on one knee with the head bowed, then he looks up.
  signature("club_royal", "royal_bow", 1500, [
    { atMs: 0, frame: "sig_oath", face: "calm" },
    { atMs: 320, frame: "sig_bow", dust: true, zoom: true },
    { atMs: 900, frame: "sig_kneel", face: "happy", zoom: true, cue: "cheer_swell" },
  ]),
  // Two jabs, his own knees give way, flat on his back, one glove up: he is fine.
  signature("crossover_boxer", "knockout_drop", 1500, [
    { atMs: 0, frame: "sig_guard", face: "focus" },
    { atMs: 140, frame: "sig_jab_l", face: "focus" },
    { atMs: 260, frame: "sig_guard", face: "focus" },
    { atMs: 340, frame: "sig_jab_r", face: "focus" },
    { atMs: 480, frame: "sig_daze", face: "wide" },
    { atMs: 700, frame: "sig_fall", face: "shut" },
    { atMs: 800, frame: "sig_down", face: "shut", wide: true, dust: true, zoom: true, cue: "turf_slide" },
    { atMs: 1120, frame: "sig_glove", face: "happy", wide: true, zoom: true, cue: "cheer_swell" },
  ]),
  // Wings wide, one foot to the knee, wings together, eyes shut: perfectly still.
  signature("crossover_heron", "one_leg_zen", 1500, [
    { atMs: 0, frame: "sig_spread", face: "calm" },
    { atMs: 300, frame: "sig_zen", face: "shut", zoom: true },
    { atMs: 640, frame: "sig_sway", face: "shut", zoom: true },
    { atMs: 900, frame: "sig_zen", face: "shut", zoom: true, cue: "cheer_swell" },
  ]),
];

/** Shipped signature celebrations by skin family. */
export const SIGNATURE_REGISTRY: SignatureCelebrationRegistry = new Map(HOOKS.map((hook) => [hook.ownerSkinFamily, hook]));
