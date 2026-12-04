# Publishing the extension

This guide covers releasing **Markdown Read Aloud: Listen & Follow** to two registries:

- the **Visual Studio Code Marketplace**, for VS Code users (sections 2–4);
- **Open VSX**, for Cursor, Windsurf, VSCodium, Gitpod and other VS Code-based editors (section 5). These editors don't search the Visual Studio Marketplace, so an extension that's only published there is invisible to their users.

Publish every release to both.

> **Personal access tokens no longer work.** Azure DevOps retired global Personal Access Tokens on **1 December 2026**. They were the "All accessible organizations" tokens that `vsce login` used, so you can no longer create one. Publish with one of the two methods below instead.

| | |
| --- | --- |
| Publisher ID | `VimukthiJayasinghe` |
| Extension ID | `VimukthiJayasinghe.md-read-aloud` |
| Marketplace page | https://marketplace.visualstudio.com/items?itemName=VimukthiJayasinghe.md-read-aloud |
| Publisher management | https://marketplace.visualstudio.com/manage/publishers/VimukthiJayasinghe |
| Open VSX page | https://open-vsx.org/extension/VimukthiJayasinghe/md-read-aloud |
| Source repository | https://github.com/v4irajvimu/md-read-aloud |

## Which Marketplace method should I use?

| | Option A: browser upload | Option B: command line (Microsoft Entra ID) |
| --- | --- | --- |
| Setup | None | Install Azure CLI and sign in once |
| How you sign in | Your Microsoft account, in the browser | Your Microsoft account, through `az login` |
| Best for | First release, occasional updates | Frequent releases from the terminal |
| Tokens or secrets | None | None |

Both methods publish the same `.vsix` file and give the same result.

---

## 1. Before every release

Work through this checklist from the project folder.

