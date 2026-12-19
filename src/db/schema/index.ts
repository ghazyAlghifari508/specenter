/**
 * Schema registry for Drizzle ORM.
 *
 * Business entity schemas are added by their owning implementation phase:
 *   P03 — Better Auth managed tables (via Better Auth Drizzle adapter)
 *   P04 — Project management tables
 *   P05 — Discovery and Tech Stack tables
 *   P06 — AI execution tables (foundation tables)
 *   P07 — Feature Canvas and Wireframe tables
 *   P08 — PRD and AC tables
 *   P09 — Design artifact tables
 *   P10 — Build/Task tables
 *   P12 — Billing and subscription tables
 *   P13 — Admin support tables
 *
 * During P02 the schema is intentionally empty. Drizzle Kit v0.31.x
 * supports generating migrations from an empty schema entry point
 * (producing an empty migration directory). This is valid: P02
 * establishes the tooling and workflow, not business entities.
 */
// Module marker: required so TypeScript treats this file as a module
// when the schema registry is empty. Drizzle accepts an empty schema
// object — it simply means no tables are registered yet.
export {}
