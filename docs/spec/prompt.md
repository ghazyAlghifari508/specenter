# FINAL — Specenter Global Dark Mode Design

## 1. Objective

Buat versi dark mode yang lengkap, berkualitas tinggi, dan editable untuk seluruh existing UI/UX design Specenter menggunakan FigCraft MCP.

Dark mode harus menjadi second theme dari existing Specenter design system, bukan independent redesign yang memiliki visual identity, layout, atau functionality berbeda.

WAJIB mencakup seluruh desain pada:

- `public.figcraft`
- `user.figcraft`
- `admin.figcraft`

Pertahankan seluruh existing light mode artboards.

Jangan menimpa, menghapus, atau menggantikan approved light mode designs.

Dark mode harus terlihat seperti produk yang sejak awal dirancang untuk mendukung dua tema, bukan hasil automatic color inversion atau sekadar mengganti background putih dengan warna hitam.

---

# 2. Local project references

Project root:

`C:\Coding\Web Development\saas\specenter`

Design reference directory:

`C:\Coding\Web Development\saas\specenter\docs\design`

Baca dan pahami:

- DESIGN.md.
- Relevant scraped Relume HTML.
- Existing shared design tokens.
- Existing typography system.
- Existing component library.
- Seluruh approved light mode artboards.
- Hasil global semantic color dan anti-slop cleanup sebelumnya.

Gunakan actual existing designs sebagai primary source of truth.

Jangan membuat ulang desain berdasarkan asumsi atau hanya berdasarkan prompt P01–P18 apabila actual artboards sudah memiliki approved refinements yang lebih baru.

Latest approved design files memiliki prioritas terhadap outdated visual examples.

---

# 3. Mandatory preliminary inspection

Sebelum membuat dark mode, buka dan inspect ketiga FigCraft files secara menyeluruh.

Inventarisasi:

- Seluruh pages.
- Primary artboards.
- Desktop layouts.
- Tablet layouts.
- Mobile layouts.
- Reusable components.
- Component variants.
- Dropdown menus.
- Popovers.
- Tooltips.
- Dialogs.
- Overlays.
- Form states.
- Empty states.
- Loading states.
- Error states.
- Success states.
- Warning states.
- Canvas states.
- Selected states.
- Disabled states.
- Detached instances.
- Custom illustrations.
- Brand assets.
- Embedded product previews.

Identifikasi shared components yang digunakan lintas artboards dan lintas file.

Jangan langsung melakukan mass color replacement sebelum memahami visual hierarchy dan semantic purpose masing-masing element.

Jika masih terdapat repetitive colored cards, status dots, atau problematic styling dari desain sebelumnya, lakukan targeted cleanup sesuai existing global anti-slop requirements.

Jangan membawa visual defects dari light mode ke dark mode.

---

# 4. Dark mode visual direction

Gunakan premium neutral charcoal design.

Dark mode Specenter harus memiliki karakter:

- Clean.
- Professional.
- Developer-oriented.
- Restrained.
- Neutral.
- Readable.
- Consistent.
- Comfortable untuk penggunaan workspace dalam durasi panjang.

Pertahankan identitas visual Relume-inspired Specenter dengan typography Geist Variable dan primary accent #00B8ED.

Gunakan visual references dari professional dark interfaces seperti Linear dan Vercel untuk memahami surface hierarchy, information density, dan restrained color usage.

Jangan menyalin competitor secara literal.

## Dilarang menggunakan

- Dark navy sebagai warna dominan seluruh aplikasi.
- Purple-tinted backgrounds.
- Excessive blue undertones.
- Pure black pada seluruh surfaces.
- Neon cyan glow.
- Cyberpunk styling.
- Glassmorphism.
- Blurred backgrounds tanpa functional purpose.
- Random gradients.
- Colored shadows.
- Excessive transparency.
- Thick borders.
- Excessive rounded corners.
- Generic dark dashboard templates.
- Repetitive gray cards tanpa meaningful hierarchy.

Dark mode bukan berarti futuristic interface.

Pertahankan visual maturity dari existing Specenter light mode.

---

# 5. Global theme tokens

Buat shared semantic theme tokens yang mendukung Light dan Dark.

Jika FigCraft mendukung variables, modes, atau equivalent theme bindings, gunakan capability tersebut.

Jangan hardcode seluruh warna pada individual layers apabila shared token binding tersedia.

Gunakan proposed palette berikut sebagai starting point.

| Semantic token | Light | Dark |
|---|---|---|
| Background / Page | #F1F0EE | #141414 |
| Background / Sidebar | Existing token | #191919 |
| Surface / Default | #FFFFFF | #1C1C1C |
| Surface / Elevated | Existing token | #242424 |
| Surface / Subtle | Existing token | #202020 |
| Surface / Hover | Existing token | #262626 |
| Surface / Selected | Existing token | #292929 |
| Input / Background | Existing token | #1C1C1C |
| Border / Default | Existing token | #333333 |
| Border / Subtle | Existing token | #2B2B2B |
| Border / Strong | Existing token | #484848 |
| Text / Primary | #161616 | #F0F0ED |
| Text / Secondary | #5C5C5C | #AAAAA6 |
| Text / Muted | Existing token | #858581 |
| Accent / Primary | #00B8ED | #00B8ED |
| Accent / On Primary | #161616 | #141414 |
| Focus / Ring | Existing token | #00B8ED |

Dark palette merupakan design recommendation, bukan alasan untuk mengabaikan actual contrast requirements.

Sesuaikan individual token values apabila diperlukan untuk readability, accessibility, atau consistent surface hierarchy.

Jangan mengubah approved light mode token values secara sepihak.

## Semantic foreground colors

Gunakan restrained semantic colors.

Suggested dark values:

| Purpose | Suggested foreground |
|---|---|
| Success | #87B69A |
| Warning | #D6B17A |
| Error | #E18B83 |
| Information | Neutral secondary text |
| Destructive action | #E18B83 |

Semantic colors hanya digunakan pada minimum necessary elements.

