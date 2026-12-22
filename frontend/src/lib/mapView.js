/** Поставити точку в центр видимої частини карти — над шторкою, а не під нею. */
export function centerAbove(map, point, inset = 0) {
  if (!map || !point) return;
  const zoom = map.getZoom();
  const target = map.project(point, zoom).add([0, inset / 2]);
  map.setView(map.unproject(target, zoom), zoom, { animate: true });
}
