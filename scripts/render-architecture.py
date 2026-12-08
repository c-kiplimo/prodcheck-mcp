"""
Renders docs/architecture.png, the architecture diagram used in the README and
docs/SOLUTION_DESIGN.md. Edit this file and re-run it when the architecture changes:

    python scripts/render-architecture.py

Requires matplotlib (pip install matplotlib).
"""

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / "docs" / "architecture.png"

INK = "#1f2933"
MUTED = "#52606d"
PALETTE = {
    "client": ("#eef2f7", "#7b8794"),
    "entry": ("#e3f2fd", "#1e88e5"),
    "tools": ("#e8f5e9", "#43a047"),
    "domain": ("#f3e5f5", "#8e24aa"),
    "infra": ("#fff3e0", "#fb8c00"),
    "external": ("#eceff1", "#455a64"),
    "quality": ("#fffde7", "#f9a825"),
}

fig, ax = plt.subplots(figsize=(16, 10.4), dpi=180)
fig.patch.set_facecolor("white")
ax.set_facecolor("white")
ax.set_xlim(0, 100)
ax.set_ylim(0, 65)
ax.axis("off")


def box(x, y, w, h, kind, title=None, body=None, title_size=11, body_size=9, dashed=False, radius=0.8, align="center"):
    fill, edge = PALETTE[kind]
    ax.add_patch(
        FancyBboxPatch(
            (x, y), w, h,
            boxstyle=f"round,pad=0,rounding_size={radius}",
            linewidth=1.6, edgecolor=edge, facecolor=fill,
            linestyle=(0, (4, 3)) if dashed else "solid",
        )
    )
    cx = x + w / 2 if align == "center" else x + 1.2
    if title and body:
        ax.text(cx, y + h - 1.6, title, ha=align, va="top", fontsize=title_size, fontweight="bold", color=INK)
        ax.text(cx, y + h - 1.6 - title_size * 0.2, body, ha=align, va="top", fontsize=body_size, color=MUTED, linespacing=1.45)
    elif title:
        ax.text(cx, y + h / 2, title, ha=align, va="center", fontsize=title_size, fontweight="bold", color=INK)


def arrow(x1, y1, x2, y2, label=None, both=False, color=MUTED, label_dx=1.0):
    ax.add_patch(
        FancyArrowPatch(
            (x1, y1), (x2, y2),
            arrowstyle="<|-|>" if both else "-|>", mutation_scale=14,
            linewidth=1.5, color=color, shrinkA=0, shrinkB=0,
        )
    )
    if label:
        ax.text((x1 + x2) / 2 + label_dx, (y1 + y2) / 2, label, ha="left", va="center", fontsize=8.5, color=MUTED, style="italic")


# Title
ax.text(2, 63.2, "prodcheck-mcp", fontsize=20, fontweight="bold", color=INK, va="center")
ax.text(22.5, 63.1, "architecture  ·  MCP server for exploring and scoring GitHub repositories", fontsize=12, color=MUTED, va="center")

# 1. Clients
box(2, 54, 68, 6, "client", "MCP clients",
    "Claude Desktop  ·  Claude Code  ·  Cursor  ·  VS Code  ·  any MCP host")
arrow(36, 54, 36, 50.6, "MCP  ·  JSON-RPC over stdio", both=True)

# 2. Entry point and server
box(2, 43.5, 22, 7, "entry", "CLI entry  (index.ts)",
    "env config (Zod)  ·  stderr logger\nwires dependencies  ·  --help / --version")
box(26, 43.5, 44, 7, "entry", "MCP server  (server.ts)",
    "registerTool() for each tool  ·  input validated by Zod schemas\nresults → JSON text + structuredContent  ·  errors → coded isError (errors.ts)")
arrow(24, 47, 26, 47)
arrow(48, 43.5, 48, 41.2)

