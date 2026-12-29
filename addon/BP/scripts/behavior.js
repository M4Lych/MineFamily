import { world, system } from "@minecraft/server";
import * as U from "./util.js";

export const carried = new Map(); // player id -> entity id
export const tasks = new Map();   // entity id -> { kind, target, until }
const holding = new Map();        // pup id -> item entity
export const PERSONALITIES = ["Brave", "Shy", "Playful", "Grumpy", "Clingy"];

export function personality(e) {
  let p = U.get(e, "type");
  if (!p) { p = PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)]; U.set(e, "type", p); }
  return p;
}
export const isCarried = e => [...carried.values()].includes(e.id);

export function pickUp(player, e) {
  if (carried.has(player.id)) return putDown(player);
  tasks.delete(e.id);
  carried.set(player.id, e.id);
  U.pose(e, "carried", 1e9);
  U.fx(e, "happy", "heart_particle");
}
export function putDown(player, power = 0) {
  const e = world.getEntity(carried.get(player.id) ?? "");
  carried.delete(player.id);
  if (!e?.isValid) return;
  const v = player.getViewDirection();
  if (!power) { U.calm(e); U.pose(e, "happy", 30); return; }
  U.pose(e, "thrown", 200);
  e.applyImpulse({ x: v.x * power, y: v.y * power + 0.25, z: v.z * power });
  U.fx(e, "sad");
}
export function drop(pup) {
  holding.delete(pup.id);
}
export const holdingItem = pup => holding.has(pup.id);

system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    const id = carried.get(player.id);
    if (!id) continue;
    const e = world.getEntity(id);
    if (!e?.isValid) { carried.delete(player.id); continue; }
    const v = player.getViewDirection(), len = Math.hypot(v.x, v.z) || 1;
    e.teleport({ x: player.location.x + v.x / len * 0.7, y: player.location.y + 0.7, z: player.location.z + v.z / len * 0.7 },
      { dimension: player.dimension, rotation: { x: 0, y: player.getRotation().y + 180 } });
  }
}, 1);

// Every 2 ticks: items in mouth, tasks, collisions
system.runInterval(() => {
  const list = U.all();
  for (const e of list) {
    const state = U.poses.get(e.id);
    if (!state) { if (e.getProperty("minefamily:pose") !== "none") U.calm(e); }
    else if (state.pose === "thrown") {
      if ((e.isOnGround && system.currentTick > state.until - 190) || system.currentTick > state.until) { U.pose(e, "fallen", 40); U.fx(e, "sad", "basic_smoke_particle"); }
    } else if (system.currentTick > state.until) U.calm(e);

    const item = holding.get(e.id);
    if (item) {
      // The real item entity follows the pup, so its data is kept and you can grab it back
      if (!item.isValid) { holding.delete(e.id); continue; }
      const r = e.getRotation().y * Math.PI / 180;
      item.teleport({ x: e.location.x - Math.sin(r) * 0.4, y: e.location.y + 0.45, z: e.location.z + Math.cos(r) * 0.4 });
    }

    const task = tasks.get(e.id);
    if (!task || U.busy(e)) continue;
    const t = task.target, pos = t.location ?? t;
    if (system.currentTick > task.until || t.isValid === false) { tasks.delete(e.id); continue; }
    if (U.dist(e.location, pos) > (task.kind === "break" ? 2.2 : 1.4)) { U.steer(e, pos); continue; }
    tasks.delete(e.id);
    if (task.kind === "tag") {
      U.fx(e, "happy", "heart_particle");
      if (task.turns > 0 && t.isValid && !U.busy(t)) {
        t.applyImpulse({ x: (t.location.x - e.location.x) * 0.3, y: 0.4, z: (t.location.z - e.location.z) * 0.3 });
        tasks.set(t.id, { kind: "tag", target: e, turns: task.turns - 1, until: system.currentTick + 200 });
      }
    }
    if (task.kind === "fetch") { holding.set(e.id, t); U.fx(e, "happy", "villager_happy"); if (task.back) tasks.set(e.id, { kind: "return", target: task.back, until: system.currentTick + 600 }); }
    if (task.kind === "return") { holding.delete(e.id); U.pose(e, "happy", 40); U.fx(e, "call", "heart_particle"); }
    if (task.kind === "break") {
      const block = e.dimension.getBlock(t);
      if (block && !block.getComponent("minecraft:inventory") && !/bedrock|barrier|command|portal|structure|jigsaw|reinforced|end_gateway|air/.test(block.typeId))
        e.dimension.runCommand(`setblock ${t.x} ${t.y} ${t.z} air destroy`);
    }
  }
  // Two runners bumping into each other (or a wall) both tumble
  const runners = list.filter(e => !U.busy(e) && Math.hypot(e.getVelocity().x, e.getVelocity().z) > 0.13);
  const trip = e => { const v = e.getVelocity(); U.pose(e, "fallen", 40); e.applyImpulse({ x: -v.x, y: 0.25, z: -v.z }); U.fx(e, "sad", "basic_smoke_particle"); };
  for (let i = 0; i < runners.length; i++) {
    const a = runners[i], va = a.getVelocity();
    if (U.busy(a)) continue;
    const b = runners.slice(i + 1).find(o => !U.busy(o) && o.dimension.id === a.dimension.id && U.dist(a.location, o.location) < 1 && va.x * o.getVelocity().x + va.z * o.getVelocity().z < 0);
    if (b) { trip(a); trip(b); continue; }
    const s = Math.hypot(va.x, va.z), at = { x: a.location.x + va.x / s * 0.6, y: a.location.y, z: a.location.z + va.z / s * 0.6 };
    try {
      const low = a.dimension.getBlock(at), high = a.dimension.getBlock({ ...at, y: at.y + 1 });
      if (low?.isSolid && high?.isSolid) trip(a);
    } catch { /* unloaded chunk */ }
  }
}, 2);

