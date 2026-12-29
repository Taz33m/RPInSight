import type { Place } from './campus'

type Location = { x: number; y: number }
type Box = Location & { width: number; height: number }
type Pin = Location & { place: Place }
export type Group = Location & { places: Place[]; label?: Location & { text: string } }

/** Coordinates are CSS pixels. Keep each point at its true location until its
 * touch target would overlap another, then offer all members from one button. */
export function placeLabels(pins: Pin[], size: Location, selected?: Place, reserved: Box[] = []) {
  const groups: Group[] = []
  const boxes = [...reserved]
  for (const { place, x, y } of pins) {
    if (x < 19 || x > size.x - 19 || y < 19 || y > size.y - 19) continue
    if (
      place !== selected &&
      reserved.some(
        (b) =>
          Math.abs(x - b.x - b.width / 2) < b.width / 2 + 17 &&
          Math.abs(y - b.y - b.height / 2) < b.height / 2 + 17,
      )
    )
      continue
    const existing = groups.find((g) => Math.hypot(g.x - x, g.y - y) < 41)
    if (existing) existing.places.push(place)
    else groups.push({ x, y, places: [place] })
  }
  for (const { x, y } of groups) boxes.push({ x: x - 22, y: y - 22, width: 44, height: 44 })
  function free(rect: Box) {
    const { x, y, width, height } = rect
    return (
      x >= 3 &&
      x + width < size.x - 4 &&
      y > 8 &&
      y + height < size.y - 29 &&
      !boxes.some((b) => b.x < x + width && b.x + b.width > x && b.y < y + height && b.y + b.height > y)
    )
  }
  for (const group of groups) {
    const { places, x, y } = group
    const text =
      selected && places.includes(selected)
        ? selected.short
        : places.length === 1
          ? places[0].short
          : places.every((p) => p.id.startsWith('dcc'))
            ? 'DCC'
            : ''
    if (!text) continue
    const width = text.length * 7.3 + 12
    for (const [dx, dy] of [
      [0, 34],
      [0, -34],
      [23 + width / 2, 0],
      [-23 - width / 2, 0],
    ]) {
      const box = { x: x + dx - width / 2, y: y + dy - 11, width, height: 22 }
      if (!free(box)) continue
      boxes.push(box)
      group.label = { text, x: dx, y: dy }
      break
    }
  }
  return { groups, free, boxes }
}

/** Keep the letter at the exact path node. Suppress its name when there is
 * no room beside the path, attribution and map controls. */
export function walkLabel(
  point: Location,
  name: string,
  size: Location,
  layout: ReturnType<typeof placeLabels>,
) {
  const { x, y } = point
  const width = name.length * 7.5 + 21
  const side = width / 2 + 21
  const sign = y < size.y / 2 ? -1 : 1
  const center = Math.min(size.x - width / 2 - 6, Math.max(width / 2 + 6, x))
  for (const [left, top] of [
    [center, y + 33 * sign],
    [center, y - 33 * sign],
    [x - side, y],
    [x + side, y],
    [center - width / 3, y + 33 * sign],
    [center + width / 3, y + 33 * sign],
    [center - width / 3, y - 33 * sign],
    [center + width / 3, y - 33 * sign],
  ]) {
    const box = { x: left - width / 2, y: top - 14, width, height: 28 }
    if (!layout.free(box)) continue
    layout.boxes.push(box)
    return { left, top }
  }
}