# 3. Tools
box(2, 26.5, 68, 14.7, "tools", radius=1.0)
ax.text(3.2, 40.2, "Tools  (src/tools)", fontsize=11, fontweight="bold", color=INK, va="top")
ax.text(19.2, 40.15, "one defineTool() each: name · title · Zod input schema · handler   —   all read-only", fontsize=9, color=MUTED, va="top")
groups = [
    (3.2, "Discover", "find_trending_projects\nfind_projects_to_contribute_to\nfind_good_first_issues\nfind_similar_projects"),
    (26.1, "Assess one repository", "check_production_readiness\nanalyze_contributor_friendliness\nget_project_learning_path"),
    (49.0, "Decide", "get_contribution_insights\ncompare_repositories"),
]
for gx, title, body in groups:
    box(gx, 27.6, 19.8, 10.6, "tools", title, body, title_size=10, body_size=8.6, align="left")

# 4. Domain logic (pure)
arrow(36, 26.5, 36, 24.2)
box(2, 13.2, 68, 11, "domain", radius=1.0)
ax.text(3.2, 23.3, "Domain logic", fontsize=11, fontweight="bold", color=INK, va="top")
ax.text(14.6, 23.25, "pure functions: data + clock in, report out  —  unit-tested without network", fontsize=9, color=MUTED, va="top")
box(3.2, 14.2, 20.4, 7, "domain", "search/query.ts",
    "query builders\nsanitize keywords, normalize topics", title_size=9.5, body_size=8.4)
box(25.0, 14.2, 21.2, 7, "domain", "analysis/signals.ts",
    "file index → 19 practice signals\neach with evidence paths", title_size=9.5, body_size=8.4)
box(47.6, 14.2, 21.2, 7, "domain", "analysis/*.ts  scorers",
    "production · contributor · learning\nweighted dimensions → score + grade", title_size=9.5, body_size=8.4)

# 5. Port and adapters
arrow(36, 13.2, 36, 11.2)
box(2, 7.2, 68, 4, "infra", "GitHubApi  —  the port every tool and analyzer depends on", title_size=10)
box(2, 0.6, 30, 5.4, "infra", "GitHubClient  (Octokit)",
    "retry · throttling · TTL cache · request dedup", title_size=9.5, body_size=8.4)
box(38, 0.6, 15, 5.4, "external", "GitHub REST API", "api.github.com", title_size=9.5, body_size=8.4)
arrow(32, 3.3, 38, 3.3, both=True)
ax.text(35, 3.8, "HTTPS", fontsize=8, color=MUTED, ha="center", va="bottom", style="italic")
box(55, 0.6, 15, 5.4, "infra", "FakeGitHub", "in-memory, for tests", title_size=9.5, body_size=8.4, dashed=True)
arrow(17, 7.2, 17, 6.0)
arrow(62.5, 7.2, 62.5, 6.0)

# 6. Quality pipeline (right column)
box(74, 0.6, 24, 59.4, "quality", radius=1.2)
ax.text(86, 58.6, "Spec-driven quality pipeline", fontsize=11, fontweight="bold", color=INK, ha="center", va="top")
steps = [
    ("1  specs/", "numbered requirements\nper area (TRND-001 …)"),
    ("2  tests/", "unit · tool · MCP protocol · CLI\neach test cites its requirement ID"),
    ("3  spec:check gate", "fails if any requirement\nhas no test, or a test cites\nan unknown ID"),
    ("4  CI matrix", "types · lint · format · coverage\nLinux · macOS · Windows\nNode 22 and 24"),
    ("5  Security", "CodeQL  ·  Dependabot"),
    ("6  Release on tag", "full check → npm publish\nwith provenance → GitHub release"),
]
y = 55.2
heights = [6.2, 6.9, 7.6, 7.6, 4.8, 6.9]
for (title, body), h in zip(steps, heights):
    box(75.5, y - h, 21, h, "quality", title, body, title_size=9.5, body_size=8.4, align="left")
    if title != steps[-1][0]:
        arrow(86, y - h, 86, y - h - 1.6)
    y -= h + 1.6

fig.savefig(OUT, dpi=180, facecolor="white", bbox_inches="tight", pad_inches=0.25)

# Flatten to opaque RGB so the background stays white in GitHub's dark theme too.
try:
    from PIL import Image

    Image.open(OUT).convert("RGB").save(OUT, optimize=True)
except ImportError:
    pass
print(f"wrote {OUT}")
