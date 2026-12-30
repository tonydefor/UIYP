export type AnchorBox = {
  top: number
  left: number
  width: number
  height: number
}

export type TooltipPlacement = {
  top: number
  left: number
  placement: 'bottom' | 'top'
}

const VIEWPORT_GAP = 8

/** Keep a popover inside the viewport, preferring the space below the trigger. */
export function placeTooltip(args: {
  anchor: AnchorBox
  popoverWidth: number
  popoverHeight: number
  viewportWidth: number
  viewportHeight: number
  gap?: number
}): TooltipPlacement {
  const gap = args.gap ?? 6
  const maxLeft = Math.max(VIEWPORT_GAP, args.viewportWidth - args.popoverWidth - VIEWPORT_GAP)
  const left = clamp(args.anchor.left, VIEWPORT_GAP, maxLeft)
  const below = args.anchor.top + args.anchor.height + gap
  const above = args.anchor.top - args.popoverHeight - gap
  const fitsBelow = below + args.popoverHeight <= args.viewportHeight - VIEWPORT_GAP
  const placement = fitsBelow || above < VIEWPORT_GAP ? 'bottom' : 'top'
  const unclampedTop = placement === 'bottom' ? below : above
  const maxTop = Math.max(VIEWPORT_GAP, args.viewportHeight - args.popoverHeight - VIEWPORT_GAP)
  return {
    top: clamp(unclampedTop, VIEWPORT_GAP, maxTop),
    left,
    placement,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}
