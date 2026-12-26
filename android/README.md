# DailyWins on Google Play (Trusted Web Activity)

The Play app is a Trusted Web Activity (TWA): a small Android shell, generated
by [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap), that opens
https://dailywins.ibexoft.com full screen in Chrome. There is no separate
Android codebase. Every web deploy reaches Play users at once; a new app build
is needed only when something in this folder changes.

| Item | Value |
|---|---|
| Package name | `com.ibexoft.dailywins` |
| Start URL | `/?source=play` (lets the site recognise the app, see `src/lib/playBuild.ts`) |
| Config | `android/twa-manifest.json` |
| Build | `.github/workflows/android.yml` (Bubblewrap 1.28.1, JDK 17) |
| Output | `app-release-bundle.aab` (upload to Play) and `app-release-signed.apk` (sideload test) |
| Site link file | `public/.well-known/assetlinks.json` |

## Building

The **Android (Play)** workflow runs on pull requests and pushes to `main` that
touch `android/**`, and on demand from the Actions tab (Run workflow). Download
the bundle from the run's Artifacts section. `versionCode` is the workflow run
number, so each build can be uploaded over the last.

Signing uses the upload key from two repository secrets:

| Secret | Value |
|---|---|
| `ANDROID_UPLOAD_KEYSTORE_BASE64` | base64 of `dailywins-upload.jks` |
| `ANDROID_UPLOAD_KEYSTORE_PASSWORD` | the keystore password (the key uses the same one) |

Without them the workflow signs with a throwaway key and names the artifact
`...-NOT-FOR-PLAY`. Keep the `.jks` file and password backed up outside GitHub.
If the upload key is ever lost, the Play Console can reset it (Play App Signing
holds the real app signing key).

## Removing the browser bar (Digital Asset Links)

Chrome shows the app full screen only when
`https://dailywins.ibexoft.com/.well-known/assetlinks.json` lists the SHA-256
fingerprint of the certificate that signed the installed app. It lists four:

1. The upload key (for the sideload `.apk` built by CI).
2. The Play App Signing key, classical (`8A:13:45:...:1C:FA`).
3. The Play App Signing key, post-quantum (`EF:3D:02:...:BA:59`).
4. The previous Play App Signing key (`69:54:2F:...:88:59`), first used on
   Dec 18, 2026. Installs from Play, including closed testing, are signed with
   this key, and it is the one in the Digital Asset Links snippet that Play
   Console shows. Without it the Play app shows a browser bar.

All Play fingerprints come from Play Console > the app > Test and release >
App integrity > App signing (current keys, "Previous app signing keys", and the
Digital Asset Links JSON snippet at the bottom). If Google rotates the app
signing key, add the new fingerprint to the array and keep the old ones until
no installs use them.

Check the live file with Google's tester:
`https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://dailywins.ibexoft.com&relation=delegate_permission/common.handle_all_urls`

## Which links the app opens

Android opens links to a verified site in its app. By default that covers every
page, which would send a Get Pro link to the one place that can't sell. Two rules
keep those links in the browser:

- **App build, every Android version:** the workflow narrows the link filter to
  the home page (`/`) and fails if the built app doesn't have that. Installs
  made before this change still open every link until they update.
- **`assetlinks.json`, Android 15 and later:** its `dynamic_app_link_components`
  exclude `/get-pro`, `/pricing`, `/checkout-success` and `?checkout=pro`. This
  also reaches apps already installed, once the phone fetches the file again.
  Android 14 and earlier ignore it.

Query strings aren't part of a filter's path, so `/?checkout=pro` still opens the
app on Android 14 and earlier. Always share `/get-pro` links.

To test on a phone with the app installed, tap a `/get-pro` link in an email and
on a web page. Both should open the browser, and signing in with Google there
should come back to the browser.

## Payments in the Play app

Google Play requires Play Billing for digital purchases made in an app, but
allows an app to be consumption-only: people use a plan bought elsewhere, and
the app sells nothing and links to no other checkout. The Play app is
consumption-only. When the site detects it (`isPlayBuild()`), it hides the
payment pages (`/checkout-success`, the old `/pricing`), and ignores
Get Pro links. Locked features open a sheet that describes Pro with no price,
button or link. Legal links ask ibexoft.com for `?view=app`, a version of the
page without the site menu, support is an email link, and the credits are plain
text, because Google also counts links to pages that lead to a checkout. A plan
bought on the website works in the app after signing in. `npm run ui:check`
fails if the `pro-play` screen shows a price. Do not add buy buttons, prices or links to the checkout inside
the app without checking `isPlayBuild()`. Selling inside the Play app would
need Google Play Billing.
