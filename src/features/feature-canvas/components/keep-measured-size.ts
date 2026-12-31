import type { Node, ReactFlowInstance } from '@xyflow/react'

/**
 * React Flow forgets a replaced node's handle positions unless the new object
 * says how big the node is, and every connector on it vanishes until the next
 * measurement. Canvases whose nodes are derived from data must pass it on.
 */
export function keepMeasuredSize(
  node: Node,
  reactFlow: Pick<ReactFlowInstance, 'getInternalNode'>,
): Node {
  const measured = reactFlow.getInternalNode(node.id)?.measured
  return measured?.width && measured.height ? { ...node, measured } : node
}
