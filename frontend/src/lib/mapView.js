/** Поставити точку в центр видимої частини карти — над шторкою, а не під нею.
 *  minZoom — наблизити, якщо карта дрібніша. */
export function centerAbove(map, point, inset = 0, minZoom = 0) {
  if (!map || !point) return;
  const zoom = Math.max(map.getZoom(), minZoom);
  const target = map.project(point, zoom).add([0, inset / 2]);
  map.setView(map.unproject(target, zoom), zoom, { animate: true });
}
