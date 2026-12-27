# @fmc/api

## 0.7.1

### Patch Changes

- [#64](https://github.com/adamrichardturner/freemathcamp/pull/64) [`cc9cbfe`](https://github.com/adamrichardturner/freemathcamp/commit/cc9cbfea41dc843b7055dbb191275697d0443692) Thanks [@adamrichardturner](https://github.com/adamrichardturner)! - Deploy the API and the web app to the new production server from one workflow, and update the test runner to a patched version.
- Updated dependencies [[`cc9cbfe`](https://github.com/adamrichardturner/freemathcamp/commit/cc9cbfea41dc843b7055dbb191275697d0443692)]:
  - @fmc/curriculum@0.4.1

## 0.7.0

### Minor Changes

- [#61](https://github.com/adamrichardturner/freemathcamp/pull/61) [`63cb5b0`](https://github.com/adamrichardturner/freemathcamp/commit/63cb5b090fc837a8c29d5e31b4ad1fa3ef76617f) Thanks [@adamrichardturner](https://github.com/adamrichardturner)! - Add Email Management to the admin: write an email in the same design as every other, preview it, send it to yourself first, then to everyone, a segment or chosen learners, and see who it reached. The welcome tour now ends by letting a learner choose email, push, both or neither.

## 0.6.1

### Patch Changes

- [#59](https://github.com/adamrichardturner/freemathcamp/pull/59) [`629488b`](https://github.com/adamrichardturner/freemathcamp/commit/629488b6c50023ed193347f9a875b3bd559cf901) Thanks [@adamrichardturner](https://github.com/adamrichardturner)! - Push Management now shows how many learners have push on out of all learners, and how many of them turned reminders off, so it's clear who a push to everyone can reach.

## 0.6.0

### Minor Changes

- [#58](https://github.com/adamrichardturner/freemathcamp/pull/58) [`5018ffd`](https://github.com/adamrichardturner/freemathcamp/commit/5018ffdd4ecf23feea7b1ad0ac217e4d5dc352de) Thanks [@adamrichardturner](https://github.com/adamrichardturner)! - Push Management, a new page under Administration in the avatar menu and side menu (beside the admin panel, now User Management), sends a push notification to everyone, to a segment (the iOS app or browsers, app version, iOS version, iPhone or iPad, last practice) or to chosen learners, with a tap that can lead to the App Store listing or its review page. Every push is kept with the accounts and devices it went to and how it fared on each.

## 0.5.0

### Minor Changes

- [#55](https://github.com/adamrichardturner/freemathcamp/pull/55) [`a1a0061`](https://github.com/adamrichardturner/freemathcamp/commit/a1a00615d756b62f3d1a8fd298275bd04bcceb2e) Thanks [@adamrichardturner](https://github.com/adamrichardturner)! - From this version, an app or an open page that is behind the latest lessons shows the current question and its worked solution in practice, so an answer is never marked against a question you didn't see.

### Patch Changes

- Updated dependencies [[`a1a0061`](https://github.com/adamrichardturner/freemathcamp/commit/a1a00615d756b62f3d1a8fd298275bd04bcceb2e)]:
  - @fmc/curriculum@0.4.0

## 0.4.1

### Patch Changes

- Updated dependencies [[`9b5450f`](https://github.com/adamrichardturner/freemathcamp/commit/9b5450fa98f3232ef6d7606a79f05a8511e14700)]:
  - @fmc/curriculum@0.3.0

## 0.4.0

### Minor Changes

- [#53](https://github.com/adamrichardturner/freemathcamp/pull/53) [`e492fa4`](https://github.com/adamrichardturner/freemathcamp/commit/e492fa47bbb834da5be0055ef8c71dfa9cfc370e) Thanks [@adamrichardturner](https://github.com/adamrichardturner)! - The dashboard and the Learn tab now show where you stand the moment you come back from a lesson or a batch of reviews, with today's plan, your daily goal and your streak up to date and no need to refresh. The welcome tour and Settings have a new Lesson sounds switch that turns the chime for a right answer and the sound for a wrong one on or off.

## 0.3.1

### Patch Changes

- [#52](https://github.com/adamrichardturner/freemathcamp/pull/52) [`db8d49f`](https://github.com/adamrichardturner/freemathcamp/commit/db8d49f59dcd924207fe5ec633de8b570cca95a3) Thanks [@adamrichardturner](https://github.com/adamrichardturner)! - Tapping a notification on iPhone or iPad now opens the screen it is about instead of an error, and the app tries again by itself when it can't get through as it opens. The admin panel now lists the app's crash reports.

## 0.3.0

### Minor Changes

- [#50](https://github.com/adamrichardturner/freemathcamp/pull/50) [`a0b7f24`](https://github.com/adamrichardturner/freemathcamp/commit/a0b7f24fc7d73cdb6125ac4e4c79eff6f8dc908f) Thanks [@adamrichardturner](https://github.com/adamrichardturner)! - Links from emails and notifications now open the right screen when the iOS app starts from closed, instead of landing on Learn (or closing the app), and the app sends anonymous crash reports so problems like this can be found and fixed. Every email has its own illustration and shows more: your progress through the course, the last seven days, each unit, your league and shortcuts that open the app when it's installed or the website when it isn't.

## 0.2.1

### Patch Changes

- Updated dependencies [[`b79fc1b`](https://github.com/adamrichardturner/freemathcamp/commit/b79fc1b902d8d4a73bcf77746dbbc1c81184ad6e)]:
  - @fmc/curriculum@0.2.0

## 0.2.0

### Minor Changes

- [#46](https://github.com/adamrichardturner/freemathcamp/pull/46) [`ff2c41e`](https://github.com/adamrichardturner/freemathcamp/commit/ff2c41eeb04160b4f25991573441c40852415dd0) Thanks [@adamrichardturner](https://github.com/adamrichardturner)! - The Progress page now opens with a summary of where you are in the course, compares your last seven days with the week before, and points out what stands out in your practice. Focus areas explain why a lesson is giving you trouble (wrong answers, hints, revealed solutions or slow solves) and which earlier lessons to brush up, and a reviews forecast shows what is due now and over the coming week.
