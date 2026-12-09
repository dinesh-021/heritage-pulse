/**
 * Virtual 90-Second Photo-Chokepoint Queue Manager
 * Eliminates physical staircase bottlenecks at iconic viewpoints.
 */

export function joinPhotoQueue(photoSpots, spotId, visitorName) {
  const spot = photoSpots.find((s) => s.id === spotId);
  if (!spot) return null;

  const cleanName = (visitorName || "Guest Visitor").trim().slice(0, 40);
  const ticketId = `PH-${Math.floor(200 + Math.random() * 799)}`;

  if (!spot.activeToken) {
    spot.activeToken = {
      ticketId,
      visitorName: cleanName,
      expiresInSec: spot.slotSeconds,
    };
    return { spot, ticketId, position: 0, estimatedWaitSec: 0, status: "active_now" };
  }

  spot.queue.push({
    ticketId,
    visitorName: cleanName,
    joinedAt: new Date().toISOString(),
  });
  const position = spot.queue.length;
  return {
    spot,
    ticketId,
    position,
    estimatedWaitSec: position * spot.slotSeconds,
    status: "queued",
  };
}

export function advancePhotoQueue(photoSpots, spotId) {
  const spot = photoSpots.find((s) => s.id === spotId);
  if (!spot) return null;

  const next = spot.queue.shift();
  spot.activeToken = next
    ? {
        ticketId: next.ticketId,
        visitorName: next.visitorName,
        expiresInSec: spot.slotSeconds,
      }
    : null;

  return spot;
}
