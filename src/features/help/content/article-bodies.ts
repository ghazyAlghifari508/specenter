import type { ArticleContentStatus } from '@/features/help/content/article-catalog'

export type ArticleIllustrationKey = 'ph-01' | 'ph-02' | 'ph-03'

export interface ArticleTableBlock {
  caption?: string
  headers: readonly string[]
  rows: ReadonlyArray<readonly string[]>
}

export interface ArticleSectionBlock {
  id: string
  heading: string
  tocLabel: string
  paragraphs?: readonly string[]
  bullets?: readonly string[]
  orderedItems?: readonly string[]
  illustration?: ArticleIllustrationKey
  callout?: string
  table?: ArticleTableBlock
}

export interface HelpArticleDocument {
  id: string
  status: ArticleContentStatus
  sections: readonly ArticleSectionBlock[]
}

const CREATE_FIRST_PROJECT_DOC: HelpArticleDocument = {
  id: 'create-your-first-project',
  status: 'source-backed',
  sections: [
    {
      id: 'describe-your-app-idea',
      heading: '1. Describe your app idea',
      tocLabel: 'Describe your app idea',
      paragraphs: [
        'Start a new project by describing the application you want to build in plain language. You do not need a technical brief — a clear sentence about what the software does is enough to begin.',
      ],
      bullets: [
        'Application purpose — the problem the software solves.',
        'Intended users — who will use it.',
        'Main functionality — core workflows such as expense tracking or budgeting.',
        'Relevant context — constraints, preferences, or scope boundaries.',
      ],
      illustration: 'ph-01',
    },
    {
      id: 'answer-discovery-questions',
      heading: '2. Answer discovery questions',
      tocLabel: 'Answer discovery questions',
      paragraphs: [
        'Next, Specenter asks a short set of non-technical discovery questions. These clarify your product purpose, target audience, main functionality, requirements, and project scope before any specifications are generated. Because your answers shape everything that follows, keep them specific.',
        'See [Answer discovery questions](/help/answer-discovery-questions) for guidance on writing useful answers.',
      ],
    },
    {
      id: 'choose-your-tech-stack',
      heading: '3. Choose your tech stack',
      tocLabel: 'Choose your tech stack',
      paragraphs: [
        'Specenter proposes a technology stack based on your project description and discovery answers. Review the suggestions and adjust them to match the stack you intend to ship. Your choices flow into the planning documents and the tasks generated later.',
        'See [Choose your project tech stack](/help/choose-your-project-tech-stack) for guidance.',
      ],
    },
    {
      id: 'review-the-feature-canvas',
      heading: '4. Review the Feature Canvas',
      tocLabel: 'Review the Feature Canvas',
      paragraphs: [
        'Specenter organizes your application into a hierarchy of modules, features, and subfeatures. In the Fintrack example, Accounts, Expenses, and Budgets each break down into concrete user actions. Review the tree, add anything that is missing, and remove items that are out of scope before you generate documents.',
      ],
      illustration: 'ph-02',
      callout: 'Review your Feature Canvas before generating the Spec.',
    },
    {
      id: 'generate-your-planning-artifacts',
      heading: '5. Generate your planning artifacts',
      tocLabel: 'Generate planning artifacts',
      paragraphs: [
        'When the Feature Canvas looks right, generate the planning documents and export them as Markdown context for your coding tools:',
      ],
      orderedItems: [
        'Product Specification — scope, user flows, and functional details.',
        'Acceptance Criteria — Given, When, Then scenarios linked to each feature.',
        'Implementation tasks — ordered tasks with dependencies in the Task Canvas.',
      ],
      illustration: 'ph-03',
    },
    {
      id: 'review-before-implement',
      heading: '6. Review before you implement',
      tocLabel: 'Review before you implement',
      paragraphs: [
        'Review the generated Spec, acceptance criteria, and task list before you start building or export anything. This is the best time to catch missing requirements or scope creep. Learn more about [the planning workflow](/help/how-the-planning-workflow-works) and [exporting your plan](/help/export-your-plan).',
      ],
    },
  ],
}