Jangan membuat semantic-colored card system yang mengulang permasalahan sebelumnya.

---

# 6. Surface hierarchy

Dark mode harus mempunyai clear visual depth tanpa bergantung pada heavy shadows atau excessive borders.

Target hierarchy:

    Page background           #141414
        Sidebar               #191919
        Main content surface  #1C1C1C
            Elevated surface  #242424

Gunakan subtle luminance differences untuk membedakan structural regions.

Contoh:

- Main application background lebih gelap dari active content surface.
- Sidebar dapat memiliki sedikit perbedaan luminance dari main content.
- Dropdown dan dialogs menggunakan elevated surfaces.
- Input fields tetap dapat dibedakan dari surrounding content.
- Selected row mempunyai restrained background difference.
- Hover state terlihat tanpa menggunakan saturated blue surface.

Jangan membuat setiap region menjadi floating card.

Jika existing light mode menggunakan continuous content, pertahankan continuous content pada dark mode.

Jangan menambahkan border pada seluruh element hanya karena background berubah menjadi gelap.

---

# 7. Neutral-first semantic styling — Mandatory

Pertahankan global anti-slop requirements yang sudah ditetapkan.

Dilarang menghidupkan kembali pola:

- Green-tinted background + green border + green heading.
- Red-tinted background + red border + red heading.
- Amber-tinted background + amber border + amber heading.
- Blue-tinted background + blue border + blue heading.

Larangan berlaku juga apabila menggunakan opacity rendah atau dark translucent background.

## Success feedback

Gunakan neutral surface.

    [Check icon] Profile updated

Optional success icon dapat menggunakan restrained semantic foreground.

Heading tetap menggunakan primary text.

## Error feedback

Gunakan contextual error text atau neutral notification surface.

    [Alert icon] Couldn't generate PRD
                 Your existing document hasn't changed.

    [ Try again ]

Error icon dapat menggunakan restrained error color.

Jangan menggunakan giant red-black alert card.

## Warning feedback

Gunakan neutral callout apabila container memang diperlukan.

    [Warning icon] Monthly usage limit reached
                   Your allowance resets on December 15.

    [ Compare plans ]

Jangan menggunakan brown-tinted background dan orange border sebagai default treatment.

## Information

Gunakan plain supporting text apabila sudah cukup.

Tidak perlu blue-tinted container hanya untuk menyampaikan informasi tambahan.

## Form validation

Gunakan restrained error border pada affected input dan relevant inline validation message.

Functional error borders diperbolehkan.

Jangan membuat seluruh surrounding form menjadi colored error container.

---

# 8. ZERO DOTS — Preserve global requirement

Dark mode tidak boleh memperkenalkan kembali:

- Status dots.
- Decorative dots.
- Metadata dot separators.
- Online/offline dots.
- Notification dots.
- Three-dot menus.
- Three-dot loading animations.
- Decorative dotted chart markers.
- Decorative dotted page backgrounds.

Gunakan explicit status labels, meaningful actions, contextual dropdowns, dan functional loading indicators.

Functional canvas grids, graph connection handles, legitimate punctuation, technical identifiers, dan actual brand logo details tetap diperbolehkan.

Jangan menghapus functional graph elements dengan alasan ZERO DOTS.

---

# 9. Theme switching experience

Tambahkan consistent theme-switching experience untuk public website, user application, dan admin application.

Jangan membuat separate Appearance Settings page hanya untuk satu theme preference.

## 9.1. Theme switching behavior

Recommended theme preferences:

- Light.
- Dark.
- System.

System mengikuti operating system preference.

Jika actual product requirement menggunakan binary Light/Dark toggle, pertahankan simpler binary behavior.

Jangan membuat theme selector yang menawarkan unsupported themes seperti Midnight, AMOLED, Dim, atau custom color palettes.

## 9.2. Public website

Gunakan compact theme switcher pada existing public navigation.

Jangan menambah navbar baru.

Gunakan:

- Moon icon untuk dark mode action.
- Sun icon untuk light mode action.
- Monitor icon hanya jika System preference tersedia.

Moon icon harus berbentuk crescent moon yang clean dan konsisten dengan existing icon library.

Jangan menggunakan giant theme toggle.

Jangan mengganggu existing navigation hierarchy dan primary CTA.

## 9.3. User application

Tempatkan theme preference pada existing account dropdown atau existing global chrome, pilih satu consistent primary location.

Recommended account dropdown:

    Account settings
    Plan & billing
    Appearance                 System >
    Help center
    ───────────────────────────────────
    Log out

Appearance membuka compact submenu:

    Light
    Dark
    System

Gunakan checkmark untuk selected preference.

Jangan menggunakan selection dots.

Jangan menambahkan separate Appearance destination pada Settings sidebar.

Account Settings tetap memiliki:

    Account
    Plan & billing

## 9.4. Admin application

Reuse equivalent theme preference pada administrator account dropdown.

Jangan membuat Admin Settings page tambahan.

Theme switching tidak boleh mengubah account role, subscription, filter state, atau current admin resource.

## 9.5. Workspace behavior

Perubahan theme tidak boleh menghilangkan:

- Current project.
- Current document.
- Canvas viewport.
- Selected node.
- Unsaved edits.
- AI assistant conversation.
- Current tab.
- Pagination state.
- Search filters.
- Open detail context.

Theme switching merupakan presentation preference, bukan application reset.

## 9.6. Theme persistence

Document intended implementation behavior:

- Theme preference persisted across page navigation.
- Theme preference restored pada subsequent visits.
- System mode mengikuti system preference changes.
- Theme diterapkan sejak initial application rendering.
- Avoid flash of incorrect theme.

Gunakan existing architecture ketika nanti diimplementasikan.

Jangan mengklaim persistence sudah berfungsi hanya karena theme-switching prototype tersedia.

---

# 10. Public website — Complete dark mode coverage

Buat dark mode untuk seluruh existing public.figcraft designs.

Termasuk:

- Landing page.
- Hero composer.
- Product video preview.
- Feature showcases.
- Product workflow visualization.
- AI editing showcase.
- Coding ecosystem.
- Technology logos.
- Pricing section.
- Dedicated Pricing page.
- FAQ.
- Closing CTA.
- Footer.
- Public navbar.
- Product dropdown.
- Resources dropdown.
- Help Center.
- Help article.
- Changelog.
- Contact.
- Privacy Policy.
- Terms.
- Refund Policy.
- 404 page.
- Seluruh public responsive variants.

## 10.1. Landing page

Pertahankan approved landing page structure dan composition.

Jangan menambahkan:

- Glowing hero backgrounds.
- Gradient headlines.
- Neon illustrations.
- Decorative light rays.
- Additional cards.
- New marketing sections.

Primary hero composer harus mempunyai visible input boundary dan clear action hierarchy.

## 10.2. Product showcases

Ini merupakan critical requirement.

Seluruh embedded product UI previews pada public website harus mempunyai dark mode yang sesuai.

Jangan hanya mengubah surrounding marketing page menjadi dark sementara product previews masih menggunakan light mode screenshots.

Update relevant previews:

- Feature Canvas.
- PRD Workspace.
- Acceptance Criteria.
- Task Canvas.
- Kanban.
- AI editing.
- Tech Stack.

Gunakan actual dark variants dari user.figcraft sebagai reference.

Jika asset merupakan actual video atau media yang tidak dapat diubah, pertahankan original media dan gunakan neutral surrounding treatment.

Jangan melakukan image inversion terhadap video atau screenshot.

## 10.3. Pricing

Reuse actual existing pricing components.

Pertahankan:

- Plan names.
- Prices.
- Monthly usage information.
- Included features.
- Recommended plan hierarchy.
- CTA behavior.
- Pricing comparison.

Jangan membuat recommended plan menjadi giant glowing cyan card.

Gunakan restrained accent pada relevant CTA, heading detail, atau subtle outline jika diperlukan oleh existing approved pricing treatment.

Jangan menggunakan cyan-tinted card background, cyan border, dan cyan text secara berlebihan.

## 10.4. Legal and Help pages

Prioritaskan reading comfort.

Gunakan high-contrast document text.

Table of contents, article navigation, active links, inline code, dan code blocks harus mempunyai consistent dark treatment.

Jangan menggunakan muted text color untuk seluruh long-form document.

---

# 11. Authentication and onboarding

Buat dark variants untuk seluruh authentication dan onboarding screens pada actual existing files.

Pertahankan approved composition dari P06 dan P07.

## Authentication

- Login.
- Register.
- Google OAuth button.
- GitHub OAuth button.
- Provider loading states.
- Authentication errors.
- Session expiration.
- Access recovery.

Pertahankan architectural boundary lines dan approved authentication layout.

Jangan menambahkan floating gradient login card atau decorative illustration baru.

Gunakan actual provider logos.

GitHub logo harus mempunyai appropriate dark-background variant.

Google logo mempertahankan official brand colors.

Jangan melakukan automatic color inversion terhadap brand logos.

## Onboarding

Pertahankan:

- Existing centered layout.
- Progress indicator.
- Role selection.
- Experience selection.
- Coding workflow.
- Product preferences.
- Back, Continue, Skip, dan Get started.

Selected option harus dapat dibedakan melalui functional outline, background difference, checkmark, atau appropriate existing selection treatment.

Jangan menggunakan satu giant cyan background pada setiap selected option.

---

# 12. Dashboard and Project Library

Buat dark variants untuk:

- Default dashboard.
- Project Library.
- Archived projects.
- Project search.
- Sorting.
- Project cards.
- Empty library.
- No search results.
- Project menus.
- Rename project.
- Archive confirmation.
- Delete confirmation.
- Account dropdown.
- Loading dan error states.

## Project cards

Pertahankan existing project preview composition.

Preview PRD, Acceptance Criteria, dan Task Canvas harus menggunakan dark-themed internal previews.

Jangan menggunakan light screenshot sebagai permanent white block di dalam dark project card apabila editable preview tersedia.

Gunakan appropriate neutral surface separation.

Jangan membuat seluruh project cards menggunakan cyan-tinted backgrounds.

## Sidebar

Gunakan neutral dark sidebar.

Active navigation menggunakan restrained selected surface.

Primary Create project button mempertahankan accent #00B8ED.

Jangan memberikan saturated accent kepada seluruh navigation items.

---

# 13. Idea Composer and Discovery

Buat dark variants untuk:

- Idea composer.
- Suggestion shortcuts.
- Idea analysis.
- Discovery questions.
- Single-select questions.
- Multiple-select questions.
- Free-text input.
- Additional feature input.
- Discovery review.
- Generation loading.
- Error dan retry.
- Draft recovery.

Input boundaries harus terlihat jelas.

Question selection states harus dapat dibedakan tanpa excessive color.

Pertahankan existing custom illustrations, tetapi sesuaikan dark-specific outlines atau contrast jika diperlukan.

Jangan melakukan automatic recoloring yang mengubah illustration identity.

---

# 14. Tech Stack Selection

Buat dark mode untuk:

- Recommended tech stack.
- Technology cards.
- Technology selection dialog.
- Comparison states.
- Custom technology input.
- Compatibility warnings.
- Compatibility checks.
- Manual selection.
- Generation states.

Gunakan actual technology logos.

Logo dengan dark-only mark harus mempunyai approved light-mark variant jika tersedia.

Jika logo membutuhkan neutral backing surface untuk visibility, gunakan backing surface yang proporsional.

Jangan mengubah logo menjadi cyan.

Jangan memberikan card hijau pada recommended technologies dan card merah pada incompatible technologies.

Compatibility issues dapat menggunakan neutral contextual warning dengan restrained semantic icon atau relevant error text.

---

# 15. Feature Canvas — Critical dark mode requirements

Canvas membutuhkan dedicated dark treatment.

Jangan menggunakan dark theme yang membuat nodes, connections, atau selection boundaries sulit dibedakan.

## 15.1. Canvas background

Recommended:

