import { world, system, ItemStack } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import * as U from "./util.js";
import * as B from "./behavior.js";
import { listen } from "./hud.js";

const { PUP, MAMA, FOOD, get, set, clamp, family } = U;
const stage = xp => (xp >= 300 ? 3 : xp >= 100 ? 2 : 1);
const say = (p, t) => p.sendMessage(t);

function addXp(pup, player, n) {
  const before = get(pup, "xp", 0);
  set(pup, "xp", before + n);
  if (stage(before + n) > stage(before)) { pup.triggerEvent("minefamily:grow_" + stage(before + n)); say(player, "§6A pup grew up a stage!"); U.fx(pup, "happy"); }
}
const QUESTS = [["Hunt 5 monsters", "kill", 5], ["Feed the family 3 times", "feed", 3], ["Play with a pup 3 times", "play", 3]];
function quest(p) {
  const day = world.getDay();
  if (get(p, "qday") !== day) { set(p, "qday", day); set(p, "qn", 0); }
  return QUESTS[day % QUESTS.length];
}
function progress(p, key) {
  const [, k, need] = quest(p), n = get(p, "qn", 0) + 1;
  if (k !== key || n > need) return;
  set(p, "qn", n);
  if (n < need) return;
  p.dimension.spawnItem(new ItemStack("minecraft:emerald", 3), p.location);
  for (const pup of family(p, PUP)) addXp(pup, p, 40);
  say(p, "§aDaily quest complete!");
}
function adopt(e, player) {
  set(e, "owner", player.id);
  B.personality(e);
  system.runTimeout(() => { try { e.getComponent("minecraft:tameable")?.tame(player); } catch (err) { console.warn(err); } }, 5);
}
function takeFood(player, amount) {
  const inv = player.getComponent("minecraft:inventory").container;
  const slots = [...Array(inv.size).keys()].filter(i => FOOD.includes(inv.getItem(i)?.typeId));
  if (slots.reduce((n, i) => n + inv.getItem(i).amount, 0) < amount) return false;
  for (const i of slots) {
    const item = inv.getItem(i), used = Math.min(amount, item.amount);
    amount -= used;
    if (item.amount === used) inv.setItem(i, undefined); else { item.amount -= used; inv.setItem(i, item); }
    if (!amount) break;
  }
  return true;
}
function feed(player, e) {
  if (!takeFood(player, 1)) return say(player, "§cYou need cooked meat.");
  set(e, "food", clamp(get(e, "food", 80) + 30));
  const hp = e.getComponent("minecraft:health");
  hp.setCurrentValue(Math.min(hp.effectiveMax, hp.currentValue + 10));
  U.pose(e, "eat", 50); U.fx(e, "eat", "heart_particle");
  if (e.typeId === PUP) { addXp(e, player, 10); B.jealousy(e, player); }
  progress(player, "feed");
}
function play(player, pup) {
  if (system.currentTick - get(pup, "played", 0) < 600) return say(player, "§7This pup needs a short break.");
  set(pup, "played", system.currentTick);
  set(pup, "joy", clamp(get(pup, "joy", 70) + 20));
  U.pose(pup, "happy", 60); U.fx(pup, "call", "heart_particle");
  addXp(pup, player, 15); progress(player, "play"); B.jealousy(pup, player);
}
function gather(player, type) {
  const list = family(player, type);
  list.forEach((e, i) => {
    B.tasks.delete(e.id);
    if (B.isCarried(e)) return;
    U.calm(e);
    const a = i % 8 / 8 * Math.PI * 2, r = 1.5 + Math.floor(i / 8);
    e.teleport({ x: player.location.x + Math.cos(a) * r, y: player.location.y, z: player.location.z + Math.sin(a) * r }, { dimension: player.dimension });
    U.fx(e, "call");
  });
  say(player, list.length ? `§b${list.length} came running.` : "§7None found. Far-away family must be in loaded chunks.");
}
function newPup(player) {
  const mama = U.nearest(family(player, MAMA), player);
  if (!mama || mama.dimension.id !== player.dimension.id || U.dist(mama.location, player.location) > 6) return say(player, "§7Stand close to Mama.");
  if (family(player, PUP).length >= U.MAX_PUPS) return say(player, `§7The den is full (${U.MAX_PUPS} pups).`);
  if (Date.now() - get(player, "litter", 0) < 120000) return say(player, "§7Mama needs two minutes of rest.");
  if (get(mama, "food", 80) < 60) return say(player, "§7Mama is too hungry.");
  if (!takeFood(player, 3)) return say(player, "§cBring 3 cooked meat.");
  set(player, "litter", Date.now());
  U.pose(mama, "happy", 80); U.fx(mama, "happy", "heart_particle");
  const pup = player.dimension.spawnEntity(PUP, mama.location);
  adopt(pup, player);
  say(player, "§dA new pup joined the family!");
}