const PROVISIONAL_DOCUMENTS: Record<string, HelpArticleDocument> = {
  'connect-your-coding-agent': {
    id: 'connect-your-coding-agent',
    status: 'provisional',
    sections: [
      {
        id: 'install-the-cli',
        heading: '1. Install the Specenter CLI',
        tocLabel: 'Install the CLI',
        paragraphs: [
          'The Specenter CLI (@specenter/cli) lets a coding agent on your computer read accepted planning artifacts and update task progress for your projects. It requires Node.js 22 or newer and works on Windows, macOS, and Linux.',
          'The package is not published on npm yet. Build and install the local tarball from the Specenter repository: run `node scripts/build.mjs` and `npm pack` inside `packages/cli`, then run `npm install -g ./specenter-cli-0.1.0.tgz`. Check the installation with `specenter --version`.',
        ],
      },
      {
        id: 'authorize-the-cli',
        heading: '2. Authorize access',
        tocLabel: 'Authorize access',
        paragraphs: [
          'Run `specenter login`. The CLI prints a verification URL and a short code. Sign in to Specenter, open the device page, and approve the code. The CLI receives a revocable token bound to your account; it never inherits administrator privileges. Run `specenter logout` to revoke it.',
        ],
      },
      {
        id: 'bind-a-repository',
        heading: '3. Bind a repository',
        tocLabel: 'Bind a repository',
        paragraphs: [
          'Run `specenter init --project <project-id>` in your repository. It writes a non-secret `specenter.json` containing the project id, API URL, and API version after verifying the project belongs to your account. Run `specenter doctor` to check the runtime, credentials, binding, and API reachability.',
        ],
      },
      {
        id: 'retrieve-artifacts-and-tasks',
        heading: '4. Retrieve artifacts and work through tasks',
        tocLabel: 'Retrieve artifacts and tasks',
        paragraphs: [
          'Use `specenter spec get --json`, `specenter ac get --json`, `specenter design list --json`, and `specenter tasks list --json` to read canonical artifacts. Then run `specenter tasks next --json` to select the next dependency-eligible task.',
          'Mark the task In progress with `specenter tasks start <task-id>` before implementing. After implementing and verifying, submit the task with `specenter tasks review <task-id> --evidence "<summary>"` and mark it Done only when the completion policy is satisfied. If blocked, run `specenter tasks block <task-id> --reason "<reason>"`.',
        ],
      },
      {
        id: 'sync-and-recovery',
        heading: '5. Synchronization and recovery',
        tocLabel: 'Synchronization and recovery',
        paragraphs: [
          'Task updates appear in the Build Board and Map automatically while the workspace is open. Pass the plan and progress revisions you received from the CLI as --expected-plan-revision and --expected-progress-revision so stale work is rejected instead of overwriting newer progress.',
          'If the CLI reports a stale revision or a replaced task plan, run `specenter tasks next --json` again and re-check the task before continuing. Exit code 2 means you need to run `specenter login` again.',
        ],
      },
    ],
  },
  'how-the-planning-workflow-works': {
    id: 'how-the-planning-workflow-works',
    status: 'provisional',
    sections: [
      {
        id: 'what-specenter-plans',
        heading: '1. What Specenter plans',
        tocLabel: 'What Specenter plans',
        paragraphs: [
          'Specenter is designed for greenfield software planning: taking an early idea and turning it into structured planning documents you can hand to your team or to AI coding tools. It produces plans, not finished application code.',
        ],
      },
      {
        id: 'the-planning-flow',
        heading: '2. The planning flow',
        tocLabel: 'The planning flow',
        paragraphs: ['Every project follows the same flow, from idea to export:'],
        orderedItems: [
          'Describe the idea in plain language.',
          'Answer discovery questions to pin down users and scope.',
          'Confirm or adjust the technology stack.',
          'Organize modules, features, and subfeatures on the Feature Canvas.',
          'Generate the Spec, acceptance criteria, and ordered tasks.',
          'Review the results, then export them as Markdown.',
        ],
      },
      {
        id: 'how-documents-fit-together',
        heading: '3. How the documents fit together',
        tocLabel: 'How the documents fit together',
        paragraphs: [
          'The pieces reinforce each other. The Feature Canvas defines what you are building; the Spec explains the requirements in detail; acceptance criteria make those requirements verifiable; and the Task Canvas orders the work needed to implement them.',
        ],
      },
      {
        id: 'planning-vs-implementing',
        heading: '4. Planning vs. implementing',
        tocLabel: 'Planning vs. implementing',
        paragraphs: [
          'Planning and implementation are separate steps. Specenter helps you finish the planning stage and export Markdown you can use with your own coding tools. On Pro and Max, the Implement with AI Agent option can start work from that plan, but the external agent setup and any usage costs are yours. See [Export your plan](/help/export-your-plan).',
        ],
      },
    ],
  },
  'answer-discovery-questions': {
    id: 'answer-discovery-questions',
    status: 'provisional',
    sections: [
      {
        id: 'why-discovery-matters',
        heading: '1. Why discovery matters',
        tocLabel: 'Why discovery matters',
        paragraphs: [
          'Discovery turns a one-line idea into explicit, agreed boundaries before any document is written. It gives Specenter the context it needs to generate requirements that match what you actually intend to build.',
        ],
      },
      {
        id: 'what-discovery-asks-about',
        heading: '2. What discovery asks about',
        tocLabel: 'What discovery asks about',
        bullets: [
          'Purpose — what problem the software solves.',
          'Target audience — who will use it.',
          'Core workflows — the main things users do.',
          'Requirements and constraints — must-haves and limits.',
          'Scope — what is included now versus later.',
        ],
      },
      {
        id: 'write-useful-answers',
        heading: '3. Write useful answers',
        tocLabel: 'Write useful answers',
        paragraphs: [
          'Specific answers produce better requirements. Vague answers leave gaps that surface later as incomplete or generic planning documents. Here is how the same idea reads as a weak answer versus a useful one:',
        ],
        table: {
          caption: 'Weak vs. useful discovery answers',
          headers: ['Weak answer', 'Useful answer'],
          rows: [
            [
              'A finance app.',
              'Fintrack helps freelancers record income and expenses, set monthly budgets, and see spending summaries without linking a bank account.',
            ],
            [
              'Users can manage expenses.',
              'Authenticated users can add an expense with an amount, category, and date, and review their transaction history.',
            ],
          ],
        },
      },
      {
        id: 'set-project-boundaries',
        heading: '4. Set project boundaries',
        tocLabel: 'Set project boundaries',
        paragraphs: [
          'Define what is out of scope as clearly as what is in scope. Boundaries prevent the generated plan from quietly expanding into features you never asked for.',
        ],
      },
      {
        id: 'if-answers-are-vague',
        heading: '5. If your answers are vague',
        tocLabel: 'If your answers are vague',
        paragraphs: [
          'You are not locked in. You can refine your Discovery answers or ask for an AI revision later. Review the proposal before applying it, or export the plan as Markdown.',
        ],
      },
    ],
  },
  'choose-your-project-tech-stack': {
    id: 'choose-your-project-tech-stack',
    status: 'provisional',
    sections: [
      {
        id: 'why-stack-matters',
        heading: '1. Why the stack matters',
        tocLabel: 'Why the stack matters',
        paragraphs: [
          'Your technology choices appear in the planning documents and shape the implementation tasks Specenter generates. Choosing deliberately at this stage keeps the downstream plan aligned with how you will actually build.',
        ],
      },
      {
        id: 'consider-before-choosing',
        heading: '2. Consider before you choose',
        tocLabel: 'Consider before you choose',
        bullets: [
          'Application type — web, mobile, backend API, or a combination.',
          'Technical requirements — scale, real-time needs, and hosting constraints.',
          'Team experience — use languages and frameworks you know.',
          'Ecosystem — the libraries and tooling you plan to rely on.',
        ],
      },
      {
        id: 'review-suggested-technologies',
        heading: '3. Review suggested technologies',
        tocLabel: 'Review suggested technologies',
        paragraphs: [
          'Based on your description, Specenter suggests a stack. Treat it as a starting point: review it and change any choice before continuing. Not every technology is available in every selector, so pick from the options the interface offers.',
        ],
      },
      {
        id: 'use-familiar-alternatives',
        heading: '4. Use familiar alternatives',
        tocLabel: 'Use familiar alternatives',
        paragraphs: [
          'You are free to choose technologies you already know instead of the suggestion. There is no requirement to follow the default. What matters is that the final stack reflects how you intend to build.',
        ],
      },
      {
        id: 'example-fintrack',
        heading: '5. Example: Fintrack',
        tocLabel: 'Example: Fintrack',
        paragraphs: ['For illustration, Fintrack uses a common modern web stack:'],
        bullets: [
          'React — for the user interface.',
          'Fastify — for the backend server.',
          'PostgreSQL — for data storage.',
          'Tailwind CSS — for styling.',
        ],
        callout: 'These are example choices, not mandatory technologies for Specenter projects.',
      },
      {
        id: 'how-choices-flow-downstream',
        heading: '6. How choices flow downstream',
        tocLabel: 'How choices flow downstream',
        paragraphs: [
          'The stack you confirm is recorded in the Spec and carried into the implementation tasks, so the plan and the build stay consistent.',
        ],
      },
    ],
  },
  'organize-features': {
    id: 'organize-features',
    status: 'provisional',
    sections: [
      {
        id: 'module-and-feature-hierarchy',
        heading: '1. Modules, features, and subfeatures',
        tocLabel: 'Modules and features',
        paragraphs: [
          'The Feature Canvas structures your product as a tree: the root application contains modules; each module contains features; and a feature can contain subfeatures. This hierarchy keeps requirements, acceptance criteria, and tasks traceable back to a single source.',
        ],
      },
      {
        id: 'fintrack-example',
        heading: '2. A Fintrack example',
        tocLabel: 'A Fintrack example',
        paragraphs: [
          'In Fintrack, the top-level modules map directly to the product’s main areas:',
        ],
        bullets: [
          'Accounts — managing the user profile and account access.',
          'Expenses — recording and reviewing transactions.',
          'Budgets — setting limits and monitoring progress.',
        ],
      },
      {
        id: 'review-the-canvas',
        heading: '3. Review the canvas',
        tocLabel: 'Review the canvas',
        paragraphs: [
          'Walk the tree after generation. Look for missing requirements you intended to include, and remove anything that expands scope beyond what you need. You can manage nodes from the item menu:',
        ],
        bullets: [
          'Add a module, feature, or subfeature.',
          'Rename an item to match your terminology.',
          'Delete a branch to drop out-of-scope work.',
        ],
      },
      {
        id: 'avoid-unnecessary-scope',
        heading: '4. Avoid unnecessary scope',
        tocLabel: 'Avoid unnecessary scope',
        paragraphs: [
          'Every node you keep can become requirements and tasks. Keep the tree focused on what ships in your first version; you can always add more later.',
        ],
      },
    ],
  },
  'understand-your-prd': {
    id: 'understand-your-prd',
    status: 'provisional',
    sections: [
      {
        id: 'what-prd-is',
        heading: '1. What a Spec is',
        tocLabel: 'What a Spec is',
        paragraphs: [
          'The Product Specification (Spec) is the detailed specification for your product — often called a PRD in the wider industry. It captures what you are building and why, so contributors and coding agents share one source of truth.',
        ],
      },
      {
        id: 'prd-structure',
        heading: '2. How your Spec is organized',
        tocLabel: 'How your Spec is organized',
        paragraphs: [
          'A generated Spec is organized into numbered sections. Your document typically includes:',
        ],
        bullets: [
          'Product overview — what the product is and the problem it solves.',
          'Target users — who the product is for.',
          'Product goals — what the product should achieve.',
          'Functional requirements — grouped by module, such as accounts, transactions, and budgets.',
          'Business rules — constraints such as valid amounts and required fields.',
          'Non-functional requirements — responsiveness and reliability expectations.',
          'Technical stack — the chosen technologies.',
          'Scope boundaries — what is excluded from this version.',
        ],
      },
      {
        id: 'read-requirements-effectively',
        heading: '3. Read requirements effectively',
        tocLabel: 'Read requirements effectively',
        paragraphs: [
          'Clear requirements state exactly what should happen, for whom, and under which conditions. Ambiguous wording leaves room for misinterpretation during implementation:',
        ],
        table: {
          caption: 'Ambiguous vs. clear requirements',
          headers: ['Ambiguous', 'Clear'],
          rows: [
            [
              'Users can manage their budget.',
              'Users can create, edit, and delete monthly budget categories and view spending progress against each limit.',
            ],
            [
              'The app handles expenses.',
              'The app records an expense when the user submits a positive amount with a valid category and date.',
            ],
          ],
        },
      },
      {
        id: 'before-implementation',
        heading: '4. Before implementation',
        tocLabel: 'Before implementation',
        paragraphs: [
          'Review the requirements for unresolved details before implementing. If a requirement is unclear, request an AI revision in the Spec workspace and review the proposal before applying it. See [Revise requirements with AI](/help/revise-requirements-with-ai).',
        ],
      },
    ],
  },
  'write-acceptance-criteria': {
    id: 'write-acceptance-criteria',
    status: 'provisional',
    sections: [
      {
        id: 'why-acceptance-criteria-matter',
        heading: '1. Why acceptance criteria matter',
        tocLabel: 'Why acceptance criteria matter',
        paragraphs: [
          'Acceptance criteria turn a requirement into something you can test. Each criterion describes a behavior in a way that is unambiguous and verifiable, so everyone agrees when a feature is done.',
        ],
      },
      {
        id: 'given-when-then',
        heading: '2. Given / When / Then format',
        tocLabel: 'Given / When / Then format',
        paragraphs: ['Criteria follow a standard three-part structure:'],
        orderedItems: [
          '**Given** — the starting state or precondition.',
          '**When** — the action the user takes.',
          '**Then** — the expected outcome.',
        ],
      },
      {
        id: 'example-creating-expense',
        heading: '3. Example: creating an expense',
        tocLabel: 'Example: creating an expense',
        paragraphs: ['A positive scenario for Fintrack:'],
        bullets: [
          'Given a signed-in user with an active expense account,',
          'When they submit an expense with a valid amount, category, and date,',
          'Then the expense appears in their transaction history with the correct details.',
        ],
      },
      {
        id: 'example-invalid-amount',
        heading: '4. Example: invalid expense amount',
        tocLabel: 'Example: invalid expense amount',
        paragraphs: ['A failure scenario:'],
        bullets: [
          'Given a signed-in user recording an expense,',
          'When they submit a negative or zero amount,',
          'Then the submission is rejected with a validation error and no expense is stored.',
        ],
      },
      {
        id: 'edge-and-failure-cases',
        heading: '5. Edge and failure cases',
        tocLabel: 'Edge and failure cases',
        paragraphs: [
          'Cover the important failure paths as well as the happy path — for example, missing required fields, exceeding a budget limit, or saving while offline. These criteria protect against regressions during implementation.',
        ],
        callout: 'Write criteria for both what should happen and what must not happen.',
      },
      {
        id: 'criteria-relate-to-features',
        heading: '6. How criteria relate to features',
        tocLabel: 'How criteria relate to features',
        paragraphs: [
          'Each acceptance criterion is linked to a feature on the Feature Canvas. Reviewing criteria alongside features helps you confirm that every planned feature has verifiable behavior and that nothing important is left unspecified.',
        ],
      },
    ],
  },
  'work-with-task-dependencies': {
    id: 'work-with-task-dependencies',
    status: 'provisional',
    sections: [
      {
        id: 'what-dependencies-do',
        heading: '1. What dependencies do',
        tocLabel: 'What dependencies do',
        paragraphs: [
          'Dependencies define the order in which tasks must be implemented. A task that depends on another cannot be completed correctly until its prerequisite is in place. Mapping these relationships makes the plan buildable in a sensible sequence.',
        ],
      },
      {
        id: 'example-expense-feature',
        heading: '2. Example: an expense feature',
        tocLabel: 'Example: an expense feature',
        paragraphs: ['For Fintrack’s expense management, a typical chain looks like:'],
        orderedItems: [
          'Database schema — tables and relationships for storing expenses.',
          'Expense API — endpoints that read and write expense data.',
          'Expense management interface — the UI that uses the API.',
        ],
      },
      {
        id: 'prerequisites-and-parallel-work',
        heading: '3. Prerequisites and parallelizable work',
        tocLabel: 'Prerequisites and parallel work',
        paragraphs: [
          'Tasks that share no dependency chain can proceed in parallel, while dependent tasks wait for their prerequisites. Review the graph to confirm the order makes sense before implementation begins; fixing a wrong dependency early is far cheaper than reordering after coding.',
        ],
      },
      {
        id: 'review-before-implementation',
        heading: '4. Review before implementation',
        tocLabel: 'Review before implementation',
        paragraphs: [
          'Open the Task Canvas and inspect the dependency links. A task with missing prerequisites or an incorrect edge can block work, and exporting tasks requires a valid dependency graph.',
        ],
      },
    ],
  },
  'export-your-plan': {
    id: 'export-your-plan',
    status: 'provisional',
    sections: [
      {
        id: 'export-options',
        heading: '1. Export options',
        tocLabel: 'Export options',
        table: {
          caption: 'Export options at a glance',
          headers: ['Option', 'Available on', 'What you get'],
          rows: [
            [
              'Manual Markdown export',
              'All plans',
              'Markdown files you can commit to a repository or feed to coding tools.',
            ],
            [
              'Implement with AI Agent',
              'Pro and Max',
              'A guided handoff that uses your plan with a coding agent.',
            ],
          ],
        },
      },
      {
        id: 'what-gets-exported',
        heading: '2. What gets exported',
        tocLabel: 'What gets exported',
        paragraphs: [
          'You can export the planning artifacts you have generated:',
          'Depending on your selection, the export is delivered as individual files, one combined file, or a ZIP package.',
        ],
        bullets: [
          '`spec.md` — the Product Specification.',
          '`acceptance-criteria.md` — the acceptance criteria.',
          '`tasks.md` — the ordered implementation tasks.',
        ],
      },
      {
        id: 'files-and-folder-structure',
        heading: '3. Files and folder structure',
        tocLabel: 'Files and folder structure',
        paragraphs: [
          'Export filenames are built from your project name. For a project named Fintrack:',
        ],
        bullets: [
          'One artifact — `fintrack-spec.md`, `fintrack-acceptance-criteria.md`, or `fintrack-tasks.md`.',
          'Multiple artifacts as Markdown — a combined `fintrack-plan.md`.',
          'Multiple artifacts as a ZIP — `fintrack-plan.zip`, containing a `fintrack/` folder with `spec.md`, `acceptance-criteria.md`, and `tasks.md`.',
        ],
      },
      {
        id: 'use-with-coding-tools',
        heading: '4. Use exports with coding tools',
        tocLabel: 'Use exports with coding tools',
        paragraphs: [
          'Place the Markdown files in your repository and reference them when prompting your coding agent. Any tool that reads plain Markdown in a repository can use them — no plugin or account linking is required.',
        ],
      },
      {
        id: 'what-is-not-included',
        heading: '5. What is not included',
        tocLabel: 'What is not included',
        paragraphs: [
          'External coding-agent subscriptions and API credits are not part of any Specenter plan. You are responsible for your own agent setup and its usage costs.',
        ],
        callout: 'Exporting your plan does not consume AI credits.',
      },
    ],
  },
  'edit-specifications': {
    id: 'edit-specifications',
    status: 'provisional',
    sections: [
      {
        id: 'read-only-artifacts',
        heading: '1. Planning artifacts are read-only',
        tocLabel: 'Read-only artifacts',
        paragraphs: [
          'Feature Canvas, Spec, acceptance criteria, and implementation tasks are read-only in Specenter. Describe a requested change to the AI assistant so it can prepare a proposal for review.',
        ],
      },
      {
        id: 'request-a-change',
        heading: '2. Request an AI change',
        tocLabel: 'Request an AI change',
        paragraphs: [
          'Describe what should change and where it belongs. Select a feature or criterion when the workspace supports contextual requests. AI-assisted revisions are available on every plan within its usage allowance.',
        ],
      },
      {
        id: 'review-and-apply',
        heading: '3. Review and apply the proposal',
        tocLabel: 'Review and apply',
        paragraphs: [
          'Inspect the proposed changes, then choose Apply or Discard. You can send another instruction to refine a proposal instead of editing its preview. Applied revisions are saved to the artifact and its available version history.',
        ],
      },
      {
        id: 'related-artifacts',
        heading: '4. Related artifacts',
        tocLabel: 'Related artifacts',
        paragraphs: [
          'A revision can affect linked acceptance criteria or tasks. Review the related-artifact notice and request updates where needed; Specenter does not silently rewrite unrelated artifacts.',
        ],
      },
      {
        id: 'markdown-export',
        heading: '5. Markdown export',
        tocLabel: 'Markdown export',
        paragraphs: [
          'Export planning artifacts as Markdown. You can edit the exported files with your own tools. Reading, reviewing, or discarding a proposal and exporting do not consume AI usage. See [How AI credits work](/help/how-ai-usage-works).',
        ],
      },
    ],
  },
  'revise-requirements-with-ai': {
    id: 'revise-requirements-with-ai',
    status: 'provisional',
    sections: [
      {
        id: 'when-to-use-ai-revisions',
        heading: '1. When to use AI revisions',
        tocLabel: 'When to use AI revisions',
        paragraphs: [
          'AI revisions are useful when a change touches many parts of a plan, such as adding a new feature or altering a workflow. Describe the change and review the proposed update before it is applied.',
        ],
      },
      {
        id: 'write-focused-request',
        heading: '2. Write a focused request',
        tocLabel: 'Write a focused request',
        paragraphs: [
          'State the change clearly and include specifics such as where it applies and what should happen. For example:',
        ],
        callout:
          '"Add support for recurring expenses in Fintrack. Users should be able to mark an expense as recurring monthly and see it repeated in future budgets."',
      },
      {
        id: 'review-the-diff',
        heading: '3. Review the diff',
        tocLabel: 'Review the diff',
        paragraphs: [
          'Specenter proposes changes as a diff. Inspect the additions and removals, then apply the changes or discard them. Accepted revisions are recorded as a new version.',
        ],
        orderedItems: [
          'Review the proposed changes section by section.',
          'Apply the revision when it matches your intent.',
          'Discard and refine your request if something is off.',
        ],
      },
      {
        id: 'plan-eligibility',
        heading: '4. Plan eligibility',
        tocLabel: 'Plan eligibility',
        paragraphs: [
          'AI-assisted revisions are available on Free, Starter, Pro, and Max, subject to each plan’s AI usage allowance.',
        ],
      },
      {
        id: 'credit-usage',
        heading: '5. Credit usage',
        tocLabel: 'Credit usage',
        paragraphs: [
          'Requesting an AI revision consumes AI usage from your monthly allowance (or from purchased extra credits on Pro and Max). Reviewing, applying, or discarding a ready proposal does not use additional AI usage. See [How AI credits work](/help/how-ai-usage-works).',
        ],
      },
    ],
  },
  'review-document-versions': {
    id: 'review-document-versions',
    status: 'provisional',
    sections: [
      {
        id: 'what-version-history-captures',
        heading: '1. What version history captures',
        tocLabel: 'What version history captures',
        paragraphs: [
          'Accepted AI revisions create version snapshots of your documents. Version history lets you step back through earlier states and understand how the plan evolved.',
        ],
      },
      {
        id: 'review-earlier-version',
        heading: '2. Review an earlier version',
        tocLabel: 'Review an earlier version',
        paragraphs: [
          'Open the history panel, select a previous version, and review how the document looked at that point. The historical preview shows the earlier content alongside the current state.',
        ],
      },
      {
        id: 'restore-a-version',
        heading: '3. Restore a version',
        tocLabel: 'Restore a version',
        paragraphs: [
          'If a change went too far, you can restore an earlier version. Restoring returns the document to the selected snapshot, replacing the current version.',
        ],
        callout:
          'Restoring replaces the current version with the selected historical one. Export any content you want to keep before restoring.',
      },
      {
        id: 'editing-vs-accepting-revision',
        heading: '4. Proposals and versions',
        tocLabel: 'Proposals and versions',
        paragraphs: [
          'Review a proposal before applying it. Accepted AI revisions and restored versions are recorded in version history when that feature is available on your plan.',
        ],
      },
      {
        id: 'availability',
        heading: '5. Availability',
        tocLabel: 'Availability',
        paragraphs: [
          'Version history is a Pro and Max feature. It is not included on Free or Starter plans.',
        ],
      },
    ],
  },
  'how-ai-usage-works': {
    id: 'how-ai-usage-works',
    status: 'provisional',
    sections: [
      {
        id: 'what-ai-credits-are',
        heading: '1. What AI credits are',
        tocLabel: 'What AI credits are',
        paragraphs: [
          'AI credits are the unit that powers Specenter’s AI generation and revision features. They are included with every plan, including Starter.',
        ],
      },
      {
        id: 'monthly-allowances-and-resets',
        heading: '2. Monthly allowances and resets',
        tocLabel: 'Monthly allowances and resets',
        paragraphs: [
          'Plans include a monthly credit allowance that resets each month. Unused monthly credits do not roll over to the next cycle — including when you pay yearly.',
        ],
      },
      {
        id: 'what-consumes-credits',
        heading: '3. What consumes credits',
        tocLabel: 'What consumes credits',
        paragraphs: ['Credit-consuming operations include:'],
        bullets: [
          'Generating features and specifications on the Feature Canvas.',
          'Generating your Spec and acceptance criteria.',
          'Generating implementation tasks.',
          'Requesting AI-assisted revisions.',
        ],
      },
      {
        id: 'what-does-not-consume-credits',
        heading: '4. What does not consume credits',
        tocLabel: 'What does not consume credits',
        paragraphs: ['These actions stay free and never touch your credit balance:'],
        bullets: [
          'Viewing and reading your plans.',
          'Reviewing or discarding a ready proposal.',
          'Exporting your plan as Markdown.',
        ],
      },
      {
        id: 'when-credits-run-out',
        heading: '5. When credits run out',
        tocLabel: 'When credits run out',
        paragraphs: [
          'Running out of credits pauses AI generation and revisions. Existing artifacts remain readable and exportable. Wait for your allowance to reset, or on Pro and Max you can purchase extra credits.',
        ],
      },
      {
        id: 'extra-credits',
        heading: '6. Extra credits',
        tocLabel: 'Extra credits',
        paragraphs: [
          'Extra credit purchases are reserved for Pro and Max. Monthly credits are always consumed before purchased extra credits, and extra purchases do not automatically renew.',
        ],
      },
      {
        id: 'projects-vs-credits',
        heading: '7. Projects vs. credits',
        tocLabel: 'Projects vs. credits',
        paragraphs: [
          'Unlimited projects do not mean unlimited AI credits. Project limits and credit allowances are separate: your plan sets how many projects you can create, while credits are spent per AI operation.',
        ],
      },
    ],
  },
  'manage-your-subscription': {
    id: 'manage-your-subscription',
    status: 'provisional',
    sections: [
      {
        id: 'available-plans',
        heading: '1. Available plans',
        tocLabel: 'Available plans',
        table: {
          caption: 'Plans at a glance',
          headers: ['Plan', 'Monthly', 'Yearly', 'Projects', 'AI Agent', 'Extra credits'],
          rows: [
            ['Free', '$0', '$0', '1', 'No', 'No'],
            ['Starter', '$1', '$10', '3', 'No', 'No'],
            ['Pro', '$5', '$50', 'Unlimited', 'Yes', 'Yes'],
            ['Max', '$10', '$100', 'Unlimited', 'Yes', 'Yes'],
          ],
        },
      },
      {
        id: 'billing-cycles',
        heading: '2. Billing cycles',
        tocLabel: 'Billing cycles',
        paragraphs: [
          'Plans are billed monthly or yearly. Yearly billing costs the equivalent of ten monthly payments, so you save about two months per year.',
        ],
      },
      {
        id: 'project-limits',
        heading: '3. Project limits',
        tocLabel: 'Project limits',
        paragraphs: [
          'Your plan sets how many active projects you can have at once: 1 on Free, 3 on Starter, and unlimited on Pro and Max.',
        ],
      },
      {
        id: 'choosing-and-upgrading',
        heading: '4. Choosing and upgrading',
        tocLabel: 'Choosing and upgrading',
        bullets: [
          'Upgrade for more project slots, AI revisions, version history, or higher credit allowances.',
          'Pro and Max add the Implement with AI Agent option and extra credit purchases.',
          'Choose Max for high-volume planning with a higher monthly allowance.',
        ],
      },
      {
        id: 'managing-your-plan',
        heading: '5. Managing your plan',
        tocLabel: 'Managing your plan',
        paragraphs: [
          'Use the Plan & Billing area in your settings to review your current plan. Self-service checkout and cancellation controls may be limited in preview builds; contact support if you need help changing plans. See [Get help with billing](/help/get-help-with-billing).',
        ],
      },
    ],
  },
  'get-help-with-billing': {
    id: 'get-help-with-billing',
    status: 'provisional',
    sections: [
      {
        id: 'where-to-get-billing-help',
        heading: '1. Where to get billing help',
        tocLabel: 'Where to get billing help',
        paragraphs: [
          'Use the Contact page to reach the support team about billing questions. Including a little context helps us help you faster.',
        ],
      },
      {
        id: 'what-to-include',
        heading: '2. What to include',
        tocLabel: 'What to include',
        bullets: [
          'The email address on your account.',
          'Your current plan and billing cycle.',
          'A description of the issue and when it started.',
          'Any error messages you saw — screenshots help.',
        ],
      },
      {
        id: 'what-not-to-share',
        heading: '3. What not to share',
        tocLabel: 'What not to share',
        callout:
          'Never share passwords, full payment-card numbers, or other sensitive account secrets. We will never ask for them.',
      },
      {
        id: 'what-to-expect',
        heading: '4. What to expect',
        tocLabel: 'What to expect',
        paragraphs: [
          'Support will investigate the reported issue using the details you provide. We cannot publish specific response times or refund guarantees, so feel free to ask for a status update if you have not heard back.',
        ],
      },
    ],
  },
  'manage-your-saved-projects': {
    id: 'manage-your-saved-projects',
    status: 'provisional',
    sections: [
      {
        id: 'about-project-library',
        heading: '1. About the Project Library',
        tocLabel: 'About the Project Library',
        paragraphs: [
          'Your Project Library lists every project you have created. It is where you open, organize, and remove projects across your workspace.',
        ],
      },
      {
        id: 'find-a-project',
        heading: '2. Find a project',
        tocLabel: 'Find a project',
        paragraphs: [
          'Use the search box to filter by project name, or sort by last modified, recently created, or name order.',
        ],
      },
      {
        id: 'organize-projects',
        heading: '3. Organize projects',
        tocLabel: 'Organize projects',
        bullets: [
          'Open a project to continue planning.',
          'Rename a project from its action menu.',
          'Archive a project to declutter the active library — you can restore it at any time.',
          'Delete a project permanently when you no longer need it.',
        ],
      },
      {
        id: 'active-and-archived-views',
        heading: '4. Active and archived views',
        tocLabel: 'Active and archived views',
        paragraphs: [
          'The library separates active projects from archived ones. Archiving does not delete your work; it moves it out of the active list until you restore it. See [Archive a project](/help/archive-a-project).',
        ],
      },
      {
        id: 'project-limits',
        heading: '5. Project limits',
        tocLabel: 'Project limits',
        paragraphs: [
          'Your plan sets how many active projects you can hold at once: 1 on Free, 3 on Starter, and unlimited on Pro and Max.',
        ],
      },
    ],
  },
  'get-help-with-account-access': {
    id: 'get-help-with-account-access',
    status: 'provisional',
    sections: [
      {
        id: 'supported-sign-in-methods',
        heading: '1. Supported sign-in methods',
        tocLabel: 'Supported sign-in methods',
        paragraphs: [
          'You sign in to Specenter with a Google or GitHub account; there is no email-and-password registration. Use **Continue with Google** or **Continue with GitHub** on the sign-in screen.',
        ],
      },
      {
        id: 'common-issues-fixes',
        heading: '2. Common issues and fixes',
        tocLabel: 'Common issues and fixes',
        bullets: [
          'Provider declined the sign-in — check that you approved the requested permissions for that account.',
          'Wrong account signed in — sign out, then sign in with the Google or GitHub account tied to your Specenter data.',
          'Session expired — you may be asked to sign in again; your projects remain saved.',
        ],
      },
      {
        id: 'if-locked-out',
        heading: '3. If you are locked out',
        tocLabel: 'If you are locked out',
        paragraphs: [
          'Specenter does not offer password reset or account recovery because passwords are not used. Sign in with the same provider account you used originally. If you still cannot get in, contact support with the email address on your account.',
        ],
      },
    ],
  },
  'archive-a-project': {
    id: 'archive-a-project',
    status: 'provisional',
    sections: [
      {
        id: 'what-archiving-does',
        heading: '1. What archiving does',
        tocLabel: 'What archiving does',
        paragraphs: [
          'Archiving moves a project out of your active library so it no longer clutters the main view. Your planning data is preserved and can be restored at any time.',
        ],
      },
      {
        id: 'archive-a-project',
        heading: '2. Archive a project',
        tocLabel: 'Archive a project',
        paragraphs: [
          'Open the project’s action menu and choose **Archive**. The project disappears from the active list and appears under Archived.',
        ],
      },
      {
        id: 'view-archived-projects',
        heading: '3. View archived projects',
        tocLabel: 'View archived projects',
        paragraphs: [
          'Switch to the Archived view in the Project Library to see your archived projects.',
        ],
      },
      {
        id: 'restore-archived-project',
        heading: '4. Restore an archived project',
        tocLabel: 'Restore an archived project',
        paragraphs: [
          'To bring a project back, open its action menu in the Archived view and choose **Restore**. It returns to your active library.',
        ],
      },
      {
        id: 'alternatives',
        heading: '5. Alternatives',
        tocLabel: 'Alternatives',
        paragraphs: [
          'If you want to permanently remove a project and its planning data, use Delete instead of Archive. Deleting cannot be undone.',
        ],
      },
    ],
  },
}

export function getHelpArticleDocument(articleId: string): HelpArticleDocument {
  if (articleId === CREATE_FIRST_PROJECT_DOC.id) {
    return CREATE_FIRST_PROJECT_DOC
  }
  if (articleId in PROVISIONAL_DOCUMENTS) {
    return PROVISIONAL_DOCUMENTS[articleId]!
  }
  return {
    id: articleId,
    status: 'unavailable',
    sections: [
      {
        id: 'content-unavailable',
        heading: 'Documentation unavailable',
        tocLabel: 'Documentation unavailable',
        paragraphs: ['This guide is not yet available in the current prototype.'],
      },
    ],
  }
}
