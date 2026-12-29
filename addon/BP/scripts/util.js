import { world, system } from "@minecraft/server";
export const PUP = "minefamily:pup", MAMA = "minefamily:mama";
export const FOOD = ["cooked_beef", "cooked_porkchop", "cooked_chicken", "cooked_mutton", "cooked_rabbit"].map(f => "minecraft:" + f);
export const get = (e, k, d) => e.getDynamicProperty("minefamily:" + k) ?? d;
export const set = (e, k, v) => e.setDynamicProperty("minefamily:" + k, v);
export const clamp = v => Math.max(0, Math.min(100, v));
export const isFamily = e => e?.typeId === PUP || e?.typeId === MAMA;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const DIMS = ["overworld", "nether", "the_end"];
let cache = [], cacheTick = -1;
export function all() {
  if (cacheTick !== system.currentTick) {
    cacheTick = system.currentTick;
    cache = DIMS.flatMap(d => [PUP, MAMA].flatMap(type => world.getDimension(d).getEntities({ type })));
  }
  return cache.filter(e => e.isValid);
}
export const MAX_PUPS = 20;
export const family = (player, type) => all().filter(e => get(e, "owner") === player.id && (!type || e.typeId === type));
export const nearest = (list, from) => [...list].sort((a, b) => dist(a.location, from.location) - dist(b.location, from.location))[0];

// Voice lines: mood -> recording. A shared cooldown keeps 20 pups from shouting at once.
const VOICES = { call: "call", happy: "voice1", sad: "voice2", angry: "voice3", eat: "voice4", song: "voice5" };
let nextVoice = 0, songUntil = 0;
export function fx(e, mood, particle) {
  const up = { x: e.location.x, y: e.location.y + (e.typeId === PUP ? 1 : 2), z: e.location.z };
  const now = system.currentTick;
  try {
    if (mood && now >= (mood === "song" ? songUntil : nextVoice)) {
      if (mood === "song") songUntil = now + 100; else nextVoice = now + 25;
      e.dimension.playSound("minefamily." + VOICES[mood], e.location, { pitch: e.typeId === PUP ? 1.12 : 0.92 });
    }
    if (particle) e.dimension.spawnParticle("minecraft:" + particle, up);
  } catch { /* unloaded chunk */ }
}

// id -> { pose, until, hold }  (hold = stand still)
export const poses = new Map();
export function pose(e, name, ticks = 40, hold = true) {
  poses.set(e.id, { pose: name, until: system.currentTick + ticks, hold });
  e.setProperty("minefamily:pose", name);
  e.triggerEvent(hold ? "minefamily:freeze" : "minefamily:unfreeze");
}
export function calm(e) {
  poses.delete(e.id);
  e.setProperty("minefamily:pose", "none");
  e.triggerEvent("minefamily:unfreeze");
}
export const busy = e => poses.has(e.id);

export function steer(e, to, power = 0.22) {
  const dx = to.x - e.location.x, dz = to.z - e.location.z, d = Math.hypot(dx, dz) || 1;
  e.setRotation({ x: 0, y: Math.atan2(-dx, dz) * 180 / Math.PI });
  if (!e.isOnGround) return;
  const climb = to.y > e.location.y + 0.6 || Math.hypot(e.getVelocity().x, e.getVelocity().z) < 0.02;
  e.applyImpulse({ x: dx / d * power, y: climb ? 0.42 : 0.05, z: dz / d * power });
}
// Makes the built-in attack AI chase a target chosen by the player
export function attack(e, target) {
  calm(e);
  const hp = e.getComponent("minecraft:health"), before = hp.currentValue;
  e.applyDamage(1, { cause: "entityAttack", damagingEntity: target });
  system.run(() => { if (e.isValid) e.getComponent("minecraft:health").setCurrentValue(before); });
  pose(e, "angry", 15, false);
  fx(e, "angry", "villager_angry");
}
