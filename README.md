# Codex Sidecar

**English** · [简体中文](README.zh-CN.md)

Codex Sidecar is a macOS menu bar app for organizing local Codex sessions by project and role. Find your development chat, switch to QA for a regression check, and go back to the same conversation later. Codex handles messages, execution and approvals.

## Quick start

You need macOS 14 or later, Swift 6 Command Line Tools, Node.js 22 or later with npm, and a signed-in Codex desktop app with the Codex CLI available. Open Codex before launching Sidecar.

```sh
git clone https://github.com/cigemainspur/codex-sidecar.git
cd codex-sidecar
npm ci --ignore-scripts
zsh start.command
```

The first launch builds `Codex Sidecar.app`. Keep the app in the repository alongside its local service. For subsequent launches, double-click the app or run `zsh start.command`.

## Choose a language

Open the gear menu in the panel or right-click **Sidecar** in the macOS menu bar. Under **Language** (语言), choose **System default**, **简体中文** or **English**. Sidecar remembers the choice and updates the interface immediately. System default uses Chinese for Chinese system languages and English otherwise.

The compatibility web page has its own selector and remembers the choice in the browser. Changing the interface language leaves project and session names, custom roles, prompts, history and model output untouched. The bundled role instructions are in Chinese.

## Navigate sessions

| Action | How |
| --- | --- |
| Show or hide the panel | Click **Sidecar** or press **⌥⌘T**. The × button hides the panel. Right-click **Sidecar** to quit. |
| Add a project | Click **Add to Codex** to choose or create a folder. Existing projects are reused. |
| Open a session | Choose a project, search and double-click a session. The blue arrow marks the last open request. |
| Start a chat | Click **New chat**. Send your first message in Codex to see the session under **Unassigned**. |
| Assign a role | Drag the session to a role or use its menu. Confirm the change. You can also unassign it. |

The expanded panel refreshes roughly every five seconds through the local Codex app-server socket. **Archived** shows archived sessions. Removing a project from Codex hides it in Sidecar. Its local settings remain available under **Gear → Restore local project**. Check the path before linking a Git worktree.

## Customize and share roles

The default **Development** template includes product, development, QA, operations and project management roles. Open the task type menu to create a template, or choose **Manage · Development → Duplicate and customize**. Add a name and prompt for each role. Drag roles to reorder them. Tool guidelines in prompts do not grant system permissions.

- Saving a custom template creates a version. Choose which project uses it. Other projects keep their selected versions.
- Switching types or deleting roles can unassign sessions. Review the count before confirming. History stays intact. Reverting a version does not restore removed assignments.
- Use the sliders beside a role for project-specific instructions.
- **Export template** saves a JSON file. **Import template** opens it for review before saving. Exports omit bindings, project overrides, chats and lesson records. Check free text for secrets and private details.

## Optional role instructions

Navigation works without the plugin. To add role instructions when sending a message, run these commands from the repository.

```sh
MARKET=$(node market.mjs .)
codex plugin marketplace add "$MARKET"
codex plugin add teamdesk-role@teamdesk-local
python3 mac/check-hook.py
```

In the Codex CLI, open `/hooks`. Review the plugin's `UserPromptSubmit` hook before deciding whether to trust it. Enable **Role instructions** for the project, assign a session and send a message in Codex.

| Status | Meaning |
| --- | --- |
| Not yet used | No response has been recorded for this binding. |
| Injected | The hook returned the current rules. Verify behavior in the chat. |
| Update pending | The last response used an older revision. Rules are read again on the next submission. |
| Off | Role instructions are disabled. Previous messages remain in context. |

If the status does not change, check the service, session folder, binding and hook trust. Recheck trust after moving the repository or changing Node paths. Keep the active `.teamdesk-market-*` directory. To uninstall, disable instructions and run `codex plugin remove teamdesk-role@teamdesk-local`, then `codex plugin marketplace remove teamdesk-local`.

## Local data and development

The service listens on `127.0.0.1:4328`. Keep `projects.json`, `actions.json` and `.teamdesk-*` private. Before migrating a legacy store, stop all writers and back up the data. Review `node migrate.mjs .` before running `node migrate.mjs . --apply`.

```sh
npm test
zsh mac/build.sh
# With Sidecar and Codex running and a project selected
zsh mac/tests/header.sh
```

[Technical notes (Chinese)](docs/README.md) · [Compatibility web workspace (Chinese)](docs/web-legacy.zh-CN.md)
