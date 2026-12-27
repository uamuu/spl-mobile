
/* ==================================================
   SPL MEMBERS — CUSTOMER ANALYTICS
   THEME MANAGEMENT SYSTEM
   File: js/theme.js
   Version: 1.0
================================================== */

"use strict";

const ThemeManager = (() => {

    /* ==============================================
       01. CONFIGURATION
    ============================================== */

    const STORAGE_KEY = "spl_appearance";

    const root = document.documentElement;

    const systemTheme = window.matchMedia(
        "(prefers-color-scheme: dark)"
    );

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    );

    let transitionTimer = null;


    /* ==============================================
       02. AVAILABLE THEMES
    ============================================== */

    const THEMES = [

        {
            id: "enterprise",
            name: "Premium Enterprise",
            description: "น้ำเงินเข้มและทอง",
            mode: "light",
            colors: [
                "#14223C",
                "#DCB34E",
                "#F3F5F9",
                "#FFFFFF"
            ]
        },

        {
            id: "minimal",
            name: "Modern Minimal",
            description: "เรียบง่ายและทันสมัย",
            mode: "light",
            colors: [
                "#3869D4",
                "#8DB3F2",
                "#EDF2F9",
                "#FFFFFF"
            ]
        },

        {
            id: "dark",
            name: "Dark Intelligence",
            description: "โหมดมืดระดับพรีเมียม",
            mode: "dark",
            colors: [
                "#080F1A",
                "#EAC34F",
                "#0D1522",
                "#1B283A"
            ]
        },

        {
            id: "ocean",
            name: "Ocean Blue",
            description: "น้ำเงินและฟ้า สบายตา",
            mode: "light",
            colors: [
                "#103D63",
                "#269ED1",
                "#EAF4FA",
                "#FFFFFF"
            ]
        },

        {
            id: "emerald",
            name: "Emerald",
            description: "สีเขียว สุขุม",
            mode: "light",
            colors: [
                "#123D35",
                "#28A780",
                "#EDF5F1",
                "#FFFFFF"
            ]
        },

        {
            id: "purple",
            name: "Midnight Purple",
            description: "ม่วงเข้มและลาเวนเดอร์",
            mode: "dark",
            colors: [
                "#100D1C",
                "#AE8AF1",
                "#181425",
                "#282139"
            ]
        },

        {
            id: "system",
            name: "System Default",
            description: "เปลี่ยนตามการตั้งค่าอุปกรณ์",
            mode: "auto",
            colors: [
                "#FFFFFF",
                "#CBD5E1",
                "#64748B",
                "#14223C"
            ]
        }

    ];


    /* ==============================================
       03. DEFAULT SETTINGS
    ============================================== */

    const DEFAULT_SETTINGS = Object.freeze({

        theme: "enterprise",

        fontScale: 1,

        animations: true,

        accent: null

    });


    /* ==============================================
       04. VALIDATION
    ============================================== */

    function isValidTheme(theme) {

        return THEMES.some(
            item => item.id === theme
        );

    }


    function isValidColor(color) {

        return (

            typeof color === "string" &&

            /^#[0-9A-Fa-f]{6}$/.test(color)

        );

    }


    function normalizeFontScale(value) {

        const number = Number(value);

        if (!Number.isFinite(number)) {

            return DEFAULT_SETTINGS.fontScale;

        }

        return Math.min(
            1.3,
            Math.max(0.85, number)
        );

    }


    function validateSettings(data) {

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {

            return { ...DEFAULT_SETTINGS };

        }

        return {

            theme: isValidTheme(data.theme)

                ? data.theme

                : DEFAULT_SETTINGS.theme,

            fontScale: normalizeFontScale(
                data.fontScale ?? 1
            ),

            animations:

                typeof data.animations === "boolean"

                    ? data.animations

                    : DEFAULT_SETTINGS.animations,

            accent: isValidColor(data.accent)

                ? data.accent

                : null

        };

    }


    /* ==============================================
       05. LOAD SAVED SETTINGS
    ============================================== */

    function loadSettings() {

        try {

            const saved = localStorage.getItem(
                STORAGE_KEY
            );

            if (!saved) {

                return { ...DEFAULT_SETTINGS };

            }

            return validateSettings(
                JSON.parse(saved)
            );

        } catch (error) {

            console.warn(

                "[ThemeManager] Cannot load settings:",

                error

            );

            return { ...DEFAULT_SETTINGS };

        }

    }


    let settings = loadSettings();


    /* ==============================================
       06. SAVE SETTINGS
    ============================================== */

    function saveSettings() {

        try {

            localStorage.setItem(

                STORAGE_KEY,

                JSON.stringify(settings)

            );

            return true;

        } catch (error) {

            console.warn(

                "[ThemeManager] Cannot save settings:",

                error

            );

            return false;

        }

    }


    /* ==============================================
       07. RESOLVE ACTIVE THEME
    ============================================== */

    function resolveTheme() {

        if (settings.theme === "system") {

            return systemTheme.matches

                ? "dark"

                : "minimal";

        }

        return settings.theme;

    }


    function getActiveTheme() {

        return resolveTheme();

    }


    /* ==============================================
       08. COLOR UTILITIES
    ============================================== */

    function hexToRgb(hex) {

        if (!isValidColor(hex)) {

            return null;

        }

        return {

            r: parseInt(hex.slice(1, 3), 16),

            g: parseInt(hex.slice(3, 5), 16),

            b: parseInt(hex.slice(5, 7), 16)

        };

    }


    function getContrastColor(hex) {

        const rgb = hexToRgb(hex);

        if (!rgb) {

            return "#FFFFFF";

        }

        function linearize(value) {

            const channel = value / 255;

            return channel <= 0.04045

                ? channel / 12.92

                : Math.pow(
                    (channel + 0.055) / 1.055,
                    2.4
                );

        }

        const luminance =

            0.2126 * linearize(rgb.r) +

            0.7152 * linearize(rgb.g) +

            0.0722 * linearize(rgb.b);

        const whiteContrast =

            1.05 / (luminance + 0.05);

        const blackContrast =

            (luminance + 0.05) / 0.05;

        return whiteContrast >= blackContrast

            ? "#FFFFFF"

            : "#000000";

    }


    function mixColors(color1, color2, ratio) {

        const first = hexToRgb(color1);

        const second = hexToRgb(color2);

        if (!first || !second) {

            return color1;

        }

        const mix = Math.min(
            1,
            Math.max(0, ratio)
        );

        const r = Math.round(

            first.r * (1 - mix) +

            second.r * mix

        );

        const g = Math.round(

            first.g * (1 - mix) +

            second.g * mix

        );

        const b = Math.round(

            first.b * (1 - mix) +

            second.b * mix

        );

        return "#" + [r, g, b]

            .map(value =>

                value.toString(16).padStart(2, "0")

            )

            .join("");

    }


    /* ==============================================
       09. APPLY CUSTOM ACCENT COLOR
    ============================================== */

    function applyAccent() {

        const properties = [

            "--accent",

            "--accent-soft",

            "--on-accent",

            "--chart-primary"

        ];

        properties.forEach(property => {

            root.style.removeProperty(property);

        });

        if (!isValidColor(settings.accent)) {

            return;

        }

        const activeTheme = resolveTheme();

        const isDark =

            activeTheme === "dark" ||

            activeTheme === "purple";

        const surface = isDark

            ? "#182233"

            : "#FFFFFF";

        root.style.setProperty(

            "--accent",

            settings.accent

        );

        root.style.setProperty(

            "--accent-soft",

            mixColors(
                settings.accent,
                surface,
                0.85
            )

        );

        root.style.setProperty(

            "--on-accent",

            getContrastColor(settings.accent)

        );

        root.style.setProperty(

            "--chart-primary",

            settings.accent

        );

    }


    /* ==============================================
       10. UPDATE BROWSER THEME COLOR
    ============================================== */

    function updateBrowserColor() {

        let meta = document.querySelector(

            'meta[name="theme-color"]'

        );

        if (!meta) {

            meta = document.createElement("meta");

            meta.name = "theme-color";

            document.head.appendChild(meta);

        }

        const color = getComputedStyle(root)

            .getPropertyValue("--sidebar")

            .trim();

        meta.setAttribute(

            "content",

            color || "#14223C"

        );

    }


    /* ==============================================
       11. ANIMATION PREFERENCES
    ============================================== */

    function animationsEnabled() {

        return (

            settings.animations &&

            !reducedMotion.matches

        );

    }


    function startThemeTransition() {

        clearTimeout(transitionTimer);

        if (!animationsEnabled()) {

            root.classList.remove(
                "theme-changing"
            );

            return;

        }

        root.classList.add("theme-changing");

        transitionTimer = setTimeout(() => {

            root.classList.remove(
                "theme-changing"
            );

        }, 400);

    }


    /* ==============================================
       12. APPLY SETTINGS
    ============================================== */

    function apply(options = {}) {

        const {

            transition = false,

            persist = false

        } = options;

        const activeTheme = resolveTheme();

        if (transition) {

            startThemeTransition();

        }

        root.dataset.theme = activeTheme;

        root.dataset.animation =

            animationsEnabled()

                ? "on"

                : "off";

        root.style.setProperty(

            "--font-scale",

            settings.fontScale

        );

        applyAccent();

        updateBrowserColor();

        if (persist) {

            saveSettings();

        }

        document.dispatchEvent(

            new CustomEvent("spl:themechange", {

                detail: {

                    ...settings,

                    activeTheme,

                    effectiveAnimations:

                        animationsEnabled()

                }

            })

        );

    }


    /* ==============================================
       13. CHANGE THEME
    ============================================== */

    function setTheme(theme) {

        if (!isValidTheme(theme)) {

            console.warn(

                "[ThemeManager] Invalid theme:",

                theme

            );

            return false;

        }

        if (settings.theme === theme) {

            return true;

        }

        settings.theme = theme;

        settings.accent = null;

        apply({

            transition: true,

            persist: true

        });

        return true;

    }


    /* ==============================================
       14. CHANGE ACCENT COLOR
    ============================================== */

    function setAccent(color) {

        if (color === null || color === "") {

            settings.accent = null;

        } else if (isValidColor(color)) {

            settings.accent = color;

        } else {

            return false;

        }

        apply({

            transition: true,

            persist: true

        });

        return true;

    }


    /* ==============================================
       15. CHANGE FONT SIZE
    ============================================== */

    function setFontScale(value) {

        settings.fontScale =

            normalizeFontScale(value);

        apply({

            persist: true

        });

        return settings.fontScale;

    }


    /* ==============================================
       16. ENABLE / DISABLE ANIMATIONS
    ============================================== */

    function setAnimations(enabled) {

        if (typeof enabled !== "boolean") {

            return false;

        }

        settings.animations = enabled;

        if (!enabled) {

            clearTimeout(transitionTimer);

            root.classList.remove(
                "theme-changing"
            );

        }

        apply({

            persist: true

        });

        return true;

    }


    /* ==============================================
       17. GET SETTINGS
    ============================================== */

    function getSettings() {

        return {

            ...settings

        };

    }


    function getThemes() {

        return THEMES.map(theme => ({

            ...theme,

            colors: [...theme.colors]

        }));

    }


    function getThemeInfo(themeId) {

        const theme = THEMES.find(

            item => item.id === themeId

        );

        if (!theme) {

            return null;

        }

        return {

            ...theme,

            colors: [...theme.colors]

        };

    }


    /* ==============================================
       18. GET COMPUTED THEME COLORS
       For Chart.js and analytics components
    ============================================== */

    function getColors() {

        const style = getComputedStyle(root);

        function read(name) {

            return style

                .getPropertyValue(name)

                .trim();

        }

        return {

            primary: read("--primary"),

            accent: read("--accent"),

            background: read("--background"),

            surface: read("--surface"),

            text: read("--text"),

            textSecondary: read("--text-secondary"),

            border: read("--border"),

            success: read("--success"),

            warning: read("--warning"),

            danger: read("--danger"),

            chartPrimary: read("--chart-primary"),

            chartSecondary: read("--chart-secondary"),

            chartTertiary: read("--chart-tertiary"),

            chartGrid: read("--chart-grid"),

            gold: read("--gold"),

            platinum: read("--platinum"),

            diamond: read("--diamond")

        };

    }


    /* ==============================================
       19. RESET SETTINGS
    ============================================== */

    function reset() {

        settings = {

            ...DEFAULT_SETTINGS

        };

        apply({

            transition: true,

            persist: true

        });

        return getSettings();

    }


    /* ==============================================
       20. SYSTEM THEME DETECTION
    ============================================== */

    function handleSystemThemeChange() {

        if (settings.theme === "system") {

            apply({

                transition: true

            });

        }

    }


    function handleReducedMotionChange() {

        apply();

    }


    if (
        typeof systemTheme.addEventListener === "function"
    ) {

        systemTheme.addEventListener(

            "change",

            handleSystemThemeChange

        );

        reducedMotion.addEventListener(

            "change",

            handleReducedMotionChange

        );

    } else {

        systemTheme.addListener(

            handleSystemThemeChange

        );

        reducedMotion.addListener(

            handleReducedMotionChange

        );

    }


    /* ==============================================
       21. SYNC BETWEEN BROWSER TABS
    ============================================== */

    window.addEventListener("storage", event => {

        if (

            event.key !== STORAGE_KEY &&

            event.key !== null

        ) {

            return;

        }

        settings = loadSettings();

        apply({

            transition: true

        });

    });


    /* ==============================================
       22. INITIALIZATION
    ============================================== */

    apply();


    /* ==============================================
       23. PUBLIC API
    ============================================== */

    return Object.freeze({

        setTheme,

        setAccent,

        setFontScale,

        setAnimations,

        getSettings,

        getThemes,

        getThemeInfo,

        getActiveTheme,

        getColors,

        animationsEnabled,

        reset

    });

})();


/* Make available to other JavaScript files */

window.ThemeManager = ThemeManager;


/* ==================================================
   END OF THEME.JS
================================================== */
