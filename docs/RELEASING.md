# Releasing an iOS build to TestFlight

Everything goes through the App Store Connect API key on Raif's Mac, never Xcode's Apple ID sign-in
(Apple ends that session every few weeks). Key `8UXXK8LG2Q` (App Manager), issuer
`2529fb1d-e2b9-4984-8a96-308e71412b2e`, file `~/.appstoreconnect/private_keys/AuthKey_8UXXK8LG2Q.p8`.
`~/HelloChef/bin/asc GET|POST|PATCH|DELETE <path> [json]` calls the API with it.

Signing: team `SAB835CR3Q`, certificate "Apple Distribution: Raif Abdul Razak" (in the Mac's keychain,
ASC id `47T7672P7C`, expires 2027-12-01), profile "Mutoon CI App Store com.mutoon.app"
(`0b52ba8e-8f4a-4565-9f28-f3b3c82333a0`, made with the API on 2026-12-01). The key's role cannot use
Xcode's cloud signing, so the export signs manually with that certificate and profile.

1. Raise the build number (it must go up every upload): `expo.ios.buildNumber` in `app/app.json`, and in
   the generated project `CURRENT_PROJECT_VERSION` (two places in `ios/MatnHifdh.xcodeproj/project.pbxproj`)
   and `CFBundleVersion` in `ios/MatnHifdh/Info.plist`, or regenerate with `npx expo prebuild -p ios`.
2. Archive (in `app/ios`, `LANG=en_US.UTF-8`):
   `xcodebuild -workspace MatnHifdh.xcworkspace -scheme MatnHifdh -configuration Release -destination 'generic/platform=iOS' -archivePath build/buildN/Mutoon.xcarchive -allowProvisioningUpdates -authenticationKeyPath <p8> -authenticationKeyID 8UXXK8LG2Q -authenticationKeyIssuerID <issuer> archive`
3. Export the signed .ipa with `ExportOptions` method `app-store-connect`, destination `export`,
   `signingStyle` manual, `signingCertificate` "Apple Distribution", `provisioningProfiles`
   `{com.mutoon.app: <profile uuid>}`:
   `xcodebuild -exportArchive -archivePath build/buildN/Mutoon.xcarchive -exportOptionsPlist <plist> -exportPath build/buildN/signed`
4. Upload only after Raif says "upload build N" in the build thread:
   `xcrun altool --upload-app -f build/buildN/signed/Mutoon.ipa -t ios --apiKey 8UXXK8LG2Q --apiIssuer <issuer>`
   Missing-dSYM warnings for React, ReactNativeDependencies and hermesvm are expected and harmless.
5. When the build shows `VALID` (`asc GET '/v1/builds?filter[app]=6839062043&filter[version]=N'`), add it to the
   internal tester group "Me" (`5cb7497b-d56a-4185-a772-f8eb6ec238c6`, Raif only):
   `asc POST /v1/betaGroups/<group>/relationships/builds '{"data":[{"type":"builds","id":"<build id>"}]}'`.
   No external testers.

Crash reports Raif sends from TestFlight: `asc GET /v1/apps/6839062043/betaFeedbackCrashSubmissions`, then
`/v1/betaFeedbackCrashSubmissions/<id>/crashLog`.

The iOS simulator on this Mac is iOS 26.5; iPhones run iOS 27. iOS 27 refuses apps without the scene
lifecycle (`app/plugins/withSceneLifecycle.js`), which the simulator does not catch.
