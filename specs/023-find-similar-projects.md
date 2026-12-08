# 023 · `find_similar_projects`

**Question it answers:** what are the alternatives to, or relatives of, this repository?

**Input:** `owner`, `repo`, `limit` (default 10, 1–30).

## Requirements

- **SIM-001** Searches go from specific to broad: the source's language with its first two topics, then with its first topic. The tool stops searching once it has `limit` results.
- **SIM-002** A repository without topics is matched on its language and the words of its name.
- **SIM-003** Results exclude the source repository (compared case-insensitively) and forks, and contain no duplicates.
- **SIM-004** The response states what the match was based on (language and topics) and every query that was run. With no results it adds an explanatory note.
