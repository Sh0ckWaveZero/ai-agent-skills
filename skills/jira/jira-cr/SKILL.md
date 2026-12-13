---
name: jira-cr
description: Generate a Change Request (CR) summary — compare Jira ticket acceptance criteria with a verified Git change scope, draft the summary, and publish when requested.
disable-model-invocation: true
---
# Jira Change Request (CR) Skill

This skill guides the agent in generating a Change Request (CR) summary for a provided Jira ticket and publishing it as a comment when requested. Resolve the repository and Jira site from the current task; this skill can be installed and used independently.

## Trigger

User-invoked: `/jira-cr` — use this skill explicitly when asked to create a CR summary for a Jira ticket (e.g., "Create a CR for PROJ-001", "run jira-cr for [Ticket ID]").

## Workflow Instructions

1. **Fetch Jira Ticket Information**:

   - Discover the available Jira tools by capability: site discovery, issue retrieval, comment listing, and comment creation. Tool names vary by agent; use the configured equivalents rather than assuming a fixed MCP namespace or shell-tool name.
   - Resolve the intended site and issue key from the user and project context. If multiple sites remain plausible, ask before selecting one.
   - Fetch the issue and existing comments. Read all available pages unless newest-first ordering is verified and the latest qualifying summary has been found. Compare creation timestamps across pages. If access is incomplete, state that limitation and do not claim no prior summary exists.
   - Extract the **Summary**, **Description**, and **Acceptance Criteria (AC)** from the issue.
2. **Detect Previous CR Summary**:

   - Scan the existing comments for a previously posted CR summary — detect it by its banner line ("AI-generated CR summary" for a first summary, "Updated CR summary" for an update) or by a `Story & CR` heading at any level. Comment bodies may come back in a different markup, so do not rely on a literal `#` prefix. If several match, use the most recent one.
   - Exclude format-test comments from summary detection, including comments explicitly labeled `ทดสอบรูปแบบ HTML` or `HTML format test`. They are examples, not prior CR summaries.
   - Note the previous summary's comment ID, posted date, language, and any details it carries that cannot be regenerated from the diff (e.g., screenshots).
3. **Resolve and Read the Change Scope**:

   - Inspect repository instructions, Git status, branch, and remotes. Follow the user's explicit staged/commit/branch/MR/PR scope first.
   - For staged work, read `git diff --cached`; for a specific commit, inspect its patch and parents; for a commit range, inspect all requested commits and the resulting diff; for a branch, verify its base and compare the complete branch diff; for an MR/PR, read its verified source/target refs and full diff after fetching relevant refs.
   - If no scope was named, infer it from the current task, matching ticket branch, and existing MR/PR. An empty staged diff is not evidence that the implementation is missing. If multiple plausible scopes would produce different summaries, ask one focused question.
   - Record repository, scope mode, base/head SHAs where applicable, and changed-file count. Staged work has no new commit SHA; identify the staged snapshot and current HEAD without implying it is committed.
   - Read relevant surrounding code, callers, and tests to understand behavior. Do not stage or commit files merely to generate this summary. Exclude unrelated changes and sensitive values.

4. **Analyze and Compare**:

   - Compare the selected code changes against the Acceptance Criteria defined in the Jira ticket.
   - Map every AC to evidence and a status: implemented and verified, implemented but unverified, partially implemented, not implemented in the inspected scope, or unknown. Distinguish an absent change from functionality already present in surrounding code.
   - Preserve prior AC status/history as historical evidence; explain changes in status rather than silently replacing them.
   - Identify the affected areas in the codebase (Configurations, Modules, Features, Components) and describe them in product terms: Modules are module names (for example `Order`), Features are on-screen feature names, Components are a screen or widget path (for example `Worklist > Inpatients widget`), and Configurations are config toggle names with the site they apply to. Leave file and class names out of the template.
   - Report checks actually run, their results, and checks not run. Code inspection alone does not establish runtime correctness or full acceptance.
   - For API work, describe the endpoint/method, relevant request fields, authorization, processing and source-data resolution, duplicate behavior, response statuses, and scope when supported by the code. Mark unknown contracts explicitly.
