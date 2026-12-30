import type { ZudokuConfig } from "zudoku";
import { Mermaid } from "zudoku/mermaid";
import { userGuideNav, developerGuideNav } from "./src/generated-nav";
import { generatedApis } from "./src/generated-apis";
import GitHubDropdown from "./src/components/GitHubDropdown";
import ApiSwitcher from "./src/components/ApiSwitcher";
import VpatReport from "./src/components/VpatReport";
import pkg from "./package.json";
import "./src/styles.css";

const version = pkg.version;

const config: ZudokuConfig = {
  canonicalUrlOrigin: "https://docs.primebrick.dev",
  metadata: {
    title: "%s | PrimeBrick Docs",
    defaultTitle: "PrimeBrick Docs — Open-Source Backoffice Framework",
    description:
      "PrimeBrick documentation: self-hosted open-source backoffice framework on TypeScript, Express, SvelteKit and PostgreSQL. Guides, API reference and architecture.",
    favicon: "/favicon.svg",
  },
  site: {
    title: "PrimeBrick Docs",
    logo: {
      src: { light: "/logo-light.svg", dark: "/logo-dark.svg" },
      alt: "PrimeBrick",
      width: "170px",
      href: "https://primebrick.dev",
    },
    sidebar: {
      collapsible: true,
      toggleVisibility: "hover",
      togglePosition: "center",
    },
    footer: {
      position: "center",
      social: [
        { icon: "github", href: "https://github.com/michaelsogos" },
      ],
      copyright: `© ${new Date().getFullYear()} PrimeBrick. MIT License. v${version}`,
      logo: {
        src: { light: "/logo-light.svg", dark: "/logo-dark.svg" },
        alt: "PrimeBrick",
        width: "170px",
      },
    },
  },
  theme: {
    light: {
      background: "#ffffff",
      foreground: "#1f2937",
      card: "#ffffff",
      cardForeground: "#0f172a",
      popover: "#ffffff",
      popoverForeground: "#0f172a",
      primary: "#0ea5e9",
      primaryForeground: "#ffffff",
      secondary: "#f8fafc",
      secondaryForeground: "#0f172a",
      muted: "#f8fafc",
      mutedForeground: "#6b7280",
      accent: "#0ea5e9",
      accentForeground: "#ffffff",
      destructive: "#ef4444",
      destructiveForeground: "#ffffff",
      border: "#e5e7eb",
      input: "#e5e7eb",
      ring: "#0ea5e9",
      radius: "0.5rem",
    },
    dark: {
      background: "#020617",
      foreground: "#cbd5e1",
      card: "#0f172a",
      cardForeground: "#f8fafc",
      popover: "#0f172a",
      popoverForeground: "#f8fafc",
      primary: "#38bdf8",
      primaryForeground: "#0c4a6e",
      secondary: "#1e293b",
      secondaryForeground: "#f8fafc",
      muted: "#1e293b",
      mutedForeground: "#94a3b8",
      accent: "#38bdf8",
      accentForeground: "#0c4a6e",
      destructive: "#ef4444",
      destructiveForeground: "#ffffff",
      border: "#1e293b",
      input: "#1e293b",
      ring: "#38bdf8",
      radius: "0.5rem",
    },
  },
  header: {
    themeSwitcher: {
      enabled: true,
    },
    navigation: [
      { label: "Contact", to: "https://primebrick.dev/en/contact", target: "_blank" },
      { label: "MIT License", to: "https://opensource.org/license/MIT", target: "_blank" },
    ],
    placements: {
      navigation: "end",
      auth: "end",
    },
  },
  slots: {
    "head-navigation-end": () => <GitHubDropdown />,
    "navigation-before": () => <ApiSwitcher />,
  },
  // Top bar = the two reader worlds plus the two fundamental tools.
  // Sidebar trees for the worlds are generated from the synced pages
  // (scripts/generate-nav.mjs, worlds declared in scripts/repos.mjs);
  // the hand-written sections below are assigned to a world here.
  navigation: [
    {
      type: "category",
      label: "User Guide",
      icon: "book-open",
      items: [
        { type: "filter", placeholder: "Filter user guide..." },
        {
          type: "category",
          label: "Start Here",
          icon: "sparkles",
          items: [
            "getting-started/introduction",
            "getting-started/collaboration",
          ],
        },
        { type: "separator" },
        ...userGuideNav,
        { type: "separator" },
        {
          type: "category",
          label: "Admin & Compliance",
          icon: "shield-check",
          items: [
            "getting-started/compliance-assessment",
            "getting-started/authentication-mfa",
            "getting-started/security-posture",
            "getting-started/gdpr-data-protection",
            "getting-started/iso-27001-security-standards",
            "getting-started/vpat-2.5-int",
          ],
        },
      ],
    },
    {
      type: "category",
      label: "Developer Guide",
      icon: "code",
      items: [
        { type: "filter", placeholder: "Filter developer guide..." },
        {
          type: "category",
          label: "Start Here",
          icon: "sparkles",
          items: [
            "getting-started/quick-start",
            "getting-started/architecture",
            "getting-started/infrastructure",
            "getting-started/config-modules",
          ],
        },
        { type: "separator" },
        ...developerGuideNav,
      ],
    },
    {
      type: "category",
      label: "API Catalog",
      icon: "square-library",
      items: [
        { type: "link", label: "Overview", to: "/catalog", icon: "layout-grid" },
        // One entry per brick, from its own OpenAPI artifact. MCP is not
        // a brick: its spec lives under the MCP Server tab.
        ...generatedApis
          .filter((api) => api.path !== "/catalog/mcp")
          .map((api) => ({
            type: "link" as const,
            label: api.label ?? api.path,
            to: api.path,
            icon: "plug",
          })),
        { type: "separator" },
        {
          type: "category",
          label: "API Guides",
          icon: "book-open",
          items: [
            "api/introduction",
            "api/authentication",
            "api/authentication-how-to",
            "api/rbac",
            "api/microservice-standard",
            "api/error-handling",
          ],
        },
      ],
    },
    {
      type: "category",
      label: "MCP Server",
      icon: "bot",
      items: [
        "api/mcp-server",
        {
          type: "link",
          label: "Entity API & Tool Catalog",
          to: "/microservices/guide/services/lancelot/reference/entity-api-catalog",
          icon: "wrench",
        },
        {
          type: "link",
          label: "MCP Catalog",
          to: "/catalog/mcp",
          icon: "plug",
        },
        {
          type: "link",
          label: "MCP Developer Guide",
          to: "/microservices/dev/services/lancelot/mcp",
          icon: "code",
        },
      ],
    },
  ],
  redirects: [],
  sitemap: {
    siteUrl: "https://docs.primebrick.dev",
    changefreq: "weekly",
    autoLastmod: true,
  },
  catalogs: {
    path: "/catalog",
    label: "API Catalog",
  },
  mdx: {
    components: {
      Mermaid,
      VpatReport,
    },
  },
  syntaxHighlighting: {
    languages: [
      "php",
      "python",
      "bash",
      "json",
      "typescript",
      "javascript",
      "sql",
      "svelte",
      "dotenv",
      "java",
      "go",
      "csharp",
      "kotlin",
      "objective-c",
      "ruby",
      "swift",
    ],
    themes: { light: "one-light", dark: "one-dark-pro" },
  },
  apis: generatedApis,
};

export default config;