1. **Choose the version.** Use [Semantic Versioning](https://semver.org/):
   - `patch` (0.1.0 → 0.1.1) for fixes;
   - `minor` (0.1.0 → 0.2.0) for new features;
   - `major` for breaking changes.

   Update `"version"` in `package.json`. You can skip this if you'll let `vsce publish patch` bump it (Option B).
2. **Update the changelog.** Add a section at the top of `CHANGELOG.md`:

   ```markdown
   ## [0.1.1] - 2026-12-20

   ### Fixed
   - …
   ```

3. **Install dependencies cleanly and run the checks:**

   ```bash
   npm ci
   npm test          # all tests must pass
   npm audit         # must report 0 vulnerabilities
   ```

4. **Review the package contents.** The list must contain only `out/`, `media/`, `images/icon.png`, the headphones icons, `package.json`, `README.md`, `CHANGELOG.md` and `LICENSE`:

   ```bash
   npx vsce ls
   ```

5. **Push to GitHub.** The Marketplace page loads the README's images (icon, demo GIF, screenshots) from the GitHub repository, so the repository must be **public** and up to date:

   ```bash
   git push
   ```

6. **Build the package:**

   ```bash
   npm run package     # creates md-read-aloud-<version>.vsix
   ```

7. **Test the exact file you're about to publish:**

   ```bash
   code --install-extension md-read-aloud-<version>.vsix
   ```

   Reload VS Code, open a Markdown file, click 🎧 and check that it reads. Uninstall it again afterwards if you like.

---

## 2. Option A: upload in the browser

This method needs no tools and no tokens.

### First release

1. Go to https://marketplace.visualstudio.com/manage and sign in with the Microsoft account that owns the **VimukthiJayasinghe** publisher.
2. Click **+ New extension**, then choose **Visual Studio Code**.
3. Drag `md-read-aloud-<version>.vsix` onto the upload area, or click to browse for it, then click **Upload**.
4. The extension appears in your list with the status **Verifying**. This usually takes a few minutes. When the status clears, the extension is live on its [Marketplace page](https://marketplace.visualstudio.com/items?itemName=VimukthiJayasinghe.md-read-aloud).

### Updates

1. Bump the version and build a new `.vsix` (see [Before every release](#1-before-every-release)).
2. On the [publisher management page](https://marketplace.visualstudio.com/manage/publishers/VimukthiJayasinghe), find the extension, open its **⋯** menu and choose **Update**.
3. Upload the new `.vsix`.

The version in the new file must be higher than the published one, or the upload is rejected.

---

## 3. Option B: command line with Microsoft Entra ID

`vsce` (version 3.x and later; this project uses 4.1.1) can sign in with your Microsoft account through the Azure CLI, instead of using a token.

### One-time setup

1. **Install the Azure CLI:**

   | OS | Command |
   | --- | --- |
   | macOS | `brew install azure-cli` |
   | Windows | `winget install Microsoft.AzureCLI` |
   | Linux | See [Install the Azure CLI on Linux](https://learn.microsoft.com/cli/azure/install-azure-cli-linux) |

2. **Sign in** with the Microsoft account that owns (or is a member of) the publisher:

   ```bash
   az login --allow-no-subscriptions
   ```

   `--allow-no-subscriptions` is needed when the account has no Azure subscription, which is normal for a personal Microsoft account. A browser window opens for sign-in.

3. **Check that the sign-in has publishing rights:**

   ```bash
   npm run release:verify
   # same as: npx vsce verify-pat VimukthiJayasinghe --azure-credential
   ```

   A success message means you're ready. If it fails, see [Troubleshooting](#7-troubleshooting).

### Publishing

**Publish the version already set in `package.json`:**

```bash
npm run release:publish
# same as: npx vsce publish --azure-credential
```

**Bump the version and publish in one step.** `vsce` updates `package.json`, then creates a git commit and a tag. Your working tree must have no uncommitted changes.

```bash
npx vsce publish patch --azure-credential     # or: minor | major
git push --follow-tags
```

**Publish a `.vsix` you've already built and tested:**

```bash
npx vsce publish --azure-credential --packagePath md-read-aloud-<version>.vsix
```

Sign-ins expire after a while. If publishing starts failing with an authentication error, run `az login --allow-no-subscriptions` again.

---

## 4. After publishing

1. **Check the listing.** Open the [Marketplace page](https://marketplace.visualstudio.com/items?itemName=VimukthiJayasinghe.md-read-aloud) and confirm that the icon, the demo GIF and the screenshots load, and that the version is correct.
2. **Install it from the Marketplace** in a normal VS Code window: run `ext install VimukthiJayasinghe.md-read-aloud` from Quick Open. Then do a quick test.
3. **Tag the release in git,** unless `vsce publish patch` already did:

   ```bash
   git tag v<version>
   git push --tags
   ```

4. **Optionally, create a GitHub release** for the tag, with the changelog section as its notes and the `.vsix` attached.

### Fixing a bad release

The Marketplace has no rollback. Fix the problem and publish a new **patch** version; users update automatically.

`npx vsce unpublish VimukthiJayasinghe.md-read-aloud` (or **Unpublish** on the management page) removes the extension for everyone. Use it only as a last resort.

---

## 5. Publishing to Open VSX (Cursor, Windsurf, VSCodium)

[Open VSX](https://open-vsx.org) is an open extension registry run by the Eclipse Foundation. Cursor's Extensions panel searches it, and so do Windsurf, VSCodium, Gitpod and Eclipse Theia. Publish the **same `.vsix`** you built in [Before every release](#1-before-every-release).

Open VSX still uses access tokens; the Azure DevOps change doesn't affect it.

### One-time setup

1. **Sign in** at https://open-vsx.org with your GitHub account (top-right avatar → **Log in**).
2. **Link an Eclipse account.** Open your [Open VSX settings](https://open-vsx.org/user-settings/profile) and click **Log in with Eclipse**. If you don't have an Eclipse account, create one at https://accounts.eclipse.org/user/register and enter your GitHub username in its profile.
3. **Sign the Publisher Agreement.** Back in your Open VSX settings, click **Show Publisher Agreement** and accept it. You can't publish until it's signed.
4. **Create an access token.** Go to [Settings → Access Tokens](https://open-vsx.org/user-settings/tokens), click **Generate New Token**, give it a description such as `md-read-aloud publishing` and copy it. It's shown only once.

   Store it in your password manager. **Never commit it or paste it into a file in this repository.**
5. **Make the token available to `ovsx`** in the current terminal. `ovsx` reads it from the `OVSX_PAT` environment variable, so you don't need `-p` on every command, and reading it with `read -s` keeps it out of your shell history:

   ```bash
   read -s OVSX_PAT && export OVSX_PAT     # paste the token, then press Enter
   ```

   On Windows PowerShell: `$env:OVSX_PAT = Read-Host -MaskInput`

6. **Create the namespace.** It must match `"publisher"` in `package.json` exactly:

   ```bash
   npm run release:openvsx:namespace
   # same as: npx ovsx create-namespace VimukthiJayasinghe
   ```

   You only do this once. If it says the namespace already exists, you created it earlier; carry on.

### Publishing

Publish the `.vsix` you've already built and tested:

```bash
npm run release:openvsx -- md-read-aloud-<version>.vsix
# same as: npx ovsx publish md-read-aloud-<version>.vsix
```

The `--` passes the file name through to `ovsx`. If you leave the file name out, `ovsx` builds a fresh package from the source and publishes that, the same way `npm run release:publish` does for the Marketplace.

The extension appears at https://open-vsx.org/extension/VimukthiJayasinghe/md-read-aloud, usually within a few minutes, and Cursor users can then find it by searching for "Markdown Read Aloud".

Always publish the **same `.vsix` file** to both registries, so the two listings match. As with the Marketplace, the version must be higher than the one already on Open VSX.

### Removing the "unverified" warning (optional)

A new namespace shows a warning that the publisher is unverified. To remove it, claim ownership of the namespace:

1. Open a new issue at https://github.com/EclipseFdn/open-vsx.org/issues using the **Claim namespace ownership** template.
2. Give the namespace (`VimukthiJayasinghe`) and link the public GitHub repository, so the maintainers can see you own the project.

The Open VSX team reviews it by hand; there's no minimum waiting period.

### After publishing to Open VSX

1. Open the [Open VSX page](https://open-vsx.org/extension/VimukthiJayasinghe/md-read-aloud) and check the version, icon, README and images.
2. In Cursor, open the Extensions view, search for "Markdown Read Aloud", install it and do a quick test. It can take a little while for Cursor to pick up a new version.

### Until it's on Open VSX

Users of Cursor and other editors can install the `.vsix` file directly: drag it onto the Extensions view, or run **Extensions: Install from VSIX…** from the Command Palette. Attaching the `.vsix` to the GitHub release (see [After publishing](#4-after-publishing)) gives them somewhere to download it.

---

## 6. Automating releases (optional)

Releases aren't automated yet. If you want GitHub Actions to publish on every tagged release, the token-free approach is:

1. Create an **Azure user-assigned managed identity** with a **federated credential** that trusts this GitHub repository.
2. Add that identity as a member of the publisher.
3. In the workflow, sign in with [`azure/login`](https://github.com/Azure/login), then run `npx vsce publish --azure-credential`.

One gotcha: the Marketplace knows the identity by a different ID than its Entra Object ID. See the community write-ups under [Sources](#sources) before setting this up.

---

## 7. Troubleshooting

| Problem | Fix |
| --- | --- |
| **"PATs in Azure DevOps are retired"**, or you can't create a token with "All accessible organizations" | Expected since 1 December 2026. Use Option A or Option B. |
| `release:verify` or `publish` fails with **401 / not authorized** | Run `az account show` and check that you're signed in with the account that owns the publisher. If not, run `az logout`, then `az login --allow-no-subscriptions`. Also check that the account is listed under the publisher's **Members**. |
| `az login` says **No subscriptions found** | Add `--allow-no-subscriptions` to `az login`. |
| **"Extension version already exists"** | Increase `"version"` in `package.json` and rebuild. |
| **"Extension display name already exists"** | Another extension uses the same display name. Change `"displayName"` in `package.json`. |
| **Images are broken** on the Marketplace page | Push to GitHub, and check that the repository is public. The README's images are loaded from `github.com/v4irajvimu/md-read-aloud`. |
| `vsce package` complains about **SVG images in the README** | The Marketplace doesn't allow SVG images in the README. Use PNG or GIF. |
| Upload stuck on **Verifying** for a long time | Wait up to about 30 minutes. If it then fails, the management page shows the reason. |
| `ovsx publish` says you **must sign the Publisher Agreement** | Link your Eclipse account and accept the agreement in your [Open VSX settings](https://open-vsx.org/user-settings/profile). |
| `ovsx` says **Unknown publisher** or **namespace not found** | Run `npm run release:openvsx:namespace` first. |
| `ovsx` fails with **401 / invalid access token** | Check that `OVSX_PAT` is set in this terminal (`echo ${OVSX_PAT:+set}` prints `set`). If it is, the token was deleted or mistyped: generate a new one. |
| Extension **doesn't show up in Cursor** | Check that it's on the [Open VSX page](https://open-vsx.org/extension/VimukthiJayasinghe/md-read-aloud). Cursor doesn't use the Visual Studio Marketplace. If it's there, wait a little and search again. |

---

## Sources

- [Publishing Extensions (VS Code documentation)](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)
- [Publishing Extensions (Open VSX wiki)](https://github.com/eclipse/openvsx/wiki/Publishing-Extensions)
- [Namespace access (Open VSX wiki)](https://github.com/eclipse/openvsx/wiki/Namespace-Access)
- [Install the Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli)
- [vscode-neovim: "PATs in Azure DevOps are retired"](https://github.com/vscode-neovim/vscode-neovim/issues/2677)
- [minspec: PAT publishing stops working on 2026-12-01](https://github.com/AIClarityAU/minspec/issues/2590)
- [codescene-vscode: publish with Entra ID instead of a PAT](https://github.com/codescene-oss/codescene-vscode/pull/365)
- [Publishing to the VS Code Marketplace with CI (managed identity write-up)](https://www.emrecodes.net/posts/2026/07/10/vscode-marketplace-managed-identity.html)
