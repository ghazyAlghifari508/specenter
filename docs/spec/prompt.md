# SPECENTER — PUBLIC UI REFINEMENT, VISUAL QUALITY & MOTION ENHANCEMENT

## 1. Objective

Lakukan refinement terhadap existing frontend Specenter dengan fokus utama pada:

- Visual quality.
- Premium SaaS experience.
- Light mode visual identity.
- Landing page storytelling.
- Product demonstration.
- Purposeful motion and animation.
- Content clarity.
- Marketing copy quality.
- Layout consistency.
- Component quality.
- Responsive behavior.
- Accessibility.
- Removal of generic AI-generated design patterns.

Specenter saat ini sudah mempunyai existing frontend implementation, design system, application architecture, reusable components, routes, dan frontend business logic.

Task ini bukan membangun ulang Specenter dari nol.

Task ini merupakan targeted UI/frontend refinement terhadap implementasi yang sudah tersedia.

Hasil akhir harus terasa seperti website SaaS yang dirancang secara profesional dan mempunyai identitas visual sendiri, bukan kumpulan komponen dari AI-generated landing page template.

Jangan mengorbankan functionality yang sudah tersedia demi memperbaiki tampilan.

---

# 2. Mandatory Execution Rules

## 2.1 Frontend-only scope

Seluruh pekerjaan dalam task ini terbatas pada frontend dan UI/UX.

Dilarang:

- Mengintegrasikan backend.
- Mengaktifkan PostgreSQL.
- Mengubah database schema.
- Mengimplementasikan real OAuth.
- Menghubungkan AI provider sungguhan.
- Mengintegrasikan 9Router.
- Mengintegrasikan payment gateway.
- Mengimplementasikan real CLI authorization.
- Mengubah business model.
- Mengubah architecture secara tidak relevan.
- Menambahkan fitur produk yang tidak diminta.
- Melakukan dependency upgrade massal.
- Menghapus existing functionality.
- Mengganti framework atau UI foundation.

Existing simulated functionality harus tetap bekerja.

Pertahankan existing architecture, domain contracts, state ownership, routing, local persistence, dan frontend service boundaries.

Apabila menemukan masalah backend atau architecture yang tidak relevan dengan task ini, laporkan sebagai catatan terpisah. Jangan memperluas scope pekerjaan.

## 2.2 Inspect before modifying

Sebelum melakukan perubahan:

1. Periksa current Git branch.
2. Periksa Git status dan perubahan yang belum di-commit.
3. Periksa package.json dan lockfile.
4. Identifikasi existing frontend design system.
5. Identifikasi semantic color tokens.
6. Identifikasi global Appearance mechanism.
7. Identifikasi public layout dan shared content container.
8. Identifikasi existing animation dependencies.
9. Identifikasi reusable UI primitives.
10. Identifikasi seluruh public routes yang terdampak.
11. Identifikasi existing logo assets.
12. Identifikasi implementasi landing page, pricing, help center, help article, contact, changelog, dan FAQ.
13. Identifikasi existing workspace yang akan digunakan sebagai product demonstration.

Gunakan actual repository sebagai source of truth.

Jangan mengasumsikan nama file, folder, komponen, atau package yang belum diperiksa.

Jangan membuat komponen baru apabila existing reusable component sudah dapat memenuhi kebutuhan dengan refinement yang wajar.

## 2.3 Preserve approved product decisions

Specenter merupakan software planning application untuk AI-assisted development.

Specenter bukan:

- AI website builder.
- Coding agent.
- IDE.
- Agent Development Environment.
- Existing codebase analyzer.

Pertahankan Greenfield Software Planning sebagai scope utama.

Jangan mengembalikan VibeDesign, VibeScrape, existing codebase analysis, team collaboration, organization management, atau fitur lain yang sudah berada di luar scope.

Existing FigCraft archives tetap menjadi historical design reference.

Namun, instruksi UI refinement dalam task ini merupakan approved visual changes yang secara eksplisit dapat menggantikan bagian desain lama yang terdampak.

Jangan menggunakan desain lama sebagai alasan untuk mempertahankan UI yang secara eksplisit diminta untuk diperbaiki.

Jangan menghapus atau memodifikasi original FigCraft archives.

---

# 3. MANDATORY ATOMIC COMMIT POLICY

Atomic commit merupakan requirement wajib, bukan optional recommendation.

Setiap perubahan kode yang merupakan satu logical unit of work harus mempunyai Git commit tersendiri.

Jangan mengerjakan seluruh task terlebih dahulu kemudian membuat satu commit besar di akhir.

## 3.1 Commit workflow

Untuk setiap logical change:

1. Identifikasi scope perubahan.
2. Implementasikan perubahan tersebut.
3. Jalankan verification yang relevan.
4. Periksa Git diff.
5. Pastikan tidak ada perubahan unrelated.
6. Stage hanya file atau hunks yang relevan.
7. Buat atomic commit.
8. Pastikan commit berhasil.
9. Lanjutkan ke logical change berikutnya.

Commit harus merepresentasikan perubahan yang cohesive, understandable, dan sebisa mungkin dapat di-revert secara independen.

Atomic commit tidak berarti membuat commit untuk setiap baris kode atau setiap file secara mekanis. Satu komponen beserta styling, assets, dan tests yang diperlukan dapat menjadi satu logical commit.

Namun, jangan mencampurkan perubahan light theme, hero animation, pricing, dan help center dalam satu commit.

## 3.2 Commit message conventions

Gunakan Conventional Commits dengan scope yang jelas.

Contoh:

- \`refactor(theme): adopt white-first light surfaces\`
- \`fix(public-layout): unify public page content alignment\`
- \`fix(navigation): simplify active navigation states\`
- \`feat(landing): animate hero composer entrance\`
- \`feat(landing): add animated composer perimeter\`
- \`feat(landing): add rotating headline and prompt examples\`
- \`feat(landing): replace static hero preview with workspace video\`
- \`refactor(landing): redesign planning artifacts showcase\`
- \`feat(landing): introduce interactive planning walkthrough\`
- \`feat(landing): animate AI revision demonstration\`
- \`fix(assets): replace placeholder brand icons\`
- \`refactor(landing): redesign technology stack composition\`
- \`refactor(landing): improve workspace capabilities section\`
- \`refactor(pricing): clarify extra usage presentation\`
- \`refactor(pricing): explain AI usage consumption\`
- \`feat(pricing): add restrained pricing transitions\`
- \`refactor(help): improve featured guide presentation\`
- \`fix(help): refine article navigation and scrollbar\`
- \`fix(contact): align page layout and remove unwanted copy\`
- \`feat(changelog): implement scroll-driven stacking\`
- \`fix(changelog): remove colored badge borders\`
- \`feat(faq): animate accordion expansion\`
- \`feat(theme): animate appearance transitions\`
- \`fix(ui): address verified responsive regressions\`

Daftar tersebut merupakan contoh. Sesuaikan dengan actual changes.

Satu kelompok pekerjaan dapat menghasilkan beberapa atomic commits apabila perubahan di dalamnya independently meaningful.

## 3.3 Git safety

Wajib:

- Pertahankan current working branch.
- Jangan membuat branch tambahan tanpa kebutuhan atau instruksi eksplisit.
- Jangan menghapus perubahan milik pengguna.
- Jangan melakukan \`git reset --hard\`.
- Jangan melakukan \`git clean -fd\`.
- Jangan melakukan force push.
- Jangan melakukan rebase atau rewrite existing commit history.
- Jangan menggunakan \`--no-verify\` untuk melewati quality checks.
- Jangan melakukan commit terhadap secrets atau environment credentials.
- Jangan memasukkan unrelated pre-existing changes ke dalam commit.
- Jangan melakukan push otomatis.

Apabila working tree sudah dirty sebelum task dimulai, identifikasi perubahan tersebut dan pertahankan ownership-nya.

Gunakan selective staging apabila diperlukan.

Jangan menggunakan \`git add .\` secara membabi buta.

Jangan membuat empty commit untuk memberikan kesan progress.

Jika verification menunjukkan perubahan masih rusak, perbaiki sebelum membuat commit. Jika terdapat blocker yang tidak dapat diselesaikan, laporkan dengan jelas.

---

# 4. MANDATORY COMPONENT & DESIGN RESEARCH

Sebelum menentukan final implementation untuk setiap redesigned component atau animation, lakukan riset terhadap existing high-quality components yang tersedia di internet.

Jangan langsung membuat seluruh animation dan visual component dari nol tanpa terlebih dahulu mengevaluasi solusi yang sudah tersedia.

## 4.1 Required component libraries

Wajib memeriksa seluruh sumber berikut:

1. Magic UI  
   https://magicui.design/

2. HeroUI  
   https://www.heroui.com/

3. shadcn/ui  
   https://ui.shadcn.com/

4. React Bits  
   https://reactbits.dev/

5. Thinking Orbs  
   https://www.thinkingorbs.com/#orbs

6. Affect UI  
   https://www.affectui.com/components

7. Tuff UI  
   https://tuffui.com/

8. CUI  
   https://yappologistic.github.io/CUI/

9. Sakani UI  
   https://www.sakaniui.com/

Selain itu, periksa Relume dan Hostinger sebagai reference untuk product storytelling, visual hierarchy, marketing layout, dan premium motion.

- https://www.relume.io/
- https://www.hostinger.com/

Jangan menyalin identitas visual, artwork, proprietary animation, atau keseluruhan layout mereka.

Gunakan referensi tersebut untuk mempelajari kualitas execution.

## 4.2 Research targets

Cari actual available components atau implementation patterns untuk kebutuhan berikut:

| Requirement | Component atau pattern yang perlu dicari |
|---|---|
| Composer perimeter | Border beam, moving border, animated stroke |
| Headline | Vertical text rotation, masked text transition |
| Placeholder | Typing animation, text cycling |
| Hero entrance | Blur reveal, fade-in, staggered reveal |
| Decorative visual | Geometric object, orb, node animation |
| Product showcase | Video frame, product preview, animated illustration |
| Planning workflow | Sticky scroll, stepper, interactive feature showcase |
| Artifact showcase | Product preview, animated connections, editorial layout |
| Technology logos | Icon cloud, curved logo composition |
| AI revision | Animated chat, sequential reveal, document diff |
| Pricing | Pricing toggle, reveal, subtle card transitions |
| FAQ | Animated accordion |
| Changelog | Stacking cards, sticky stacking |
| Theme switch | Animated theme transition, icon transition |

Nama pattern pada tabel bukan klaim bahwa setiap library menyediakan komponen tersebut.

Verifikasi actual availability melalui documentation, examples, source code, atau registry resmi.

## 4.3 Component selection criteria

Jangan memilih komponen hanya karena animasinya terlihat menarik.

Evaluasi:

- Visual quality.
- Relevance terhadap Specenter.
- Compatibility dengan installed React version.
- Compatibility dengan TanStack Start.
- SSR compatibility.
- Tailwind CSS compatibility.
- TypeScript support.
- Accessibility.
- Reduced-motion support.
- Responsive behavior.
- Dependency footprint.
- Performance.
- License.
- Maintenance complexity.
- Compatibility dengan existing Base UI primitives.
- Ability to adapt to existing semantic tokens.

Prioritaskan existing dependencies dan source-level components yang dapat diadaptasi secara bersih.

Jangan memasang sembilan component libraries sekaligus.

Jangan mengganti existing component architecture dengan HeroUI atau shadcn secara menyeluruh.

Jangan menjalankan registry installation command secara membabi buta apabila command tersebut berpotensi menimpa existing components, CSS, package configuration, atau design tokens.

Periksa source dan installation behavior terlebih dahulu.

## 4.4 Research integrity

Untuk setiap component yang dipilih, ketahui:

- Actual component name.
- Source URL.
- Alasan pemilihan.
- Dependency requirements.
- License dan usage constraints.
- Bagian yang perlu diadaptasi.
- Performance dan accessibility considerations.

Jika source website tidak dapat diakses, laporkan sebagai inaccessible.

Jangan berpura-pura telah melakukan research.

Jangan mengarang nama komponen.

Jangan mengambil premium atau proprietary source code tanpa izin.

Tidak wajib mengambil komponen dari setiap library.

Apabila existing implementation ternyata lebih baik daripada external component, pertahankan existing implementation dan lakukan targeted refinement.

Sampaikan ringkasan hasil research dalam final implementation report. Tidak perlu membuat banyak research files yang memenuhi repository.

---

# 5. Global Visual Identity — White-first Light Mode

## 5.1 Current problem

Existing light mode terlalu didominasi warm gray atau off-white yang gelap.

Hal tersebut membuat Specenter terasa:

- Kusam.
- Kurang bersih.
- Terlalu dekat dengan visual direction Relume.
- Kurang mempunyai identitas SaaS sendiri.

## 5.2 Required direction

Ubah light mode menjadi white-first visual system.

Main page background harus menggunakan putih terang.

Pertahankan subtle neutral surfaces hanya untuk memberikan hierarchy, membedakan interactive component, dan membangun visual depth.

Jangan mengubah seluruh komponen menjadi abu-abu.

Jangan membuat seluruh aplikasi menjadi putih tanpa visual hierarchy.

Representative direction:

| Semantic role | Suggested value |
|---|---|
| Main background | #FFFFFF |
| Primary surface | #FFFFFF |
| Subtle surface | #F8F9FB |
| Secondary surface | #F3F4F6 |
| Hover surface | #F1F3F5 |
| Border | #E2E5E9 |
| Primary text | #171717 |
| Secondary text | #52525B |
| Muted text | #71717A |
| Accent | Existing Specenter cyan |

Nilai tersebut merupakan starting point.

Sesuaikan dengan actual semantic tokens, contrast requirements, dan existing visual system.

Pertahankan existing Specenter cyan sebagai brand accent. Gunakan accessible foreground variants apabila cyan tidak mempunyai contrast yang cukup terhadap white background.

## 5.3 Visual direction

BEFORE:

- Warm gray main background.
- Warm gray section background.
- White cards di atas background abu-abu.
- Terlalu banyak pembungkus dan visual surfaces.

AFTER:

- White main background.
- Selective soft-gray surfaces.
- Clear typography hierarchy.
- Subtle neutral borders.
- Restrained shadows.
- Consistent cyan accent.
- Lebih banyak distinction melalui composition dan spacing, bukan sekadar warna background.

Selective dark marketing section tetap boleh dipertahankan apabila mempunyai tujuan visual yang jelas.

Jangan mengubah seluruh dark mode palette tanpa alasan.

## 5.4 Implementation

Refine existing semantic color tokens.

Jangan menyebarkan hardcoded white atau gray values ke puluhan komponen.

Pastikan perubahan global tidak merusak:

- User workspace.
- Admin application.
- Canvas nodes.
- Tiptap editor.
- Dialogs.
- Forms.
- Dropdowns.
- Selected states.
- Disabled states.
- Status semantics.
- Dark mode.

Pertahankan satu global design system.

Buat atomic commit untuk white-first visual foundation sebelum melanjutkan refinement section.

---

# 6. Public Layout & Navigation Consistency

## 6.1 Shared content alignment

Existing Pricing page mempunyai horizontal spacing yang disukai pengguna.

Gunakan actual Pricing page sebagai baseline untuk menentukan:

- Content max-width.
- Horizontal padding.
- Responsive gutters.
- Heading alignment.
- Section alignment.

Periksa existing implementation dan computed layout apabila tersedia.

Jangan menebak ukuran berdasarkan screenshot.

Terapkan shared content alignment terhadap:

- Pricing.
- Contact.
- Help Center.
- Help Article.
- Changelog.
- Landing page content sections yang relevan.

Full-bleed backgrounds tetap boleh digunakan.

Content di dalam full-bleed section harus tetap mengikuti shared alignment.

Visualisasi:

Browser edge | shared gutter | content boundary ................ | shared gutter | Browser edge

Pricing, Contact, Help Center, dan Help Article harus mempunyai outer content alignment yang konsisten.

Help Article tetap boleh mempunyai reading column dengan readable line length di dalam outer container.

Jangan mengubah article text menjadi terlalu lebar hanya untuk mengurangi outer whitespace.

## 6.2 Navigation active state

Existing active navlink mempunyai colored background, border, atau outline yang menyerupai badge.

Hapus active-state decoration tersebut.

Required state:

- Default: neutral text.
- Hover: subtle foreground change.
- Active: accent-colored text.
- Keyboard focus: accessible focus indicator.

Visualisasi:

Product     \*\*Pricing\*\*     Resources     FAQ

Pricing menggunakan accent text karena merupakan active destination.

Jangan menambahkan:

- Active pill.
- Colored active background.
- Active border.
- Decorative underline.
- Active rounded container.

Keyboard focus indicator tetap wajib tersedia dan bukan bagian dari decorative active state.

Pertahankan dropdown affordance untuk Product dan Resources.

---

# 7. Landing Page — Premium Hero Experience

Hero merupakan bagian paling penting pada landing page.

Hero harus langsung membantu first-time visitor memahami:

- Apa itu Specenter.
- Apa yang dapat dilakukan.
- Bagaimana memulai.
- Apa yang akan dihasilkan.
- Bagaimana hasil planning digunakan oleh coding agent.

Jangan menggunakan animasi untuk menutupi value proposition yang tidak jelas.

## 7.1 Hero composition

Pertahankan centered headline, supporting copy, composer, dan product video sebagai struktur utama.

Target visual:

                  Animated headline

          Clear and concise supporting copy

             ┌────────────────────┐
             │ Animated composer  │
             │ Typing placeholder │
             └────────────────────┘

                 Example ideas

             Real workspace video

Hero harus terasa clean, premium, dan intentional.

Jangan memenuhi area dengan banyak decorative labels, badges, gradients, atau generic floating cards.

## 7.2 Animated headline

Existing headline:

“Plan your app before you write a line of code.”

Pertahankan sebagai primary/default headline.

Tambahkan vertical text rotation menggunakan masked transition.

Motion behavior:

- Current headline bergerak perlahan ke atas.
- Current headline fade out.
- Next headline muncul dari bawah.
- Next headline bergerak menuju posisi normal.
- Teks dapat dibaca sepenuhnya sebelum transition berikutnya.

Representative sequence:

1. Plan your app before you write a line of code.
2. Turn your idea into a plan your coding agent can follow.
3. Define what to build before implementation begins.

Perbaiki copy apabila ditemukan wording yang lebih natural, tetapi jangan mengubah product positioning.

Jangan menggunakan generic marketing copy seperti:

- Build the future.
- Supercharge your workflow.
- Unlock limitless possibilities.
- Revolutionize your development.

Motion recommendation:

- Transition: sekitar 400–550ms.
- Reading interval: sekitar 5–7 detik.
- Smooth easing.
- Stable headline container.
- Tidak ada layout shift.

Gunakan responsive line wrapping.

Headline yang lebih panjang tidak boleh mendorong composer atau video ke bawah setiap kali teks berganti.

Sediakan stable accessible heading.

Jangan membuat screen reader mengumumkan rotating headline secara terus-menerus.

Reduced motion harus mempertahankan static primary headline.

## 7.3 Hero composer entrance

Ketika landing pertama kali dibuka:

1. Composer muncul dari opacity rendah.
2. Composer mengalami subtle upward movement.
3. Optional blur berkurang secara bertahap.
4. Composer mencapai final visible state.
5. Composer langsung dapat digunakan.

Representative motion:

- Opacity: 0 menuju 1.
- Translate Y: sekitar 8–12px menuju 0.
- Blur: maksimal sekitar 4px menuju 0.
- Duration: sekitar 400–550ms.

Jangan membuat composer tidak dapat menerima input selama animasi.

Entrance animation hanya berjalan ketika relevan.

Jangan mengulang entrance animation setiap kali theme berubah, state diperbarui, atau komponen re-render.

## 7.4 Animated composer perimeter

Tambahkan premium animated line yang bergerak mengikuti perimeter rounded composer.

Visualisasi:

             ───── cyan trace ───→
          ╭────────────────────────╮
          │                        │
          │ Describe your app...   │
          │                        │
          ╰────────────────────────╯

Yang bergerak adalah highlight tipis pada jalur border, bukan seluruh composer berputar.

Gunakan researched component seperti border beam atau animated stroke apabila sesuai.

Requirements:

- Thin visual treatment.
- Restrained cyan highlight.
- Smooth continuous path.
- Mengikuti actual composer radius.
- Tidak menutupi input.
- Tidak mengganggu tombol submit.
- Tidak menyebabkan layout shift.
- Tidak intercept pointer events.
- Mendukung Light dan Dark.

Suggested duration: sekitar 6–10 detik untuk satu complete cycle.

Jangan menggunakan:

- Rainbow border.
- Excessive neon.
- Large glowing shadows.
- Multiple rotating gradients.
- Flashing effect.
- Thick moving border.

Saat composer focus atau user mulai mengetik, prioritaskan input interaction.

Decorative motion dapat berhenti atau menjadi lebih tenang.

Untuk reduced motion, tampilkan static border.

## 7.5 Animated typing placeholder

Tambahkan typing and deleting animation untuk composer placeholder.

Contoh:

- Plan an expense tracker for students...
- Build a project management app for freelancers...
- Create an inventory system for a small business...
- Plan a learning platform with quizzes...

Sequence:

1. Type text.
2. Hold completed text.
3. Delete text.
4. Type next example.

Suggested timing:

- Typing: 35–55ms per character.
- Deleting: 20–35ms per character.
- Completed text hold: 1.8–2.5 detik.

Requirements:

- Animation hanya aktif ketika input kosong dan tidak sedang digunakan.
- Berhenti saat user focus atau mengetik.
- Jangan memasukkan animated text ke actual input value.
- Jangan menghapus actual user input.
- Jangan memengaruhi form validation.
- Jangan membuat composer submit animated placeholder.
- Jangan menyebabkan composer resize.
- Gunakan stable accessible input label.
- Reduced motion menggunakan static placeholder.

Hapus tulisan “Enter to submit” dari visual interface.

Keyboard submit behavior yang sudah ada tetap dipertahankan apabila sesuai dengan existing composer interaction.

## 7.6 Hero copy cleanup

Hapus copy berikut:

“No card needed to try. Greenfield projects only.”

Jangan menggantinya dengan decorative trust claim lain yang tidak mempunyai tujuan.

Jangan menghapus product scope dari documentation atau relevant product explanation.

Supporting copy harus menjelaskan output produk secara konkret.

Suggested copy:

“Turn an idea into a feature map, product requirements, acceptance criteria, and implementation tasks for your coding agent.”

Gunakan wording yang ringkas dan mudah dipahami.

---

# 8. Replace Dummy Video With Real Workspace Demonstration

Existing hero preview tidak boleh terus berupa static mock yang hanya dibungkus seperti video player.

Pengguna secara eksplisit meminta video demonstration yang menampilkan actual product experience.

## 8.1 Source material

Gunakan actual implemented Specenter workspace.

Gunakan synthetic demo project yang konsisten.

Jangan menggunakan:

- Real user credentials.
- Private project data.
- Payment information.
- Sensitive environment values.
- Internal administrative data.

Jika existing sample project sudah sesuai, gunakan sample tersebut.

Jika memerlukan demo fixture tambahan, buat seminimal mungkin dan jangan mencampurkannya dengan production user state.

## 8.2 Recommended video storyboard

| Scene | Demonstration |
|---|---|
| 01 | User memasukkan ide project |
| 02 | Discovery answers atau requirements review |
| 03 | Technology stack selection |
| 04 | Feature Canvas dan node interaction |
| 05 | PRD Workspace |
| 06 | AI revision preview dan Apply |
| 07 | Acceptance Criteria |
| 08 | Task Canvas atau Kanban |
| 09 | Implementation handoff atau export |

Video harus mempunyai visual continuity.

Gunakan actual cursor interaction.

Cursor dapat diperjelas melalui post-production treatment apabila recording workflow membutuhkannya.

Tambahkan selective zoom untuk memperjelas bagian penting.

Jangan melakukan zoom in/out secara berlebihan.

Jangan menggunakan transition yang membuat product UI sulit dibaca.

## 8.3 Playback experience

Suggested target:

- Short product walkthrough sekitar 25–45 detik.
- Muted autoplay apabila didukung browser.
- Inline playback.
- Replay atau play/pause control.
- Optimized poster image.
- Responsive video container.
- No audio autoplay.
- Stable aspect ratio.

Gunakan actual compressed video format yang kompatibel dengan target browsers.

Pertimbangkan MP4 dan WebM sesuai kebutuhan.

Jangan menggunakan GIF berukuran besar sebagai pengganti video.

Jangan memuat video dengan cara yang menghambat initial page rendering.

Apabila autoplay tidak tersedia, tampilkan poster dengan functional play control.

Reduced-motion users harus mendapatkan static poster atau explicit playback choice.

Jika existing workspace belum dapat dijalankan atau recording environment tidak tersedia, laporkan blocker secara jujur.

Jangan membuat fake playback controls.

Jangan mengklaim telah menghasilkan real video apabila yang tersedia hanya screenshot.

---

# 9. Decorative Motion & Product-specific Visual Motifs

Pengguna menginginkan additional visual details seperti kualitas decorative elements pada Relume dan Hostinger.

Namun, Specenter harus mempunyai identitas sendiri.

Lakukan component research terlebih dahulu.

## 9.1 Recommended creative direction

Gunakan software-planning-inspired visual objects.

Contohnya:

- Connected feature nodes.
- Stacked specification sheets.
- Document layers.
- Small dependency graphs.
- Abstract modular planning blocks.

Pilih satu coherent visual motif.

Jangan menggunakan semuanya sekaligus.

Recommended motif: modular planning blocks yang tersusun dan terhubung menjadi satu structure.

Visualisasi konseptual:

            ┌──────────┐
            │ Document │
            └────┬─────┘
                 │
          ┌──────┴──────┐
          │             │
       Feature       Task
          │             │
       ───┴─────────────┘

Visual tersebut dapat diinterpretasikan menjadi refined geometric artwork atau subtle dimensional objects.

Gunakan Thinking Orbs, Affect UI, React Bits, Magic UI, Tuff UI, CUI, Sakani UI, dan sumber lainnya untuk mengevaluasi actual available visual patterns.

## 9.2 Placement

Pertimbangkan placement di:

- Hero background edges.
- Transition antara hero dan artifact showcase.
- Planning workflow showcase.
- Final CTA section.

Tidak wajib menempatkan decorative object di setiap section.

Pertahankan generous negative space.

Jangan menghalangi headline, composer, CTA, atau product demonstration.

## 9.3 Prohibited visual patterns

Jangan menggunakan:

- Random rotating cubes tanpa hubungan dengan produk.
- Generic AI sparkle.
- Excessive animated particles.
- Full-page aurora gradient.
- Unnecessary floating spheres.
- Fake dashboard widgets.
- Infinite background movement di seluruh halaman.
- Decorative 3D object yang tidak mempunyai visual relationship dengan Specenter.

Additional motion harus meningkatkan visual identity, bukan membuat website terasa seperti component showcase.

---

# 10. Redesign — Four Planning Artifacts

Existing heading:

“Four planning artifacts, generated from one idea”

Konsep section sudah benar, tetapi visual composition terlalu sederhana dan menyerupai empat generic cards.

Pertahankan keempat artifact yang sebenarnya:

1. Feature Canvas.
2. Product Requirements Document.
3. Acceptance Criteria.
4. Task Canvas.

Jangan mengganti Feature Canvas dengan Discovery.

Discovery merupakan planning stage.

## 10.1 User understanding objective

Setelah melihat section ini, visitor harus memahami:

- Feature Canvas menjelaskan apa yang akan dibangun.
- PRD menjelaskan requirements dan product behavior.
- Acceptance Criteria menjelaskan bagaimana menentukan bahwa sebuah fitur sudah memenuhi requirement.
- Task Canvas menjelaskan bagaimana pekerjaan implementasi dipecah dan diurutkan.

Jangan hanya menampilkan nama artifact.

## 10.2 Recommended visual direction

Gunakan editorial product showcase dengan visual relationship antar-artifact.

Visualisasi:

                    One project idea
                           │
           ┌───────────────┴───────────────┐
           │                               │
      FEATURE CANVAS                      PRD
      Actual node preview          Document preview
           │                               │
           └───────────────┬───────────────┘
                           │
      ACCEPTANCE CRITERIA             TASK CANVAS
      Structured criteria           Dependency graph

Ini merupakan conceptual composition, bukan instruksi menyalin ASCII menjadi final UI.

Gunakan hierarchy, connected composition, dan asymmetric visual balance apabila sesuai.

Jangan membuat empat white cards dengan icon, title, dan description yang identik.

Setiap artifact harus mempunyai distinctive visual preview berdasarkan actual Specenter UI.

Suggested content:

\*\*Feature Canvas\*\*  
“Organize what your app needs into modules, features, and subfeatures.”

\*\*PRD\*\*  
“Define the requirements and expected behavior in a structured specification.”

\*\*Acceptance Criteria\*\*  
“Describe the conditions each feature must satisfy.”

\*\*Task Canvas\*\*  
“Break the plan into implementation tasks and dependencies.”

Gunakan copy yang natural dan tidak berlebihan.

## 10.3 Motion behavior

Ketika section masuk viewport:

- Project idea diperkenalkan.
- Artifact previews muncul secara terarah.
- Optional connecting lines mengikuti sequence.
- Detail visual dalam preview dapat muncul secara ringan.

Jangan memaksa user menunggu animation sequence untuk membaca informasi.

Seluruh essential content tetap tersedia tanpa animation.

---

# 11. Redesign — How a Project Gets Planned

Existing section menggunakan deretan horizontal cards dengan copy yang kurang menjelaskan actual product workflow.

Jangan sekadar memperbaiki warna card.

Redesign cara workflow dikomunikasikan.

## 11.1 Proposed direction

Gunakan interactive product walkthrough dengan persistent visual preview dan navigable planning steps.

Desktop conceptual layout:

┌──────────────────────────┬───────────────────────────────┐
│ How planning works       │                               │
│                          │     ACTUAL PRODUCT PREVIEW    │
│ 01 Describe your idea    │                               │
│ 02 Clarify requirements  │     Current selected stage    │
│ 03 Choose a stack        │                               │
│ 04 Organize features     │     Realistic UI preview      │
│ 05 Generate specs/tasks  │                               │
│ 06 Hand off to an agent  │                               │
└──────────────────────────┴───────────────────────────────┘

Setiap step mempunyai meaningful preview, bukan icon generik.

Gunakan sticky preview atau controlled showcase apabila sesuai dengan riset component.

User dapat berpindah step secara eksplisit.

Scroll dapat mengaktifkan step berikutnya apabila tidak mengganggu natural scrolling.

Jangan melakukan scroll hijacking.

## 11.2 Suggested content

Heading:

“From an idea to an implementation plan.”

Step descriptions:

\*\*01 — Describe your idea\*\*  
Explain what you want to build in your own words.

\*\*02 — Clarify the requirements\*\*  
Answer discovery questions about users, scope, and priorities.

\*\*03 — Choose your stack\*\*  
Review suggested technologies or select your own.

\*\*04 — Organize features\*\*  
Shape your application's modules and feature hierarchy.

\*\*05 — Generate specifications and tasks\*\*  
Create the PRD, acceptance criteria, and implementation task plan.

\*\*06 — Hand off the plan\*\*  
Use the completed planning artifacts with your preferred coding agent.

Pastikan flow sesuai actual product capabilities.

Jangan mengklaim Specenter melakukan implementasi source code secara langsung.

## 11.3 Visual preview

Gunakan actual interface characteristics dari:

- Idea Composer.
- Discovery.
- Technology Stack.
- Feature Canvas.
- Specification Workspace.
- Implement/Export.

Setiap perubahan active stage dapat menggunakan:

- Crossfade.
- Subtle horizontal movement.
- Vertical reveal.
- Preview content transition.

Motion harus mempertahankan stable section dimensions.

Pada mobile gunakan compact step navigation atau natural vertical sequence.

Jangan memaksakan sticky desktop composition ke mobile.

---

# 12. Redesign — Animated AI Revision Demonstration

Existing heading:

“Edit the plan, not just the prompt”

Section ini mempunyai product value yang kuat.

Permasalahannya adalah static conversation dan diff yang tidak memperlihatkan actual experience.

Pertahankan general section purpose.

## 12.1 Conversation alignment

User message wajib berada di sebelah kanan.

Specenter assistant message berada di sebelah kiri.

Jangan menempatkan kedua message pada sisi yang sama.

Visualisasi:

                         ┌───────────────────────────┐
                         │ Add recurring expenses    │
                         │ to the product scope.     │
                         └───────────────────────────┘

  ┌────────────────────────────────────────┐
  │ Specenter                              │
  │ I've prepared a revision to the PRD.   │
  └────────────────────────────────────────┘

  ┌────────────────────────────────────────┐
  │ prd.md                                 │
  │                                        │
  │ − Recurring expenses are out of scope. │
  │ + Users can create recurring expenses. │
  │                                        │
  │ Apply changes       Discard            │
  └────────────────────────────────────────┘

## 12.2 Demo sequence

Implementasikan deterministic animation sequence:

1. User message mulai diketik.
2. User message selesai.
3. User message dikirim.
4. Specenter menunjukkan brief processing state.
5. Assistant response muncul.
6. Revision proposal ditampilkan.
7. Removed content menggunakan semantic deletion treatment.
8. Added content menggunakan semantic addition treatment.
9. Apply dan Discard controls tersedia sesuai existing demo behavior.
10. Demo dapat diulang melalui Replay.

Jangan menggunakan animated three-dot loading.

Pertahankan ZERO DOTS rule.

Gunakan restrained loading indicator atau readable processing text.

## 12.3 Product accuracy

Assistant harus menawarkan revision proposal sebelum perubahan diterapkan.

Jangan memperlihatkan AI langsung mengubah committed document tanpa review.

Gunakan wording seperti:

“I've prepared a revision that adds recurring expenses to the product scope.”

Jangan mengatakan perubahan sudah committed apabila masih berada pada proposal review.

Demo harus memperjelas value:

- User meminta perubahan dengan natural language.
- Specenter menyiapkan perubahan.
- User melihat diff.
- User menentukan Apply atau Discard.
- Accepted revision menjadi bagian dari version history.

Gunakan satu coherent demo project.

Jangan mencampurkan habit tracker dan expense tracker dalam satu scenario.

## 12.4 Animation quality

Gunakan reserved content height atau stable layout.

Jangan membuat section melompat-lompat ketika message muncul.

Jangan menjalankan actual AI generation.

Jangan mengonsumsi user AI usage.

Jangan memodifikasi actual user artifact.

Pause atau hentikan demo ketika tidak terlihat.

Jika user berinteraksi dengan demo, jangan otomatis reset di tengah interaction.

Reduced motion menampilkan meaningful completed state.

---

# 13. Coding Agent Showcase & Official Brand Assets

Existing section:

“Hand the plan to the agent you already use”

Pertahankan purpose section.

Perbaiki visual execution dan logo quality.

## 13.1 Official logo requirement

Gunakan genuine, recognizable brand assets untuk coding agents yang ditampilkan.

Termasuk existing agents seperti:

- Claude Code.
- OpenAI Codex.
- Cursor.
- Google Antigravity.
- OpenCode.
- GitHub Copilot.

Periksa official brand asset atau trustworthy verified icon source.

Jangan mengasumsikan generic provider logo selalu sama dengan product-specific logo.

Jangan menggunakan:

- Robot fallback.
- Sparkle fallback.
- Generic terminal icon sebagai pengganti logo resmi.
- Huruf pertama dari nama produk.
- Random SVG.
- AI-generated approximation.
- Hardcoded shape yang menyerupai logo tetapi tidak akurat.

Jika genuine product icon tidak tersedia atau tidak dapat diverifikasi, gunakan readable text-only presentation atau keluarkan item tersebut dari decorative showcase secara wajar.

Laporkan unavailable assets.

Jangan menghapus actual product support atau capability hanya karena logo belum tersedia.

## 13.2 Asset implementation

Prefer verified local SVG assets atau existing approved asset mechanism.

Perhatikan:

- License.
- Brand usage restrictions.
- Light/Dark visibility.
- Consistent optical sizing.
- Original proportions.
- Asset optimization.

Jangan memaksa seluruh logo menjadi cyan.

Jangan mengubah bentuk logo.

Jangan bergantung pada unreliable remote image requests untuk initial page rendering apabila aset dapat disimpan secara sah secara lokal.

## 13.3 Remove unwanted copy

Hapus standalone label atau pill “markdown” yang berada di tengah diagram handoff.

Pertahankan meaningful file names seperti:

- prd.md
- acceptance-criteria.md
- tasks/

Pertahankan Markdown sebagai export format apabila disebutkan dalam explanatory copy yang relevan.

Jangan menghapus actual Markdown functionality.

## 13.4 Visual refinement

Target composition:

   Specenter artifacts

   prd.md
   acceptance-criteria.md      ───────→      Genuine agent logos
   tasks/

Gunakan visual flow yang sederhana.

Optional subtle motion dapat memperlihatkan artifacts muncul dan berpindah menuju handoff destination.

Jangan menambahkan banyak unnecessary card borders.

Copy harus menjelaskan bahwa pengguna dapat membawa planning files ke coding agent mereka.

Jangan menyiratkan official partnership atau native integration yang belum tersedia.

---

# 14. Technology Stack Showcase — Curved Logo Composition

Existing heading:

“Plan with the stack you actually ship”

Existing section terlalu menyerupai technology catalog yang berisi rectangular cards dan generic labels.

Pengguna menginginkan visual presentation yang lebih expressive.

## 14.1 Required changes

- Gunakan genuine technology logos.
- Tampilkan nama technology.
- Hapus generic secondary description.
- Hapus label “Language”, “Framework”, “Runtime”, “Backend”, dan sejenisnya dari marketing showcase.
- Hapus letter-based placeholder icons.
- Jangan menggunakan robot atau sparkle sebagai fallback.
- Jangan mempertahankan rectangular horizontal card grid sebagai main composition.

Perubahan ini hanya berlaku pada landing marketing showcase.

Jangan menghapus meaningful technology categories dari actual Technology Stack Selection workspace.

## 14.2 Layout direction

Gunakan curved composition berbentuk arch seperti huruf kecil “n”.

Gunakan uploaded visual reference sebagai arah composition.

Conceptual layout:

                    PostgreSQL     Bun

              Next.js                   Supabase

         React                               Node.js

      TypeScript                               Docker

Logo dan nama technology menjadi fokus utama.

Gunakan subtle icon tile apabila diperlukan.

Jangan membungkus setiap technology dengan full-width rectangular card.

Slight rotation atau offset dapat digunakan untuk membangun visual character.

Jangan membuat logo terlalu miring hingga terlihat seperti berantakan.

## 14.3 Existing category interaction

Pertahankan existing technology showcase categories apabila tersedia:

- Web application.
- Mobile application.
- Backend / API.

Ketika category berubah:

- Logo composition diperbarui.
- Relevant technology examples muncul.
- Gunakan coordinated opacity dan position transition.
- Pertahankan stable section height.

Jangan menunjukkan seluruh technology list sebagai satu recommended stack.

Jangan menyiratkan seluruh technology compatible secara otomatis.

## 14.4 Motion

Gunakan restrained motion seperti:

- Staggered entrance.
- Small hover lift.
- Gentle settling movement.
- Smooth category transition.

Jangan membuat seluruh logo terus berputar atau melayang secara agresif.

Pada mobile, adaptasikan arch menjadi compact staggered composition yang tetap mempunyai visual relationship.

Jika arch penuh menyebabkan clipping, prioritaskan responsive usability.

---

# 15. Redesign — Workspace Capabilities

Existing section:

“The rest of the workspace”

Existing subtitle:

“Small things that make a plan survive contact with a real project.”

Section ini terasa seperti filler karena terdiri dari heading, generic copy, dan sekumpulan small cards.

Jangan mempertahankan struktur tersebut hanya dengan mengganti warna.

## 15.1 User value

Section harus menjawab:

“Setelah planning artifacts dibuat, apakah saya masih bisa mengelola dan mengubahnya dengan nyaman?”

Fokus pada meaningful capabilities yang belum dijelaskan secara cukup pada section sebelumnya.

Hindari repetition terhadap AI revision, version history, atau agent handoff apabila ketiganya sudah dijelaskan dengan baik sebelumnya.

## 15.2 Suggested replacement

Heading:

“Keep your plan organized as your project evolves.”

Supporting copy:

“Manage project details, review your specifications, and keep track of implementation progress in one workspace.”

Gunakan actual supported features.

Jangan mengarang capabilities baru.

## 15.3 Visual composition

Gunakan one coherent workspace composition sebagai focal point.

Conceptual layout:

             Keep your plan organized
               as your project evolves

       ┌───────────────────────────────────────┐
       │                                       │
       │       Actual workspace preview        │
       │                                       │
       │   Project navigation   Main content   │
       │                                       │
       └───────────────────────────────────────┘

     Resume your plan     Review changes     Track progress

Supporting capabilities harus mempunyai meaningful relationship terhadap preview.

Gunakan selected callout, visual annotation, atau accessible feature switching.

Jangan kembali ke enam generic cards dengan small icon dan dua baris teks.

Apabila setelah evaluasi section ternyata hanya mengulang informasi sebelumnya, kurangi kontennya atau gabungkan informasi yang relevan.

Jangan mempertahankan section panjang semata-mata untuk membuat landing lebih panjang.

---

# 16. Pricing Page — Visual & Content Refinement

Pertahankan approved monetization model:

- Free.
- Pro.
- Max.
- Monthly AI usage allowance.
- Optional one-time extra usage untuk eligible Pro dan Max subscribers.

Jangan mengubah business logic.

Jangan menetapkan final commercial configuration yang belum disetujui.

## 16.1 Pricing animation

Tambahkan restrained motion pada pricing content.

Recommended:

- Plan card entrance saat section masuk viewport.
- Subtle stagger.
- Smooth monthly/yearly toggle.
- Small indicator transition.
- Price content crossfade apabila data tersedia.
- Subtle interactive feedback pada CTA.

Jangan:

- Membuat pricing cards bounce.
- Menggunakan aggressive scale animation.
- Mengubah card dimensions setiap kali toggle berubah.
- Menampilkan fake numerical animation.
- Menggunakan motion yang mengganggu perbandingan plan.

Plan comparison harus tetap mudah dibaca.

Jangan mengubah selected billing cycle atau membuat purchase intent akibat animation.

## 16.2 Remove internal-note copy

Hapus tulisan berikut dari marketing presentation:

“Billed once a year. Annual pricing is not set yet. Monthly AI usage resets each month.”

Kalimat tersebut terlihat seperti internal implementation note.

Namun, penghapusan copy tidak boleh menyebabkan misleading commercial representation.

Jika annual pricing memang belum dikonfigurasi:

- Jangan mengarang annual price.
- Jangan mengarang annual discount.
- Jangan membuat yearly checkout palsu seolah tersedia.
- Pertahankan existing unavailable state atau tampilkan concise availability information apabila diperlukan untuk memahami control.

Informasi bahwa monthly AI allowance reset setiap bulan tetap tersedia pada relevant usage explanation.

Jangan menyembunyikan essential billing information.

---

# 17. Redesign — More Usage. Same Plan.

Existing section mempunyai konsep yang benar tetapi menggunakan layout generic text-left/cards-right.

Redesign section tersebut.

## 17.1 User understanding objective

Visitor harus langsung memahami:

- Subscription mempunyai monthly AI usage allowance.
- Monthly allowance digunakan terlebih dahulu.
- Active Pro dan Max subscribers dapat membeli extra usage.
- Extra usage merupakan one-time purchase.
- Tidak perlu upgrade subscription hanya untuk membeli applicable additional usage.
- Tidak ada automatic top-up.
- Tidak ada pay-as-you-go.

## 17.2 Suggested heading

“Need more AI usage?”

Suggested supporting copy:

“Add extra usage when you need it, without changing your subscription.”

Gunakan language yang natural.

Jangan membuat marketing claim berlebihan.

## 17.3 Recommended composition

Gunakan centered section introduction, visual usage explanation, dan package selection di bawahnya.

Conceptual layout:

                    Need more AI usage?

           Add extra usage without changing
                    your subscription.

       Monthly allowance ─────→ Purchased extra usage
         Used first                Used afterwards

        ┌───────────┐ ┌───────────┐ ┌───────────┐
        │ Package A │ │ Package B │ │ Package C │
        │           │ │           │ │           │
        │   Price   │ │   Price   │ │   Price   │
        └───────────┘ └───────────┘ └───────────┘

Gunakan actual configured package data.

Jangan hardcode hypothetical commercial values.

Jangan menciptakan recommended package atau savings badge tanpa actual supporting data.

Free users tidak boleh memperoleh purchase eligibility melalui perubahan visual.

Pertahankan existing checkout intent behavior.

---

# 18. Redesign — AI Usage Explanation

Existing AI usage section memberikan informasi yang benar, tetapi presentasinya terasa terlalu administratif.

User harus memahami practical consequence dari tindakan mereka.

Jangan hanya menampilkan:

- Manual editing.
- Artifact export.
- No AI usage.

Tanpa konteks manfaat.

## 18.1 Suggested heading

“What counts toward your AI usage?”

Suggested supporting copy:

“AI generation and revisions use your allowance. Reading, editing, and exporting your plan manually do not.”

## 18.2 Recommended composition

Gunakan dua clearly differentiated groups.

Conceptual layout:

               What counts toward your AI usage?

       Uses your allowance       Doesn't use your allowance

       Generate features         Read existing plans
       Generate PRDs             Edit documents manually
       Generate criteria         Manage tasks manually
       Generate tasks            Export your artifacts
       Request AI revisions

       Only AI-powered            Keep working without
       operations count.          consuming AI usage.

Gunakan actual billing rules.

Hindari per-row repetitive badges seperti “uses AI usage” dan “no AI usage” apabila group heading sudah menjelaskan kategori.

Jangan menggunakan banyak generic icon containers.

Visual distinction dapat dibangun melalui typography, layout, atau subtle grouping.

## 18.3 Essential takeaway

User harus memahami bahwa habisnya AI allowance tidak otomatis membuat seluruh workspace tidak dapat digunakan.

Manual editing, viewing, task management, dan export yang tersedia tetap dapat dilakukan tanpa AI usage deduction.

Jangan menyiratkan bahwa seluruh paid functionality menjadi gratis.

Jangan mengubah usage deduction logic.

---

# 19. Help Center — Featured Guides

Existing Featured Guides terlalu sederhana karena hanya berupa title dan arrow.

Redesign menjadi resource presentation yang mempunyai meaningful hierarchy.

## 19.1 Required content

Setiap featured guide harus mempunyai:

- Relevant category apabila membantu.
- Guide title.
- Concise description yang menjelaskan apa yang akan dipelajari.
- Meaningful navigation affordance.

Gunakan actual help articles.

Jangan membuat fake guide links.

Suggested composition:

┌─────────────────────────────────┐
│ GETTING STARTED                 │
│                                 │
│ Create your first project       │
│ Learn how to go from an idea    │
│ to your first planning session. │
│                                 │
│ Read guide →                    │
└─────────────────────────────────┘

Jangan membuat seluruh featured guides identik dengan generic icon cards.

Pertimbangkan:

- Satu prominent featured guide.
- Supporting guides dengan smaller hierarchy.
- Actual small product illustration apabila relevan.
- Clean editorial composition.

Jangan menambahkan fabricated reading time.

Reading time hanya boleh digunakan jika dihitung dari actual article content atau metadata yang tersedia.

Pertahankan existing Help Center search, categories, routing, dan article navigation.

## 19.2 Motion

Gunakan restrained hover feedback dan optional one-time reveal.

Jangan menambahkan decorative animation pada setiap article link.

---

# 20. Contact Page Refinement

## 20.1 Layout

Samakan outer content alignment dengan Pricing page.

Periksa:

- Heading horizontal position.
- Form container.
- Main content max-width.
- Responsive padding.
- Vertical section spacing.

Jangan mengubah form logic atau validation tanpa kebutuhan UI yang jelas.

## 20.2 Copy removal

Hapus tulisan berikut dari visible contact page:

“Do not include passwords, API keys, or payment card details.”

Jangan menggantinya dengan warning block lain yang tidak diminta.

Pertahankan existing input validation dan simulated submission behavior.

Jangan mengklaim contact message benar-benar dikirim apabila masih menggunakan frontend simulation.

---

# 21. Help Article Layout & Navigation Refinement

## 21.1 Layout structure

Existing Help Article mempunyai outer horizontal margins yang terlalu jauh dari browser edge.

Gunakan shared public content alignment berdasarkan Pricing page.

Pertahankan three-column structure apabila sesuai existing layout:

┌───────────────────────────────────────────────────────────┐
│ Navigation      Article content             On this page  │
│                                                           │
│ Getting started How AI usage works         Section 1      │
│ Planning        Article body               Section 2      │
│ Specifications                             Section 3      │
└───────────────────────────────────────────────────────────┘

Perbaiki outer gutter, column gap, dan available article width.

Jangan membuat sidebar terlalu besar.

Jangan mengorbankan readable article measure.

Pada smaller viewport, gunakan existing responsive navigation behavior atau adaptasi yang sesuai.

## 21.2 Scrollbar

Existing Help Article sidebar scrollbar mempunyai visible track/background yang tidak diinginkan.

Ubah menjadi:

- Transparent scrollbar track.
- Slim, visible thumb.
- Rounded thumb.
- Neutral thumb color.
- Appropriate Light/Dark treatment.

Gunakan browser-supported scrollbar styling.

Gunakan progressive enhancement apabila browser mempunyai different scrollbar capabilities.

Jangan menyembunyikan scrollbar sepenuhnya.

Jangan menghilangkan scroll functionality.

Jangan memaksakan scrollbar style tersebut secara global pada seluruh aplikasi jika perubahan hanya diperlukan pada Help Article.

## 21.3 Active article navigation

Existing selected article menggunakan colored pill atau badge-like background.

Hapus selected background wrapper.

Required appearance:

Default:

Create your first project

Active:

\*\*Create your first project\*\*

Active article menggunakan accent text color.

Jangan menambahkan:

- Colored pill.
- Rounded selected container.
- Active border.
- Large colored background.

Pertahankan keyboard focus treatment.

Terapkan visual consistency terhadap active article navigation dan relevant Table of Contents states.

Jangan merusak scroll-spy behavior apabila sudah tersedia.

---

# 22. Changelog — Stacking Scroll Experience

Existing Changelog visual secara umum sudah baik.

Jangan redesign keseluruhan halaman tanpa alasan.

Tambahkan premium scroll interaction yang sesuai dengan permintaan pengguna.

## 22.1 Desired behavior

Ketika user melakukan scroll:

- First changelog entry mencapai sticky position.
- Second entry bergerak dari bawah menuju atas.
- Second entry secara visual menutupi atau menggantikan first entry.
- Third entry bergerak menuju posisi yang sama.
- Sequence berlanjut secara natural.

Visualisasi:

STATE 1

┌─────────────────────┐
│ Release 01          │
│                     │
└─────────────────────┘
          ↓ scroll
┌─────────────────────┐
│ Release 02          │
└─────────────────────┘

STATE 2

┌─────────────────────┐
│ Release 01          │
│  ┌──────────────────┤
│  │ Release 02       │
│  │                  │
└──┴──────────────────┘

STATE 3

┌─────────────────────┐
│ Release 02          │
│  ┌──────────────────┤
│  │ Release 03       │
│  │                  │
└──┴──────────────────┘

Evaluasi researched stacking-card patterns.

Prefer native CSS sticky positioning dan minimal transform apabila dapat memenuhi visual requirement secara bersih.

Gunakan scroll-driven animation atau existing animation library apabila benar-benar diperlukan.

## 22.2 Usability constraints

- Jangan hijack scroll.
- Jangan mengunci halaman tanpa alasan.
- Jangan membuat user kehilangan akses terhadap release sebelumnya.
- Jangan menutupi interactive content sebelum dapat dibaca.
- Jangan membuat long release entry tidak dapat dibaca secara penuh.
- Jangan menyebabkan horizontal overflow.
- Jangan menyebabkan sticky elements bertabrakan dengan navbar.
- Jangan mengganggu changelog filters.
- Jangan membuat z-index yang memengaruhi unrelated overlays.

Jika release content terlalu tinggi untuk sticky behavior yang nyaman, gunakan natural scrolling atau per-entry fallback.

Pada mobile dan reduced-motion mode, gunakan simpler stacking atau natural list flow apabila lebih usable.

## 22.3 Badge cleanup

Untuk badge seperti:

- Feature.
- Improvement.
- Fix.

Hapus colored border treatment.

Pertahankan readable category text.

Gunakan restrained foreground color atau subtle borderless background apabila diperlukan.

Jangan menambahkan badge baru.

Jangan mengubah actual release categories.

---

# 23. FAQ Accordion Animation

Existing FAQ expansion terasa instant dan tidak mempunyai transition quality.

Tambahkan smooth accordion opening dan closing.

## 23.1 Desired motion

Closed:

What is Specenter?                          +

Opening:

What is Specenter?                          −

Answer container expands downward.

Answer text fades in dengan subtle downward reveal.

Closing melakukan reverse transition secara natural.

## 23.2 Motion recommendations

- Container expansion: sekitar 220–300ms.
- Text opacity transition: sekitar 150–220ms.
- Small vertical movement.
- Smooth easing.
- Icon transition yang restrained.

Gunakan actual accordion primitives yang sudah tersedia apabila sesuai.

Research shadcn, HeroUI, Affect UI, React Bits, dan existing dependencies sebelum membuat custom accordion.

Jangan mengganti accessible accordion dengan non-semantic clickable div.

Requirements:

- Keyboard navigation.
- Enter dan Space support.
- Correct expanded state.
- Accessible content relationships.
- Proper focus management.
- Dynamic content height.
- Rapid open/close interaction.
- Reduced-motion support.

Terapkan terhadap shared public FAQ components yang relevan.

Jangan membuat separate inconsistent accordion implementation pada Landing dan Pricing.

---

# 24. Global Light/Dark Theme Transition

Pengguna meminta perubahan Light/Dark mode yang lebih polished dan tidak instant.

Pertahankan existing global Appearance mechanism.

## 24.1 Research

Evaluasi:

- CSS semantic color transitions.
- View Transition API.
- Circular reveal.
- Animated theme toggle.
- Existing Magic UI theme transition patterns.
- Relevant components dari required research sources.

Pilih solusi berdasarkan compatibility dan actual implementation cost.

## 24.2 Preferred behavior

Gunakan refined theme transition yang cepat dan tidak mengganggu penggunaan aplikasi.

Recommended baseline:

- Surface and foreground color transition sekitar 200–300ms.
- Subtle sun/moon icon transition.
- Tidak ada full-screen flash.
- Tidak ada loading overlay.
- Tidak ada animation yang menghalangi input.

Circular reveal atau View Transition API boleh dipilih jika hasil research menunjukkan bahwa implementasinya lebih baik, kompatibel, dan tidak merusak SSR, accessibility, atau state continuity.

Jangan memaksakan efek tersebut hanya karena terlihat menarik.

Sediakan fallback.

## 24.3 State preservation

Theme switching tidak boleh:

- Reload page.
- Reset form input.
- Reset project selection.
- Reset canvas viewport.
- Reset editor selection.
- Restart AI mock operation.
- Restart video playback.
- Restart chat demo secara tidak diperlukan.
- Menghapus pending revision.
- Mengulang billing mutation.
- Mengubah scroll position secara tidak diinginkan.
- Mengubah current route.

Pertahankan Light, Dark, dan System appearance.

Hindari flash of incorrect theme ketika initial page load.

Jangan menerapkan blanket \`transition: all\` pada setiap element.

Jangan mengubah animation timing dari seluruh application components secara tidak sengaja.

Reduced-motion preference harus menghasilkan immediate atau minimally animated appearance transition.

---

# 25. Global Motion Quality Standards

Seluruh animation harus mengikuti coherent motion system.

Jangan membuat setiap section mempunyai animation style berbeda yang tidak saling berhubungan.

## 25.1 Motion hierarchy

| Motion category | Suggested duration |
|---|---|
| Hover feedback | 120–180ms |
| Small UI transition | 150–250ms |
| Accordion | 220–300ms |
| Theme transition | 200–350ms |
| Section reveal | 300–500ms |
| Hero entrance | 400–550ms |
| Headline replacement | 400–550ms |
| Decorative perimeter cycle | 6–10 detik |

Nilai tersebut merupakan guideline, bukan angka yang harus diterapkan secara mekanis.

Sesuaikan actual motion distance, information density, dan usability.

## 25.2 Performance

Prioritaskan compositor-friendly animation menggunakan transform dan opacity untuk relevant visual effects.

Layout animation hanya digunakan apabila memang diperlukan, seperti accordion expansion.

Hindari:

- Unnecessary animation loops.
- Excessive blur.
- Continuous large-area repaint.
- Unnecessary requestAnimationFrame loops.
- Multiple competing animation libraries.
- Heavy 3D runtime untuk decorative object sederhana.
- Timers yang terus berjalan setelah component unmount.
- Scroll event handler yang menyebabkan excessive work.
- Animation yang menyebabkan layout shift.

Pause offscreen animations apabila relevan.

Gunakan actual installed dependencies.

Jika dependency baru benar-benar diperlukan, evaluasi bundle cost, license, dan compatibility sebelum installation.

## 25.3 Accessibility

Wajib menghormati \`prefers-reduced-motion\`.

Untuk long-running auto-moving content, sediakan mekanisme pause, stop, atau hide yang sesuai.

Reduced motion tidak boleh membuat content menjadi kosong atau tidak dapat digunakan.

Decorative elements tidak boleh menerima focus secara tidak diperlukan.

Jangan membuat screen reader terus mengumumkan animated placeholder, decorative text, atau demo conversation.

Essential content harus tetap tersedia tanpa menunggu animation.

Jangan mengorbankan keyboard navigation atau visible focus indicators demi aesthetic.

## 25.4 ZERO DOTS

Pertahankan existing ZERO DOTS rule.

Jangan memperkenalkan:

- Animated three-dot loading.
- Decorative status dots.
- Ellipsis-only action menu.
- Unnecessary decorative pagination dots.
- Decorative middle-dot separators.

Functional punctuation, graph handles, radio controls, dan meaningful canvas marks tetap dipertahankan.

---

# 26. Content Quality & Anti-AI-Slop Review

Setiap modified section harus ditinjau dari perspektif first-time visitor.

Untuk setiap heading, description, dan visual, evaluasi:

1. Informasi apa yang pengguna dapatkan?
2. Apakah informasi tersebut membantu memahami Specenter?
3. Apakah visual memperjelas actual capability?
4. Apakah section mengulang informasi sebelumnya?
5. Apakah wording terdengar natural?
6. Apakah user memahami tindakan berikutnya?
7. Apakah copy membuat klaim yang belum tersedia?

Jangan hanya mengganti existing generic copy dengan generic copy lainnya.

Dilarang menambahkan:

- Fake statistics.
- Fake testimonials.
- Fake trusted-by logos.
- Fake ratings.
- Unsupported compatibility claims.
- Unsupported partnership claims.
- Generic AI marketing slogans.
- Placeholder marketing copy.
- Decorative eyebrow labels di setiap section.
- Excessive badges.
- Excessive icon containers.
- Card grids untuk seluruh landing.
- Generic bento grids tanpa meaningful product story.
- Random gradient.
- Excessive rounded containers.
- Unnecessary glassmorphism.
- Excessive shadows.
- Decorative visual yang tidak menjelaskan produk.

Design quality harus berasal dari:

- Typography.
- Composition.
- Information hierarchy.
- Intentional whitespace.
- Product-specific artwork.
- Actual product previews.
- Restrained motion.
- Clear copy.
- Consistent interaction.

---

# 27. Mandatory Implementation Order

Kerjakan sesuai urutan berikut.

Jangan melompat ke final polish ketika foundation belum stabil.

## Stage 01 — Visual Foundation

- White-first light theme.
- Semantic tokens.
- Public layout consistency.
- Navigation active-state cleanup.

Buat atomic commits sesuai logical change.

## Stage 02 — Component Research

- Periksa seluruh sembilan required sources.
- Evaluasi existing dependencies.
- Tentukan implementation patterns yang sesuai.
- Jangan membuat empty commit hanya untuk research.

## Stage 03 — Hero Experience

- Headline animation.
- Composer entrance.
- Composer perimeter.
- Typing placeholder.
- Hero copy cleanup.
- Decorative motif.
- Real workspace video.

Pisahkan atomic commits berdasarkan perubahan yang cohesive.

## Stage 04 — Planning Artifacts

- Redesign four-artifact showcase.
- Actual product previews.
- Meaningful copy.
- Purposeful animation.

## Stage 05 — Planning Workflow

- Redesign workflow presentation.
- Interactive stage navigation.
- Product previews.
- Responsive behavior.

## Stage 06 — AI Revision

- Right-aligned user message.
- Animated conversation.
- Animated diff.
- Accurate proposal lifecycle.
- Replay behavior.

## Stage 07 — Agent & Technology Showcase

- Verified brand assets.
- Coding agent showcase refinement.
- Remove standalone Markdown badge.
- Technology logo composition.
- Remove generic technology descriptions.

## Stage 08 — Workspace Capabilities

- Remove filler composition.
- Improve heading dan copy.
- Build meaningful visual showcase.
- Avoid duplicated product explanation.

## Stage 09 — Pricing

- Pricing animation.
- Remove unwanted internal-note copy.
- Extra usage redesign.
- AI usage explanation redesign.
- Preserve billing functionality.

## Stage 10 — Help & Contact

- Featured guides redesign.
- Contact layout alignment.
- Contact copy cleanup.
- Help Article layout.
- Transparent scrollbar track.
- Text-only active navigation.

## Stage 11 — Changelog

- Stacking scroll behavior.
- Badge border removal.
- Responsive fallback.

## Stage 12 — Global Interaction Refinement

- FAQ transition.
- Light/Dark theme transition.
- Reduced-motion consistency.
- Animation lifecycle cleanup.

## Stage 13 — Final Verification

- Relevant regression tests.
- Type checking.
- Linting.
- Formatting.
- Production build.
- Git diff review.
- Atomic commit audit.
- Final implementation report.

Jangan membuat stage tambahan yang memperluas scope secara otomatis.

---

# 28. Verification Requirements

Gunakan actual scripts yang tersedia pada package.json.

Jalankan verification yang relevan sebelum setiap atomic commit.

Pada akhir seluruh pekerjaan, jalankan existing repository quality commands, apabila tersedia:

- \`pnpm typecheck\`
- \`pnpm lint\`
- \`pnpm format:check\`
- \`pnpm test\`
- \`pnpm build\`

Periksa actual \`pnpm check\` behavior sebelum menggunakannya sebagai pengganti individual commands.

Jangan mengasumsikan \`pnpm check\` mencakup production build.

Jangan:

- Disable TypeScript strictness.
- Disable lint.
- Menghapus failing tests.
- Mengganti meaningful assertions dengan trivial tests.
- Menyembunyikan genuine errors.
- Mengarang hasil verification.

Tambahkan focused tests terhadap meaningful changed behavior apabila diperlukan.

Contohnya:

- Typing placeholder tidak mengubah actual composer input.
- Theme transition tidak mereset application state.
- FAQ tetap dapat digunakan dengan keyboard.
- Pricing toggle tidak mengubah purchase intent secara tidak sengaja.
- Help navigation tetap mengarah ke actual article.
- Reduced-motion preferences menghasilkan usable UI.

Task ini tidak meminta pengulangan comprehensive F26 browser QA terhadap seluruh Specenter.

Namun, targeted visual verification terhadap modified UI diperbolehkan dan diperlukan apabila environment mendukungnya.

Workspace video recording memerlukan actual browser interaction.

Jangan melakukan broad unrelated bug hunting atau redesign pada user/admin application.

---

# 29. Responsive Verification

Modified public UI harus tetap usable pada representative viewport:

- Desktop: 1440 × 900.
- Tablet: 768 × 1024.
- Mobile: 390 × 844.

Tambahkan robustness checks apabila relevan:

- 1920 × 1080.
- 1280 × 800.
- 1024 × 768.
- 320 × 568.
- 430 × 932.

Perhatikan khusus:

- Animated headline wrapping.
- Composer width.
- Video aspect ratio.
- Artifact showcase.
- Sticky workflow preview.
- Curved technology logos.
- Pricing cards.
- Help Article navigation.
- Changelog stacking.
- FAQ expansion.
- Theme transition.

Jangan mengklaim responsive verification telah dilakukan jika hanya membaca source code.

---

# 30. Definition of Done

Task dianggap selesai apabila:

- Light mode mempunyai white-first visual identity.
- Existing cyan brand accent tetap recognizable.
- Public page outer alignment konsisten.
- Active navigation menggunakan text color, bukan decorative border atau pill.
- Hero composer mempunyai entrance animation.
- Composer mempunyai subtle animated perimeter.
- Placeholder mempunyai typing/deleting behavior.
- Hero headline mempunyai vertical replacement transition.
- Hero menggunakan real workspace video atau blocker recording dilaporkan secara eksplisit.
- Decorative motion mempunyai hubungan dengan software planning.
- Four planning artifacts mempunyai meaningful visual presentation.
- Planning workflow menjelaskan actual user journey.
- AI revision showcase mempunyai animated conversation dan diff.
- User chat bubble berada di sebelah kanan.
- Coding agent dan technology logos menggunakan verified assets.
- Technology showcase tidak lagi berupa generic descriptive card grid.
- Technology logos mengikuti curved composition yang responsive.
- Workspace capabilities section tidak lagi terasa sebagai filler.
- Pricing mempunyai restrained motion.
- Extra usage section menjelaskan purchasing model secara jelas.
- AI usage section menjelaskan practical consequences untuk user.
- Unwanted copy dihapus.
- Featured guides lebih informative dan visually engaging.
- Contact mengikuti shared public layout.
- Help Article mempunyai transparent scrollbar track.
- Help Article active navigation tidak memakai colored pill.
- Changelog mempunyai usable stacking interaction.
- Changelog badges tidak mempunyai colored borders.
- FAQ mempunyai smooth expansion dan collapse.
- Theme switching mempunyai polished transition.
- Reduced-motion users tetap memperoleh usable experience.
- Existing frontend functionality tetap bekerja.
- Tidak ada real backend integration.
- Tidak ada unrelated architecture changes.
- Setiap logical code change mempunyai atomic commit.
- Relevant verification telah dilakukan dan dilaporkan.

---

# 31. Final Implementation Report

Setelah pekerjaan selesai, berikan final report yang factual dan terstruktur.

## A. Implementation summary

Jelaskan perubahan yang benar-benar diimplementasikan.

Jangan hanya menulis “UI improved” atau “animations enhanced”.

## B. Component research results

Berikan tabel:

| Source | Component/pattern inspected | Used or rejected | Reason |
|---|---|---|---|

Sertakan actual source URLs untuk selected components.

Laporkan source yang tidak dapat diakses.

Jangan mengarang hasil research.

## C. UI changes by page

Laporkan perubahan terhadap:

- Global design system.
- Landing.
- Pricing.
- Help Center.
- Help Article.
- Contact.
- Changelog.
- FAQ.
- Appearance.

## D. Motion implementation

Jelaskan actual motion patterns yang dipilih, lifecycle behavior, dan reduced-motion treatment.

## E. Product demonstration

Laporkan:

- Actual video asset.
- Recording source.
- Video duration.
- Format.
- Playback behavior.
- Poster behavior.
- Blocker apabila tersedia.

Jangan mengklaim video selesai apabila hanya static preview.

## F. Dependency changes

Laporkan package yang benar-benar ditambahkan atau diubah.

Jelaskan alasan dan relevant component yang membutuhkannya.

Jika tidak ada dependency baru, katakan demikian.

## G. Atomic commit history

Berikan tabel:

| Commit hash | Commit message | Logical changes |
|---|---|---|

Gunakan actual Git commit history.

Jangan mengarang hash atau commit message.

## H. Verification

Laporkan actual command results.

Bedakan:

- Passed.
- Failed.
- Not run.
- Blocked.

Jangan menyamakan not run dengan passed.

## I. Remaining limitations

Laporkan:

- Unavailable assets.
- Unavailable component sources.
- Recording limitations.
- Verified compatibility limitations.
- Unresolved issues.

Jangan menutupi unfinished work.

Jangan otomatis membuat roadmap baru, phase lanjutan, atau additional scope.

---

# 32. Final Instruction

Execute the implementation, not merely provide recommendations.

Inspect the actual repository, research appropriate reusable components, adapt them to Specenter's existing architecture, implement the requested UI refinements, verify relevant behavior, and create atomic commits throughout the process.

Do not optimize for the number of animations, components, or files changed.

Optimize for visual quality, clarity, product understanding, maintainability, accessibility, and a cohesive premium SaaS experience.

The final result must look like Specenter — not Magic UI, not React Bits, not HeroUI, not Relume, not Hostinger, and not a generic AI-generated SaaS template.

Preserve existing functionality.

Stay frontend-only.

Commit every logical code change atomically.

Do not fabricate research, implementation results, test results, or completion claims.