- Canvas background: #151515.
- Functional grid: #292929 atau equivalent low-contrast grid.
- Unselected nodes: #202020.
- Node borders: #393939.
- Selected node border: #00B8ED.
- Default connection lines: #626262 atau adjusted readable neutral.

Gunakan grid contrast yang cukup untuk spatial orientation tanpa menghasilkan visual noise.

## 15.2. Node hierarchy

Pertahankan distinct:

- Root node.
- Module nodes.
- Feature nodes.
- Subfeature nodes.

Gunakan:

- Surface luminance differences.
- Existing icons.
- Typography hierarchy.
- Node sizes.
- Structural positioning.

Jangan menggunakan rainbow-colored nodes untuk membedakan hierarchy.

## 15.3. Canvas controls

Buat dark variants untuk:

- Toolbar.
- Undo dan Redo.
- Auto layout.
- Select tool.
- Pan tool.
- Add node.
- Contextual node actions.
- Zoom controls.
- Minimap.
- Search.
- Inspector.
- Connection handles.
- Hover states.
- Multi-selection apabila tersedia.

Selected controls harus terlihat jelas tanpa glowing cyan shadows.

## 15.4. Interaction preservation

Pertahankan existing:

- Pan.
- Zoom.
- Trackpad two-finger scrolling.
- Pinch zoom.
- Node dragging.
- Selection.
- Graph connection behavior.
- Collapse dan expand.
- Auto layout.
- Inspector behavior.

Dark mode tidak boleh mengubah graph structure atau canvas functionality.

---

# 16. PRD Workspace

PRD Workspace merupakan reading-intensive dan editing-intensive environment.

Dark mode harus memberikan document readability yang sangat baik.

Buat variants untuk:

- Default PRD workspace.
- Editor focus state.
- AI assistant panel.
- Project context.
- Document outline.
- Inline formatting toolbar.
- Slash commands.
- Text selection.
- Manual editing.
- AI proposal.
- Diff review.
- Apply dan Discard.
- Version History.
- Historical document preview.
- Generation states.
- Save failure dan recovery.

## 16.1. Document typography

Document body menggunakan primary text atau appropriately high-contrast document text.

Jangan membuat seluruh PRD body berwarna muted gray.

Pertahankan typography hierarchy:

- Document title.
- Section headings.
- Subheadings.
- Paragraphs.
- Lists.
- Tables.
- Code.
- Technical identifiers.

Jangan memperkecil text hanya karena dark mode.

## 16.2. AI assistant

Pertahankan existing conversation layout.

User message menggunakan subtle neutral surface.

Assistant message menggunakan existing plain-text treatment.

Jangan memberikan setiap assistant message card dengan blue-tinted background.

Composer harus memiliki clear input boundary, readable placeholder, dan functional focus state.

## 16.3. Diff highlighting

Diff merupakan functional exception terhadap neutral-only surface treatment.

Added dan removed content harus mudah dibedakan.

Suggested treatment:

- Added text: readable muted green foreground.
- Removed text: readable muted red foreground dengan strikethrough apabila applicable.
- Diff markers: explicit + dan −.
- Localized background highlight hanya apabila diperlukan untuk readability.

Jangan membuat seluruh editor menjadi green atau red semantic card.

Preserve actual diff meaning.

Jangan menghilangkan diff colors hanya untuk membuat seluruh theme terlihat monochrome.

---

# 17. Acceptance Criteria

Buat dark variants untuk seluruh AC Workspace.

Pertahankan:

- Module hierarchy.
- Feature grouping.
- Given / When / Then structure.
- Criterion IDs.
- Search dan filters.
- Expand dan collapse.
- Requirement outline.
- Inline editor.
- Source PRD preview.
- AI-assisted changes.
- Diff review.
- Version History.
- Generate tasks interaction.
- Relevant empty dan recovery states.

Given, When, dan Then harus mempunyai readable visual hierarchy tanpa menggunakan tiga colored panels berbeda.

Jangan menggunakan card hijau untuk Then, card biru untuk Given, dan card kuning untuk When.

Gunakan structural typography dan restrained emphasis.

---

# 18. Task Workspace — Canvas, List and Kanban

Buat dark variants untuk seluruh P14 views.

## 18.1. Task Canvas

Gunakan same dark canvas foundation dari Feature Canvas.

Pertahankan directed dependency graph.

Jangan mengubah task graph menjadi hierarchy atau feature tree.

Pastikan:

- Node text readable.
- Edge lines visible.
- Arrowheads visible.
- Selected task jelas.
- Prerequisites dan dependents dapat dibedakan.
- Inspector readable.
- Minimap usable.
- Search results visible.
- Validation dan dependency errors jelas.

Task status tidak boleh menentukan warna seluruh node background secara otomatis.

## 18.2. Task List

Gunakan neutral dark table surface.

Pertahankan:

- Task ID.
- Title.
- Order.
- Dependencies.
- Status.
- Relevant actions.
- Search.
- Filters.

Gunakan thin row separators.

Hindari heavily bordered cells dan alternating saturated row colors.

## 18.3. Kanban

Gunakan dark board background dengan slightly elevated task cards.

Pertahankan status columns:

- To do.
- In progress.
- In review.
- Done.

Jangan memberikan masing-masing column background ungu, biru, kuning, dan hijau.

Column headings menggunakan neutral text.

Status differences terutama disampaikan melalui position, explicit labels, dan actual state.

Drag targets dan selection states dapat menggunakan restrained functional accent.

Jangan menggunakan glow pada dragged cards.

## 18.4. Implementation progress

Progress bar menggunakan existing accent treatment.

Jangan menggunakan decorative status dots.

Preserve actual CLI-synchronized status semantics.

Jangan menambahkan fake Live atau Connected indicator.

---

# 19. AI Agent Implementation and Export

Buat dark variants untuk:

- Implementation dropdown.
- Implement with AI page.
- CLI setup.
- Copyable command blocks.
- Project-level implementation prompt.
- Setup states.
- CLI authentication dan connection states yang memang tersedia.
- Open Kanban action.
- Export project.
- Markdown preview.
- File selection.
- Download states.

