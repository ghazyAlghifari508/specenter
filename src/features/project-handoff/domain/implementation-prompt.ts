export function buildImplementationPrompt(projectName: string): string {
  const name = projectName.trim() || 'this project'
  return [
    `Implement the ${name} project using its approved Specenter planning artifacts.`,
    '',
    'Retrieve the current Spec, acceptance criteria, and structured implementation tasks through the configured Specenter CLI, if available. Otherwise, use the exported planning files provided with this instruction.',
    '',
    'Read and understand the project requirements, selected technology stack, scope boundaries, and task dependencies before beginning implementation.',
    '',
    'Inspect the existing implementation and task statuses. Avoid repeating completed work unnecessarily. Follow a valid dependency-respecting implementation order and confirm required prerequisites before starting each task.',
    '',
    'Verify the relevant acceptance criteria using checks appropriate to the task. Do not mark a task done if its required verification has failed or remains incomplete.',
    '',
    'Synchronize task progress through the configured CLI when available. Otherwise, report status updates using the stable task identifiers for manual tracking.',
  ].join('\n')
}
