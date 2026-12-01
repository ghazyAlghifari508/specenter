/**
 * Fixed design-space geometry for the feature and task canvas miniatures.
 * Every preview is drawn in these world units and scaled to the card width, so
 * cable endpoints stay anchored to their nodes during camera moves.
 */
export const CANVAS_WORLD_WIDTH = 472

export const FEATURE_COLUMNS = [12, 166, 320] as const
export const FEATURE_COLUMN_WIDTH = 140

export const ROOT_BOX = { x: 146, y: 10, width: 180, height: 44 } as const
export const ROOT_HANDLE = { x: CANVAS_WORLD_WIDTH / 2, y: ROOT_BOX.y + ROOT_BOX.height } as const

export const FEATURE_ROW_Y = 96
export const FEATURE_NODE_HEIGHT = 44
export const FEATURE_HANDLE_Y = FEATURE_ROW_Y + FEATURE_NODE_HEIGHT

export const SUBFEATURE_Y = 174
export const SUBFEATURE_ROW_HEIGHT = 22
export const SUBFEATURE_ROW_GAP = 3
/** Distance from a container top to its first row: top padding, header, header gap. */
export const SUBFEATURE_HEADER_HEIGHT = 23

export const TASK_ROW_Y = 286
export const TASK_ROW_HEIGHT = 20
export const TASK_ROW_GAP = 2

export const FEATURE_CANVAS_WORLD = { width: CANVAS_WORLD_WIDTH, height: 300 } as const
export const TASK_CANVAS_WORLD = { width: CANVAS_WORLD_WIDTH, height: 434 } as const

export function featureColumnX(index: number): number {
  return FEATURE_COLUMNS[Math.min(Math.max(index, 0), FEATURE_COLUMNS.length - 1)] ?? 12
}

export function featureCenterX(index: number): number {
  return featureColumnX(index) + FEATURE_COLUMN_WIDTH / 2
}

/** Grouped subfeature containers hold exactly three illustrative rows. */
export function subfeatureContainerHeight(rowCount: number): number {
  return (
    SUBFEATURE_HEADER_HEIGHT +
    rowCount * SUBFEATURE_ROW_HEIGHT +
    Math.max(rowCount - 1, 0) * SUBFEATURE_ROW_GAP +
    6
  )
}

/** Task containers grow with their task count, like the real canvas does. */
export function taskContainerHeight(rowCount: number): number {
  return (
    SUBFEATURE_HEADER_HEIGHT +
    rowCount * TASK_ROW_HEIGHT +
    Math.max(rowCount - 1, 0) * TASK_ROW_GAP +
    6
  )
}

export function subfeatureRowCenterY(index: number): number {
  return (
    SUBFEATURE_Y +
    SUBFEATURE_HEADER_HEIGHT +
    index * (SUBFEATURE_ROW_HEIGHT + SUBFEATURE_ROW_GAP) +
    SUBFEATURE_ROW_HEIGHT / 2
  )
}

export function taskRowCenterY(index: number): number {
  return (
    TASK_ROW_Y +
    SUBFEATURE_HEADER_HEIGHT +
    index * (TASK_ROW_HEIGHT + TASK_ROW_GAP) +
    TASK_ROW_HEIGHT / 2
  )
}

export function subfeatureContainerBottom(rowCount: number): number {
  return SUBFEATURE_Y + subfeatureContainerHeight(rowCount)
}

export const TASK_CONTAINER_HEIGHT = taskContainerHeight(5)