// Every second: emotions, sleeping, eating, playing
let slice = 0;
system.runInterval(() => {
  slice = (slice + 1) % 5; // a fifth of the family thinks every 4 ticks, so there is no lag spike
  const night = world.getTimeOfDay() > 13000 && world.getTimeOfDay() < 23000;
  for (const [index, e] of U.all().entries()) {
    if (index % 5 !== slice) continue;
    if (isCarried(e) || tasks.has(e.id) || U.busy(e)) continue;
    const near = e.dimension.getEntities({ location: e.location, maxDistance: 8 });
    const monster = near.find(o => o.getComponent("minecraft:type_family")?.hasTypeFamily("monster"));
    const items = near.filter(o => o.typeId === "minecraft:item" && ![...holding.values()].includes(o));
    const meat = items.find(o => U.FOOD.includes(o.getComponent("minecraft:item").itemStack.typeId));
    const type = personality(e), roll = Math.random();
    if (meat && U.get(e, "food", 80) < 90) {
      if (U.dist(e.location, meat.location) > 1.4) { U.steer(e, meat.location); continue; }
      const stack = meat.getComponent("minecraft:item").itemStack;
      if (stack.amount === 1) meat.remove();
      else { const rest = stack.clone(); rest.amount--; e.dimension.spawnItem(rest, meat.location); meat.remove(); }
      U.set(e, "food", U.clamp(U.get(e, "food", 80) + 25));
      U.pose(e, "eat", 50); U.fx(e, "eat", "villager_happy");
    } else if (monster && e.typeId === U.PUP) {
      if (type === "Brave" || type === "Grumpy") U.attack(e, monster);
      else { U.pose(e, "scared", 40, false); U.fx(e, "sad"); U.steer(e, { x: 2 * e.location.x - monster.location.x, y: e.location.y, z: 2 * e.location.z - monster.location.z }, 0.35); }
    } else if (night && !monster && roll < 0.08) {
      U.pose(e, "sleep", 1200);
    } else if (U.get(e, "food", 80) < 20 && roll < 0.2) {
      U.pose(e, "cry", 60); U.fx(e, "sad", "water_splash_particle");
    } else if (e.typeId === U.PUP && !holding.has(e.id) && items.length && roll < (type === "Playful" ? 0.3 : 0.08)) {
      tasks.set(e.id, { kind: "fetch", target: items[0], until: system.currentTick + 200 });
    } else if (holding.has(e.id) && roll < 0.05) {
      drop(e);
    } else if (e.typeId === U.PUP && roll < 0.04) {
      U.pose(e, "happy", 40); e.applyImpulse({ x: 0, y: 0.35, z: 0 }); U.fx(e, "call");
    } else if (roll > 0.985) U.fx(e, "call");
  }
}, 4);

// Pups playing together: tag, hop game, dance, tumble
export function playTogether(a, b) {
  const game = Math.floor(Math.random() * 4);
  if (game === 0) tasks.set(a.id, { kind: "tag", target: b, turns: 4, until: system.currentTick + 200 });
  else if (game === 1) for (const [i, p] of [a, b].entries()) { U.pose(p, "happy", 60, false); p.applyImpulse({ x: 0, y: 0.35 + i * 0.1, z: 0 }); U.fx(p, "happy", "heart_particle"); }
  else if (game === 2) for (const p of [a, b]) { U.pose(p, "happy", 100); U.fx(p, "song", "note_particle"); }
  else for (const p of [a, b]) { U.pose(p, "fallen", 40); U.fx(p, "call", "heart_particle"); }
}
system.runInterval(() => {
  const free = U.all().filter(e => e.typeId === U.PUP && !U.busy(e) && !tasks.has(e.id) && !isCarried(e) && !holding.has(e.id));
  const used = new Set();
  for (const a of free) {
    if (used.has(a.id) || Math.random() > 0.35) continue;
    const b = free.find(o => o.id !== a.id && !used.has(o.id) && o.dimension.id === a.dimension.id && U.dist(a.location, o.location) < 8);
    if (!b) continue;
    used.add(a.id).add(b.id);
    playTogether(a, b);
  }
}, 100);

// Attention makes clingy or grumpy siblings jealous
export function jealousy(favorite, player) {
  for (const other of U.family(player, U.PUP)) {
    if (other.id === favorite.id || isCarried(other) || other.dimension.id !== favorite.dimension.id) continue;
    if (U.dist(other.location, favorite.location) < 8 && ["Clingy", "Grumpy"].includes(personality(other))) {
      U.pose(other, "jealous", 60); U.fx(other, "angry", "villager_angry");
    }
  }
}
world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => {
  if (!hurtEntity.isValid) return;
  if (U.isFamily(hurtEntity)) {
    if (U.poses.get(hurtEntity.id)?.pose === "sleep") U.calm(hurtEntity);
  } else if (hurtEntity.typeId === "minecraft:player" && damageSource.damagingEntity) {
    for (const e of U.family(hurtEntity)) if (!isCarried(e) && !U.busy(e)) { U.pose(e, "angry", 30, false); U.fx(e, "angry", "villager_angry"); }
  }
});