async function choose(player, title, body, options) {
  const form = new ActionFormData().title(title).body(body);
  for (const [label] of options) form.button(label);
  const res = await form.show(player);
  if (!res.canceled) await options[res.selection][1]();
}
async function rename(player, pup) {
  const r = await new ModalFormData().title("Name pup").textField("Name", "Pup name").show(player);
  if (!r.canceled && pup.isValid) pup.nameTag = String(r.formValues[0]).slice(0, 24);
}
// Sneak + interact with a family member
function memberMenu(player, e) {
  const body = `${B.personality(e)}\nFood ${get(e, "food", 80)}  Joy ${get(e, "joy", 70)}` + (e.typeId === PUP ? `\nStage ${stage(get(e, "xp", 0))}  XP ${get(e, "xp", 0)}` : "");
  const options = [
    ["Carry", () => B.pickUp(player, e)],
    ["Feed", () => feed(player, e)],
    ["Sleep", () => { B.tasks.delete(e.id); U.pose(e, "sleep", 2400); }],
    ["Wake up / follow", () => { B.tasks.delete(e.id); U.calm(e); }],
  ];
  if (e.typeId === PUP) options.push(["Play", () => play(player, e)],
    ["Give the item back", () => { if (!B.holdingItem(e)) return say(player, "§7Nothing in its mouth."); B.tasks.set(e.id, { kind: "return", target: player, until: system.currentTick + 600 }); }],
    ["Rename", () => rename(player, e)]);
  else options.push(["Ask for a new pup (3 meat)", () => newPup(player)]);
  return choose(player, e.nameTag || (e.typeId === PUP ? "Wolf Pup" : "Mama Wolf"), body, options);
}
function denMenu(player) {
  const [text, , need] = quest(player);
  const options = [];
  if (!family(player).length && !get(player, "started", false)) options.push(["Start my family", () => {
    for (const type of [MAMA, PUP]) adopt(player.dimension.spawnEntity(type, player.location), player);
    set(player, "started", true);
  }]);
  options.push(
    ["Gather all pups", () => gather(player, PUP)], ["Call Mama", () => gather(player, MAMA)],
    ["Set den here", () => { set(player, "den", player.location); set(player, "denDim", player.dimension.id); say(player, "§aDen saved."); }],
    ["Everyone to den", () => {
      const den = get(player, "den");
      if (!den) return say(player, "§7Set a den first.");
      const dimension = world.getDimension(get(player, "denDim"));
      for (const e of family(player)) { B.tasks.delete(e.id); e.teleport(den, { dimension }); }
      player.teleport(den, { dimension });
    }]);
  return choose(player, "MineFamily", `Quest: ${text} (${get(player, "qn", 0)}/${need})\nPups: ${family(player, PUP).length}/${U.MAX_PUPS}`, options);
}
// Command Baton: aim at something, then pick an order
function order(player) {
  const reach = { maxDistance: 32 };
  const target = player.getEntitiesFromViewDirection(reach).map(h => h.entity).find(e => !U.isFamily(e) && e.typeId !== "minecraft:player");
  const block = player.getBlockFromViewDirection(reach)?.block;
  const pups = () => family(player, PUP).filter(e => e.dimension.id === player.dimension.id && !B.isCarried(e));
  const send = (kind, t, extra = {}) => { for (const e of pups()) { U.calm(e); B.tasks.set(e.id, { kind, target: t, until: system.currentTick + 600, ...extra }); } };
  const options = [];
  if (target?.typeId === "minecraft:item") options.push(["Fetch that item", () => {
    const pup = U.nearest(pups(), target);
    if (pup && target.isValid) { U.calm(pup); B.tasks.set(pup.id, { kind: "fetch", target, back: player, until: system.currentTick + 600 }); }
  }]);
  else if (target) options.push([`Hunt ${target.typeId.split(":")[1]}`, () => { if (target.isValid) for (const e of family(player)) if (e.dimension.id === target.dimension.id && !B.isCarried(e)) { B.tasks.delete(e.id); U.attack(e, target); } }]);
  if (block) {
    const at = { ...block.location };
    options.push(["Go there", () => send("go", { x: at.x + 0.5, y: at.y + 1, z: at.z + 0.5 })], ["Break that block", () => send("break", at)]);
  }
  options.push(
    ["Stay here", () => { for (const e of pups()) { B.tasks.delete(e.id); U.pose(e, "none", 1e9); } }],
    ["Sleep", () => { for (const e of pups()) { B.tasks.delete(e.id); U.pose(e, "sleep", 2400); } }],
    ["Dance", () => { for (const e of pups()) { U.pose(e, "happy", 200); U.fx(e, "call", "heart_particle"); } }],
    ["Come here", () => send("go", player)],
    ["Drop items", () => { for (const e of pups()) B.drop(e); }]);
  return choose(player, "Commands", target ? `Aiming at ${target.typeId}` : block ? `Aiming at ${block.typeId}` : "Aiming at nothing", options);
}