## Code blocks

Code blocks harus terlihat seperti technical content, bukan colorful decorative cards.

Gunakan:

- Neutral dark code surface.
- Geist Mono.
- Readable syntax highlighting apabila relevant.
- Clear Copy action.
- Appropriate horizontal overflow handling.

Jangan menggunakan low-contrast gray commands.

Jangan mengarang CLI commands atau credentials untuk mengisi dark-mode previews.

---

# 20. Account Settings

Buat dark variants untuk:

- Account page.
- Profile form.
- Profile picture management.
- Read-only email.
- Sign-in methods.
- Save changes states.
- Unsaved changes confirmation.
- Delete account.
- Validation.
- Error recovery.

Pertahankan existing Settings structure:

    Settings
    ├── Account
    └── Plan & billing

Jangan menambahkan new Security page, API Keys, CLI Access Management, atau Appearance Settings page.

Dark mode hanya mengubah presentation.

Delete account tetap menggunakan restrained destructive treatment.

Jangan membuat giant dark-red Danger Zone panel.

---

# 21. Plan & Billing

Buat dark variants untuk seluruh existing subscription dan billing flows.

Termasuk:

- Current plan.
- Monthly usage.
- Normal usage.
- Near monthly limit.
- Limit reached.
- Usage unavailable.
- Plan selection.
- Checkout.
- Payment pending.
- Payment confirmed.
- Pending activation.
- Payment failed.
- Billing history.
- Invoice atau receipt.
- Supported subscription management.
- Relevant payment methods.

## Monthly usage

Gunakan clear neutral track dan functional usage fill.

Jangan mengubah seluruh subscription card menjadi amber ketika quota hampir habis.

Jangan mengubah seluruh subscription card menjadi merah ketika quota habis.

Contextual usage message sudah cukup.

## Invoice and receipt

Application chrome dapat menggunakan dark mode.

Jika actual invoice document merupakan printable white-background document atau PDF, pertahankan document appearance.

Jangan mengubah financial document menjadi dark-colored printable invoice hanya karena application theme berubah.

Pertahankan actual pricing dan subscription model.

Jangan memperkenalkan kembali credit wallet, Credit Usage page, atau top-up.

---

# 22. Admin Dashboard — Complete dark mode coverage

WAJIB membuat dark variants untuk seluruh admin.figcraft.

Primary modules:

1. Overview.
2. Users.
3. Subscriptions.
4. Transactions.
5. Plans.
6. AI Operations.
7. System Health.
8. Audit Logs.

Jangan hanya membuat dark mode Admin Overview.

Seluruh management pages, detail pages, filters, dialogs, dan interaction states harus tercakup.

## 22.1. Overview

Gunakan unified metric surfaces dengan restrained contrast.

Jangan membuat setiap metric card memiliki warna berbeda.

Revenue chart menggunakan meaningful chart colors yang readable pada dark background.

Jangan menggunakan:

- Neon bars.
- Gradient charts.
- Glowing chart outlines.
- Decorative data-point dots.
- Excessive chart grids.

Needs attention menggunakan structured rows, bukan kumpulan colorful warning cards.

## 22.2. Management tables

Dark table direction:

    Users

    [ Search ] [ Plan ] [ Status ] [ Sort ]

    ┌─────────────────────────────────────────────────────────────┐
    │ Name          Plan       Usage      Status          Action │
    ├─────────────────────────────────────────────────────────────┤
    │ Jamie Wilson  Pro        42%        Active            View │
    │ Morgan Chen   Free       78%        Active            View │
    │ Taylor Brooks Pro        92%        Suspended         View │
    │ Jordan Lee    Free       15%        Banned            View │
    ├─────────────────────────────────────────────────────────────┤
    │ Showing 1–25 of 1,248     Rows per page [25]    1  2  3  › │
    └─────────────────────────────────────────────────────────────┘

Gunakan:

- Neutral table background.
- Subtle table header separation.
- Readable primary cells.
- Muted secondary metadata.
- Restrained row hover.
- Clear selected row.
- Aligned numeric columns.
- Explicit View, Edit, atau Details actions.

Jangan mewarnai entire row berdasarkan account status.

Jangan menggunakan status dots.

## 22.3. User management

Pertahankan seluruh flows:

- User detail.
- Suspend account.
- Ban account.
- Restore access.
- Revoke sessions.
- Subscription management.
- Account history.
- Bulk selection.
- Bulk action review.
- Required reason.
- Sensitive action confirmation.

Suspended dan Banned menggunakan plain text atau minimum necessary destructive emphasis.

Jangan membuat seluruh user detail page memiliki red background.

## 22.4. Subscription and transactions

Pertahankan:

- Current entitlement.
- Subscription history.
- Administrative grants.
- Usage correction.
- Payment verification.
- Activation recovery.
- Supported refunds.
- Invoice references.
- Relevant authorization states.

Jangan menggunakan full green panels untuk paid transactions.

Jangan menggunakan full amber panels untuk pending transactions.

Status cukup explicit dan readable.

## 22.5. AI Operations

Gunakan dark operational tables.

Technical error details menggunakan neutral surface dan readable technical text.

Jangan menambahkan neon terminal visual.

Operational data tidak boleh berubah hanya karena theme berubah.

## 22.6. System Health

Gunakan explicit service status labels.

Operational tetap neutral.

Degraded dan Unavailable dapat menggunakan restrained warning atau error text.

Jangan menggunakan colored status dots atau colored service cards.

## 22.7. Audit Logs

Gunakan neutral read-only tables.

Preserve actual actor, target, action, timestamp, reason, dan result information.

Before/after values harus readable.

Jangan memberikan colorful badge kepada setiap audit event.

---

# 23. Shared data management components

Buat dark variants untuk seluruh shared management components.

Termasuk:

- Table.
- Search input.
- Filter dropdown.
- Sort dropdown.
- Date range selector.
- Numbered pagination.
- Cursor pagination.
- Rows per page selector.
- Checkbox.
- Bulk selection toolbar.
- Empty table.
- Filtered empty results.
- Loading skeleton.
- Request failure.
- Detail tabs.

Pertahankan existing scalability requirements:

- Default page size 25.
- Page size options 10, 25, 50, dan 100.
- Numbered pagination untuk management tables.
- Cursor pagination untuk high-volume logs.
- View all untuk bounded Overview previews.
- Contextual filters.
- Stable navigation state.
- No infinite scrolling pada management tables.

Dark mode tidak boleh menyebabkan existing pagination controls hilang.

Bulk selection toolbar menggunakan neutral surface, bukan blue-tinted notification banner.

---

# 24. Dialogs, dropdowns, overlays, and tooltips

Audit seluruh overlay components.

## Dialogs

Gunakan:

- Elevated dark surface.
- Neutral border.
- Clear heading.
- Readable supporting text.
- Existing button hierarchy.
- Appropriate backdrop.

Jangan memberikan cyan outline pada seluruh dialog.

Backdrop opacity harus cukup untuk memisahkan dialog dari underlying content tanpa menghilangkan context secara berlebihan.

## Dropdowns and popovers

Gunakan:

- Compact elevated surface.
- Subtle border.
- Neutral hover.
- Appropriate selected treatment.
- Consistent separator.

Destructive menu item dapat menggunakan restrained semantic foreground.

Jangan memberikan separate red-tinted background pada setiap destructive action.

## Tooltips

Tooltips harus memiliki contrast terhadap underlying surfaces.

Gunakan concise text.

Jangan membuat tooltip menjadi glowing floating card.

## Toasts

Gunakan neutral surface.

Specific action result menjadi main content.

Jangan menggunakan repetitive emerald, red, yellow, dan blue toast backgrounds.

---

# 25. Shared component interaction states

Setiap relevant component harus memiliki dark variants untuk:

- Default.
- Hover.
- Pressed.
- Focus visible.
- Selected.
- Disabled.
- Loading.
- Error.
- Read-only.

## Primary buttons

Pertahankan Specenter accent #00B8ED.

Gunakan dark foreground jika diperlukan untuk contrast.

Jangan menggunakan white text pada bright cyan button tanpa memeriksa accessibility.

## Secondary buttons

Gunakan neutral dark surfaces atau existing outline treatment.

Jangan membuat secondary buttons memiliki competing accent colors.

## Inputs

Input boundaries harus dapat dibedakan dari surrounding surface.

Placeholder tidak boleh terlalu gelap.

Focused input menggunakan clear functional focus indicator.

Jangan menggunakan excessive outer glow.

## Disabled states

Disabled state harus berbeda dari enabled state.

Jangan hanya mengurangi opacity sampai text tidak dapat dibaca.

## Skeleton

Gunakan low-contrast neutral skeleton shapes yang sesuai actual layout.

Jangan menggunakan bright white shimmer atau colorful animated placeholders.

---

# 26. Brand assets and illustrations

Periksa seluruh assets pada ketiga design files.

Termasuk:

- Specenter logo.
- Google logo.
- GitHub logo.
- Coding agent logos.
- Technology stack logos.
- Custom product illustrations.
- Empty-state illustrations.
- Product screenshots.
- Icons.

Gunakan official atau existing approved dark-compatible assets apabila tersedia.

Jangan:

- Menginvert seluruh image.
- Mengubah official logo colors.
- Memberikan white rectangle di belakang semua logos secara otomatis.
- Mengubah seluruh illustrations menjadi cyan.
- Mengganti illustrations dengan unrelated AI-generated artwork.

Jika suatu illustration menggunakan dark outlines yang tidak terlihat pada dark background, sesuaikan hanya relevant outline dan surface colors sambil mempertahankan composition.

---

# 27. Accessibility and contrast

Dark mode wajib readable dan accessible.

Gunakan WCAG AA contrast sebagai baseline.

- Normal text: minimum 4.5:1 terhadap background.
- Large text: minimum 3:1.
- Necessary UI component boundaries dan meaningful graphical indicators: minimum 3:1 terhadap adjacent colors sesuai applicable accessibility requirements.

Periksa actual color combinations, bukan hanya individual hex values.

Relevant elements:

- Body text.
- Secondary text.
- Placeholder.
- Links.
- Buttons.
- Form inputs.
- Table text.
- Error messages.
- Warning messages.
- Canvas nodes.
- Graph connections.
- Focus indicators.
- Charts.
- Selected states.

Jangan mengandalkan warna sebagai satu-satunya state indicator.

Gunakan explicit labels, structural differences, dan functional icons apabila diperlukan.

Jika proposed dark palette gagal memenuhi contrast requirement pada actual component, sesuaikan token tersebut.

Jangan mengorbankan readability demi aesthetic minimalism.

---

# 28. Responsive dark mode

Seluruh existing responsive designs harus mempunyai dark variants.

Desktop reference:

1440 × 900px.

Tablet reference:

768 × 1024px.

Mobile reference:

390 × 844px.

Gunakan actual existing artboard dimensions apabila berbeda.

Jangan membuat desktop dark mode saja.

Periksa:

- Mobile navigation.
- Sidebar drawers.
- Mobile forms.
- Mobile dropdowns.
- Responsive tables.
- Mobile pricing.
- Mobile checkout.
- Mobile editor panels.
- Canvas inspector sheets.
- Confirmation dialogs.
- Pagination.
- Bottom overlays apabila tersedia.

Dark mode tidak boleh mengubah responsive layout secara sepihak.

Pastikan tidak ada clipping, unintended overflow, unreadable text, atau incorrect component sizing.

---

# 29. Theme parity

Light dan Dark harus mempunyai feature parity.

Untuk setiap existing light-mode artboard, pastikan corresponding dark-mode design tersedia.

Pertahankan:

- Layout.
- Information architecture.
- Navigation.
- Typography sizing.
- Component dimensions.
- Spacing.
- Content.
- Icons.
- User flows.
- Functionality.
- Business rules.
- Pricing.
- Subscription policies.
- Administrative capabilities.
- Error handling.
- Responsive behavior.

