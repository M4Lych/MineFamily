// Receives LeviLauncher button presses. The native mod types hotbar keys 8, 9, then 1-7
// within a few ticks; no human does that, so it is read as "button N" and the slot is restored.
import { world, system } from "@minecraft/server";
const history = new Map();
export function listen(act) {
  world.afterEvents.playerHotbarSelectedSlotChange.subscribe(({ player, previousSlotSelected: from, newSlotSelected: to }) => {
    const now = system.currentTick, h = (history.get(player.id) ?? []).filter(x => now - x.tick < 16);
    h.push({ from, to, tick: now });
    history.set(player.id, h);
    const mid = h[h.length - 2];
    if (!mid || mid.from !== 7 || mid.to !== 8 || from !== 8 || to > 6) return;
    const first = h[h.length - 3];
    history.delete(player.id);
    player.selectedSlotIndex = first?.to === 7 ? first.from : 7;
    act(player, to);
  });
}