const pupsOf = p => family(p, PUP).filter(e => e.dimension.id === p.dimension.id && !B.isCarried(e));
function toggle(player, name, ticks) {
  const list = pupsOf(player), on = !list.every(e => U.poses.get(e.id)?.pose === name);
  for (const e of list) { B.tasks.delete(e.id); if (on) U.pose(e, name, ticks); else U.calm(e); }
}
function carry(player) {
  if (B.carried.has(player.id)) return B.putDown(player);
  const reach = { maxDistance: 6 };
  const e = player.getEntitiesFromViewDirection(reach).map(h => h.entity).find(o => U.isFamily(o) && get(o, "owner") === player.id)
    ?? U.nearest(family(player).filter(o => o.dimension.id === player.dimension.id && U.dist(o.location, player.location) < 4), player);
  if (e) B.pickUp(player, e); else say(player, "§7Nobody close enough to carry.");
}
// Order matches the button list in native/src/main.cpp
const ACTIONS = [
  p => gather(p, PUP),
  p => gather(p, MAMA),
  p => denMenu(p),
  p => (B.carried.has(p.id) ? B.putDown(p, 1.4) : order(p)),
  carry,
  p => toggle(p, "none", 1e9),
  p => toggle(p, "sleep", 1e9),
];
export function act(player, index) {
  Promise.resolve(ACTIONS[index]?.(player)).catch(console.warn);
}
// Debug fallback without the native buttons: /scriptevent minefamily:do <0-6>
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
  if (id === "minefamily:do" && sourceEntity?.typeId === "minecraft:player") act(sourceEntity, Number(message));
});
world.beforeEvents.playerInteractWithEntity.subscribe(ev => {
  const { player, target, itemStack } = ev;
  if (!U.isFamily(target) || get(target, "owner") !== player.id) return;
  const meat = FOOD.includes(itemStack?.typeId);
  if (!player.isSneaking && !meat) return;
  ev.cancel = true;
  system.run(() => meat ? feed(player, target) : memberMenu(player, target).catch(console.warn));
});
world.afterEvents.dataDrivenEntityTrigger.subscribe(({ entity, eventId }) => {
  if (eventId !== "minefamily:tamed") return;
  system.run(() => {
    const owner = entity.getComponent("minecraft:tameable")?.tamedToPlayer ?? entity.dimension.getPlayers({ location: entity.location, closest: 1 })[0];
    if (owner) { set(entity, "owner", owner.id); B.personality(entity); }
  });
});
world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
  let monster;
  try { monster = deadEntity.getComponent("minecraft:type_family")?.hasTypeFamily("monster"); } catch { return; }
  const killer = damageSource.damagingEntity;
  if (!monster || !killer?.isValid) return;
  const player = killer.typeId === "minecraft:player" ? killer : world.getAllPlayers().find(p => p.id === get(killer, "owner"));
  if (!player) return;
  for (const pup of family(player, PUP)) addXp(pup, player, 5);
  progress(player, "kill");
});
system.runInterval(() => {
  for (const player of world.getAllPlayers()) for (const e of family(player)) {
    set(e, "food", clamp(get(e, "food", 80) - 3));
    set(e, "joy", clamp(get(e, "joy", 70) - 2));
  }
}, 1200);
listen(act);