Dark mode bukan kesempatan untuk mengubah product decisions.

Jika existing design memiliki genuine visual defect, lakukan targeted refinement dan dokumentasikan perubahan.

Jangan membuat unrelated dark-only features.

---

# 30. FigCraft organization

Pertahankan tiga existing primary design files.

    public.figcraft
    user.figcraft
    admin.figcraft

Jangan membuat tiga separate dark-mode files tanpa kebutuhan tooling yang nyata.

Preferred organization:

    public.figcraft
    ├── Existing Light designs
    ├── Dark designs
    └── Shared components / Theme variants

    user.figcraft
    ├── Existing Light designs
    ├── Dark designs
    └── Shared components / Theme variants

    admin.figcraft
    ├── Existing Light designs
    ├── Dark designs
    └── Shared components / Theme variants

Gunakan actual supported FigCraft organizational capabilities.

Jika theme modes dapat digunakan tanpa menduplikasi setiap component, gunakan theme modes.

Namun, explicit dark-mode primary artboards tetap harus tersedia agar design review dapat dilakukan dengan mudah.

Contoh naming:

    P08 / Project Library / Desktop / Light
    P08 / Project Library / Desktop / Dark

    P12 / PRD Workspace / Desktop / Light
    P12 / PRD Workspace / Desktop / Dark

    P18 / Users / Desktop / Light
    P18 / Users / Desktop / Dark

Jangan menciptakan duplicate independent component libraries yang sulit dipertahankan.

Secondary microstates dapat menggunakan shared dark-theme component variants.

Jangan menduplikasi hundreds of complete artboards hanya untuk memperlihatkan hover atau focus state.

Setiap existing screen dan interaction state tetap harus memiliki dark-theme coverage.

Jika FigCraft tidak mendukung shared theme variables, gunakan closest supported reusable component architecture dan dokumentasikan actual limitation.

Jangan mengklaim theme variables tersedia apabila capability tersebut tidak ada.

---

# 31. DESIGN.md update

Perbarui existing DESIGN.md.

Tambahkan documented sections:

- Theme architecture.
- Light theme tokens.
- Dark theme tokens.
- Semantic color usage.
- Surface hierarchy.
- Typography contrast.
- Component state mapping.
- Canvas dark treatment.
- Brand asset handling.
- Chart colors.
- Diff colors.
- Theme switching behavior.
- Accessibility.
- ZERO DOTS.
- Neutral-first feedback.

Pertahankan relevant existing design requirements.

Jangan menghapus existing Light design documentation.

Jangan membuat separate conflicting DESIGN-DARK.md jika existing DESIGN.md dapat digunakan sebagai single source of truth.

Document actual finalized values, bukan hanya proposed palette dari prompt ini.

---

# 32. Global anti-slop requirements

Dilarang menghasilkan:

1. Automatic color inversion.
2. Pure black seluruh halaman.
3. Generic navy dark dashboard.
4. Purple-tinted dark surfaces.
5. Neon cyan glow.
6. Gradient backgrounds.
7. Glowing buttons.
8. Glowing card borders.
9. Glassmorphism.
10. Excessive transparency.
11. Heavy shadows.
12. Unnecessary gray cards.
13. Excessive nested cards.
14. Colored semantic backgrounds.
15. Colored semantic borders pada entire cards.
16. Repetitive semantic-colored headings.
17. Rainbow-colored status badges.
18. Status dots.
19. Decorative dots.
20. Three-dot menus.
21. Three-dot loading.
22. Glowing canvas nodes.
23. Rainbow task nodes.
24. Colored Kanban columns tanpa kebutuhan.
25. Low-contrast document text.
26. Unreadable secondary text.
27. Excessively faint input borders.
28. Light-mode dropdowns pada dark pages.
29. White dialogs yang tertinggal.
30. Unconverted editable product previews.
31. Automatically inverted brand logos.
32. Conflicting typography.
33. Inconsistent theme tokens.
34. Duplicate feature implementations.
35. New unsupported functionality.
36. Separate unnecessary Appearance page.
37. Missing mobile dark layouts.
38. Flattened screenshots.
39. Destructive modification of existing Light designs.
40. Incomplete dark-mode coverage.

Dark mode harus dirancang secara intentional.

Jangan menganggap perubahan background saja sudah cukup.

---

# 33. Execution order

Kerjakan secara berurutan.

## Phase 1 — Inventory and inspection

1. Buka public.figcraft.
2. Buka user.figcraft.
3. Buka admin.figcraft.
4. Baca DESIGN.md.
5. Inventarisasi actual artboards dan components.
6. Identifikasi existing shared design tokens.
7. Identifikasi remaining visual inconsistencies.

## Phase 2 — Dark theme foundation

1. Buat semantic dark color tokens.
2. Tetapkan surface hierarchy.
3. Buat typography color mapping.
4. Buat semantic foreground mapping.
5. Periksa accessibility contrast.
6. Pertahankan primary accent #00B8ED.
7. Buat theme-switching components.

## Phase 3 — Shared components

Buat dark variants untuk:

- Buttons.
- Inputs.
- Navigation.
- Cards.
- Tables.
- Dialogs.
- Dropdowns.
- Popovers.
- Tooltips.
- Notifications.
- Status labels.
- Pagination.
- Loading.
- Empty.
- Error.

Selesaikan shared component foundation sebelum memulai mass screen conversion.

## Phase 4 — Public dark mode

Buat seluruh dark variants pada public.figcraft.

Gunakan provisional dark product previews jika dependent workspace previews belum selesai, lalu wajib kembali memperbaruinya pada Phase 7.

Jangan menyisakan placeholders pada final design.

## Phase 5 — User dark mode

Buat seluruh dark variants pada user.figcraft.

Prioritaskan careful refinement terhadap:

- Feature Canvas.
- PRD Workspace.
- Acceptance Criteria.
- Task Canvas.
- Kanban.
- AI assistant.
- Implementation.
- Account Settings.
- Plan & Billing.

