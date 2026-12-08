# 024 · `get_contribution_insights`

**Question it answers:** where exactly could I help in this repository, and what will the experience be like?

**Input:** `owner`, `repo`.

## Requirements

- **INS-001** Open issues are grouped into beginner, help-wanted, documentation, bug and enhancement opportunities by label. Each group reports its count, unassigned count and up to three example issues, unassigned ones first. Empty groups are left out.
- **INS-002** The median days to close an issue uses each issue's close time. The median days to merge uses pull requests from people, not bots.
- **INS-003** Every rate and median is `null`, never `NaN`, when there is nothing to measure.
- **INS-004** The metrics include the exact total number of contributors, commits and distinct authors in the last 30 days, and whether the project is actively maintained (not archived and at least 5 commits in 30 days).
- **INS-005** Top contributors exclude bots, up to 10.
- **INS-006** Advice covers: an archived repository, unassigned beginner issues, documentation issues, slow reviews (median over 30 days), low activity, and no labelled issues at all.
- **INS-007** The response states the sample sizes behind the rates.
