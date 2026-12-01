# NativeUIcomponentsfor

About 210 components, compiled to machine code with no browser or runtime inside. Windows, macOS, Linux and the web, from one C99 codebase.

[Get started](https://yappologistic.github.io/CUI/#/guide/getting-started) [Browse components](https://yappologistic.github.io/CUI/#/components)

`$git clone https://github.com/yappologistic/CUI`

OverviewEditorDataPlanningAssistantCharts

PreviewCode

- ~-4098components
- ~-5393 KBa complete app
- < 0.25 msper frame
- Win · Mac · Linux · Webone C99 codebase
- 0dependencies

01

## Everything a desktop app needs

Not a box of primitives: complete components, designed together, that look finished without styling. Each tile below is running; click into one and use it.

[Browse all components](https://yappologistic.github.io/CUI/#/components)

### Data grid

Thousands of rows, sorting, filters and spreadsheet selection.

[Docs](https://yappologistic.github.io/CUI/#/c/data-grid-and-filter-bar)

### Command palette

Fuzzy search with groups and shortcuts.

[Docs](https://yappologistic.github.io/CUI/#/c/command-palette)

### Node editor

Pan, zoom and wire nodes together.

[Docs](https://yappologistic.github.io/CUI/#/c/node-editor)

### Property inspector

Typed editors in folding groups.

[Docs](https://yappologistic.github.io/CUI/#/c/property-inspector)

### Charts

Lines, bars, donuts and a dozen more.

[Docs](https://yappologistic.github.io/CUI/#/c/charts)

### Chat

Bubbles, replies and reactions.

[Docs](https://yappologistic.github.io/CUI/#/c/chat)

02

## Your interface is plain C

Components are functions that draw themselves and return what happened. Your variables are the state, and the whole screen is described again every frame, so there is nothing to keep in sync.

[How immediate mode works](https://yappologistic.github.io/CUI/#/guide/getting-started/how-immediate-mode-works)

```
#include <cui/cui.h>
#include <cui/cui_app.h>

int main(void) {
    cui_app *app = cui_app_create(&(cui_app_desc){ .title = "My app" });
    if (!app) return 1;
    bool notify = true;
    int clicks = 0;
    while (cui_app_frame(app)) {
        cui_ctx *ui = cui_app_ui(app);
        cui_column(ui, .pad = 24, .gap = 12) {
            cui_heading(ui, "Welcome", 2);
            cui_switch(ui, "Email me when a build fails", &notify);
            if (cui_button(ui, "Count", .variant = CUI_BUTTON_PRIMARY)) clicks++;
            cui_textf(ui, "Clicked %d times", clicks);
        }
    }
    cui_app_destroy(app);
    return 0;
}
```

03

## Make it yours

Light and dark, eight accents, and semantic tokens your own drawing follows too. Try them on a live page of components.

[Theming](https://yappologistic.github.io/CUI/#/guide/theming)

LightDark

PreviewCode

04

## Small, fast and careful

Native apps should start instantly and stay out of the way. These are the numbers and rules CUI is held to.

[Design principles](https://yappologistic.github.io/CUI/#/guide/design)

- ### 0.1 to 0.25 ms a frame


A full screen builds, lays out and paints in a fraction of a millisecond. An idle app uses no CPU.

- ### About 250 KB


That is a complete app, window and fonts included. CUI draws its own components, so there is no browser, no runtime and no dependency to ship.

- ### Win32, Cocoa and X11


Or SDL2 and GLFW, drawn with OpenGL or the software renderer. The core only emits triangles, so your own renderer works too.

- ### Keyboard and reduced motion


Controls take Tab, Enter, Space and the arrow keys, and each component page lists its keys. Every animation has a reduced motion path, and text meets 4.5:1 contrast.


05

## Learn it in an afternoon

Six short guides take you from your first window to your own components and your own renderer.

[Start with the first guide](https://yappologistic.github.io/CUI/#/guide/getting-started)

- [01Getting startedBuild CUI, open a window and learn the frame loop.Read](https://yappologistic.github.io/CUI/#/guide/getting-started)
- [02LayoutRows, columns, sizes, grids, scrolling and split views.Read](https://yappologistic.github.io/CUI/#/guide/layout)
- [03ThemingLight and dark, eight accents, tokens, fonts and motion.Read](https://yappologistic.github.io/CUI/#/guide/theming)
- [04Custom componentsDraw your own components with the same tools.Read](https://yappologistic.github.io/CUI/#/guide/custom-components)
- [05IntegrationBring your own window, input and renderer.Read](https://yappologistic.github.io/CUI/#/guide/integration)
- [06Design principlesThe rules every component follows.Read](https://yappologistic.github.io/CUI/#/guide/design)

## Start with one window

Build CUI, open a window and draw your first components in a few minutes.

[Get started](https://yappologistic.github.io/CUI/#/guide/getting-started) [Source on GitHub](https://github.com/yappologistic/CUI)

Photograph: Ansel Adams, _The Tetons and the Snake River_, 1942\. U.S. National Archives, public domain.