export function buildImplementationPrompt(projectName: string): string {
  const name = projectName.trim() || 'this project'
  return [
    `Implement the ${name} project using its approved Specenter planning artifacts.`,
    '',
    'Retrieve the current PRD, acceptance criteria, and structured implementation tasks through the configured Specenter CLI, if available. Otherwise, use the exported planning files provided with this instruction.',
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

export function buildCliSetupInstructions(projectName: string): string {
  const name = projectName.trim() || 'this project'
  return [
    `Set up Specenter CLI for ${name}.`,
    '',
    '1. Open Specenter CLI in your local coding workspace.',
    '2. Authenticate your Specenter account through the CLI setup flow.',
    `3. Connect the local folder for ${name} to this Specenter project.`,
    '4. Retrieve the PRD, Acceptance Criteria, and Tasks for the project.',
    '',
    'The local coding agent should use those planning artifacts as the implementation specification. Keep task progress synchronized through the CLI when the integration is available.',
    '',
    'Prototype note: actual CLI installation, authentication, folder access, and synchronization are not available in this frontend build. No local workspace is connected by these instructions.',
  ].join('\n')
}

export function projectPromptPreview(prompt: string, maxCharacters = 420): string {
  const normalized = prompt.trim()
  if (normalized.length <= maxCharacters) {
    return normalized
  }
  return `${normalized
    .slice(0, maxCharacters)
    .replace(/\s+\S*$/, '')
    .trimEnd()}...`
}