5. **Summarize using Template**:

   - Keep the headings and tables of the CR template below and add no other sections. Put each row's status, result, and a short scope in the table. Report the commands and logs behind them to the user in your reply, not in the comment:

   ```markdown
   # Story & CR

   **Summary** - [Brief one-line summary of what was implemented, noting if it fully meets AC.]

   **Affected Areas** - [Comma-separated list of major areas impacted]

   | Summary                   | Screenshots |
   | :------------------------ | :---------- |
   | 1. [What the change does for this criterion, with status] | [Image or evidence status] |
   | 2. [What the change does for this criterion, with status] | [Image or evidence status] |

   | Affected Areas | Descriptions     |
   | :------------- | :--------------- |
   | Configurations | [Details or N/A] |
   | Modules        | [Details or N/A] |
   | Features       | [Details or N/A] |
   | Components     | [Details or N/A] |
   ```

   - Number the rows but do not write `AC1` or `AC2` labels. Describe each criterion directly.
   - **Use HTML by default.** If the user specifies a different format such as ADF, verify direct support in the live write schema first. When unsupported, return a local draft in the requested format and explain the limitation. Never silently substitute HTML or Markdown. For other supported formats preserve the same content and order using their native structures. Apply HTML markup and tool options only when using HTML. The Markdown template defines content and order. Build the comment as HTML with paragraphs, an `<h1>` for `Story & CR`, and two tables using `<table>`, `<tr>`, `<th>`, and `<td>`. Use bold and color `#36b37e` for the heading where supported by the tool's format guide. Keep one numbered criterion per Summary table row.
   - **Publish through Atlassian MCP with HTML**: inspect the live schema of a comment creation tool accepting `contentFormat: "html"` (for example `addOrEditJiraIssueComment`). Before authoring tables or inline media, obtain its HTML format guide (for that tool, call the generic operation runner with `name=getContentFormatGuide` and `inputs={toolName: "addOrEditJiraIssueComment"}`). Follow the supported HTML shapes, pass the HTML string as `commentBody`, and set `contentFormat: "html"`. Omit `commentId` to create a new comment.
     - Escape dynamic text and attribute values. Use the guide's supported media markup for images in their intended cells; preserve existing evidence only when it is valid and accessible.
     - If HTML is unsupported or the HTML feature is disabled, do not send HTML as Markdown or literal text. Return the HTML draft and explain which tool or capability was unavailable.
   - **Write for the whole team** (developers, BA, QA). A reader should understand each row without reading the code:
     - Describe each row from the user's side: what the user does and what they see, using screen names. Explain any technical term you cannot avoid.
     - Write each status in plain language, in the summary's language. In Thai use `ทำแล้ว ทดสอบผ่าน`, `ทำแล้ว ทดสอบไม่ผ่าน`, `ทำแล้ว ยังไม่ได้ทดสอบ`, `ทำบางส่วน`, `มีอยู่เดิมก่อนการ์ดนี้`, or `ยังยืนยันไม่ได้`. Use a tested status only when a check was actually run or reported, and always state the result. Add the scope in a few words, and the source when someone else ran it, for example `ทดสอบผ่านบน UAT โดย QA (comment 170406)`. Never write a bare `ทดสอบแล้ว`. Reading the code is not a test.
     - Use only redacted evidence suitable for the issue audience. Do not upload new files without an explicit attachment request. Put a before and after screenshot pair in the Screenshots cell when both exist.
     - In the Features cell, add a `ควรทดสอบซ้ำ:` line naming the nearby screens or features the change can affect, found by checking the callers. Leave the line out when no callers were checked.
     - Mark behavior the ticket did not ask for with `(เพิ่มนอกเกณฑ์)` in the Features cell so BA and QA can confirm it.
     - Before posting, reread the comment and cut filler, repeated points, and wording that sounds machine-written.
6. **Draft and Publish**:

   - **First CR summary on the ticket**: add a brief line at the top stating that this is an AI-generated CR summary based on the inspected change scope. Keep the words `AI-generated CR summary` in English exactly as written, whatever the summary's language; the next run finds this comment by them.
   - **A previous CR summary already exists**: the new comment must reference the old one so readers can follow the update history:
     - Open with an update banner instead of the first-time line, as the first paragraph, e.g. `🔄 Updated CR summary — supersedes the previous summary posted on 2026-08-19 (comment 400128).` Keep the words `Updated CR summary` in English exactly as written. Link to the previous comment when possible: `https://<site>.atlassian.net/browse/<TICKET>?focusedCommentId=<commentId>#comment-<commentId>`.
     - Do not add a changes section. Update the tables in place. If the previous summary says something the current code contradicts, correct it in the table and name the correction in the banner line.
     - Carry forward still-valid information from the previous summary that the diff cannot regenerate (e.g., screenshots) — if they still apply, state so explicitly instead of silently dropping them.
     - Keep the same language as the previous summary unless the user asks for a different language.
   - **Language and screenshots**: for a first summary, write in Thai with English product and UI names unless the user or repository instructions say otherwise. Add an image when there is one: a screenshot, or for a change with no screen, test output, an API response, or a database record before and after. An image is not required on every row, but do not leave the cell empty. When an image is expected but not attached yet, write `รอแนบภาพ` and name what to attach, such as `รอแนบภาพ: ผลรัน test`. When no image is needed, write `ไม่มีภาพ`. Write `ภาพเดิมใน comment <id>` when the image is carried forward. Keep the pass or fail result in the Summary cell, and do not color this text.

   - Prepare the complete comment first. A request to summarize or review ends with a local draft unless publication was explicitly requested. If the user already asked to post it, continue without asking again. If publication is needed but not yet authorized, request approval only for the completed, reviewable draft.
   - Before publishing, confirm the issue and re-read relevant prior summaries to avoid duplicates or superseding a newer update. If the selected changes moved since analysis, refresh the evidence and draft first.
   - Preserve existing comments; this workflow creates a linked follow-up comment rather than deleting or overwriting history.
   - Publish to the verified issue in the selected format through the Atlassian MCP comment tool selected above.

7. **Verify the Result**:

   - After publication, retrieve the created comment and verify its issue, body, and link. If the write result is uncertain, inspect existing comments before retrying to avoid duplicate posts.
   - Return the comment link and publication status, or label the result as a draft. Report inspection/test limitations explicitly; do not claim publication succeeded without evidence.