## Phase 6 — Admin dark mode

Buat seluruh dark variants pada admin.figcraft.

Pastikan seluruh tables, pagination, administrative dialogs, status labels, dan operational states tercakup.

## Phase 7 — Cross-file consistency

Periksa kembali public product previews menggunakan completed user dark-mode designs.

Pastikan public, user, dan admin menggunakan consistent theme tokens.

Periksa:

- Logo variants.
- Buttons.
- Typography.
- Semantic colors.
- Shared feedback.
- Theme switching.
- Form controls.
- Navigation.
- Dropdowns.
- Dialogs.

## Phase 8 — Responsive and state completeness

Periksa seluruh desktop, tablet, dan mobile variants.

Periksa seluruh relevant loading, empty, warning, validation, dan failure states.

## Phase 9 — Documentation and final verification

1. Perbarui DESIGN.md.
2. Buka kembali ketiga FigCraft files.
3. Bandingkan Light dan Dark coverage.
4. Periksa actual design layers.
5. Pastikan tidak ada missing dark variants.
6. Pastikan tidak ada inappropriate light surfaces.
7. Pastikan tidak ada visual AI slop yang muncul kembali.
8. Simpan seluruh changes.

Jangan berhenti setelah membuat dark theme palette atau beberapa sample screens.

WAJIB menyelesaikan actual dark-mode designs pada seluruh existing product scope.

---

# 34. Deliverables

Final deliverables wajib mencakup:

## public.figcraft

- Existing Light designs tetap tersedia.
- Complete Dark designs.
- Dark public navigation.
- Dark pricing.
- Dark product showcases.
- Dark support dan legal pages.
- Dark responsive variants.

## user.figcraft

- Existing Light designs tetap tersedia.
- Complete Dark designs.
- Dark authentication dan onboarding.
- Dark Project Library.
- Dark planning workflow.
- Dark Feature Canvas.
- Dark PRD Workspace.
- Dark Acceptance Criteria.
- Dark Task Canvas, List, dan Kanban.
- Dark Implementation dan Export.
- Dark Account Settings.
- Dark Plan & Billing.
- Dark responsive variants.

## admin.figcraft

- Existing Light designs tetap tersedia.
- Complete Dark designs.
- Dark Overview.
- Dark Users.
- Dark Subscriptions.
- Dark Transactions.
- Dark Plans.
- Dark AI Operations.
- Dark System Health.
- Dark Audit Logs.
- Dark administrative confirmations.
- Dark responsive variants.

## Shared design system

- Light dan Dark semantic tokens.
- Reusable themed components.
- Relevant component variants.
- Theme-switching components.
- Updated DESIGN.md.

Semua design layers harus tetap editable.

---

# 35. Acceptance criteria

Task dianggap selesai hanya apabila seluruh kondisi berikut terpenuhi.

### Coverage

- Ketiga FigCraft files telah diperiksa.
- Seluruh existing UI memiliki dark-mode coverage.
- Desktop, tablet, dan mobile tercakup.
- Relevant overlays dan interaction states tercakup.
- Tidak ada unreviewed artboards yang diklaim selesai.

### Theme consistency

- Dark theme menggunakan consistent neutral charcoal palette.
- Primary accent #00B8ED dipertahankan.
- Typography Geist Variable dipertahankan.
- Shared semantic tokens digunakan.
- Surface hierarchy konsisten.

### Visual quality

- Tidak terdapat neon glow.
- Tidak terdapat generic dark navy styling.
- Tidak terdapat unnecessary gradients.
- Tidak terdapat repetitive semantic-colored cards.
- Tidak terdapat decorative atau status dots.
- Tidak terdapat three-dot menus.
- Tidak terdapat random colored badges.

### Readability

- Document text nyaman dibaca.
- Form fields terlihat jelas.
- Table metadata readable.
- Canvas nodes dan edges terlihat jelas.
- Chart labels dapat dibaca.
- Relevant contrast requirements terpenuhi.

### Product integrity

- Existing Light mode tetap tersedia.
- Layout dan functionality dipertahankan.
- Tidak terdapat new unsupported features.
- Tidak terdapat inconsistent pricing.
- Tidak terdapat credit wallet.
- Tidak terdapat perubahan administrative rules.
- Tidak terdapat perubahan CLI workflow.

### Component quality

- Shared components memiliki dark variants.
- Dropdowns, dialogs, dan tooltips tidak tertinggal dalam light mode.
- Feedback menggunakan neutral-first treatment.
- Brand logos ditangani dengan benar.
- Existing product previews konsisten dengan actual theme.

### File quality

- Seluruh UI tetap editable.
- Artboards diberi nama secara jelas.
- Components terorganisasi.
- DESIGN.md telah diperbarui.
- Actual design files telah disimpan.
- Tidak terdapat flattened screenshot sebagai pengganti editable designs.

---

# 36. Final completion report

Setelah pekerjaan selesai, laporkan berdasarkan actual design inspection.

Report harus mencakup:

- Files inspected.
- Total existing light artboards.
- Total dark artboards created.
- Existing screens covered through theme variants.
- Shared components updated.
- Dark theme tokens.
- Responsive coverage.
- Remaining justified light assets.
- Accessibility adjustments.
- Existing slop patterns yang ditemukan dan dibersihkan.
- Updated DESIGN.md.
- Actual unresolved issues, apabila ada.
- Confirmation bahwa ketiga files telah disimpan.

Jangan mengarang jumlah artboards, components, atau completed screens.

Jika terdapat file yang tidak dapat diakses, component limitation, atau unreviewed states, laporkan secara eksplisit.

Jangan menyatakan complete dark-mode coverage apabila hanya beberapa sample screens yang selesai.

Jangan mengimplementasikan production code.

Jangan melakukan browser QA.

Jangan membuat unrelated redesign atau menambah scope produk.

Final output harus berupa Specenter Light dan Dark design system yang matang, konsisten, readable, lengkap, dan siap digunakan sebagai development reference.