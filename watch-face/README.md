# Week Ring: a training watch face for the Fenix 7 Pro

Your Manchester plan is built in, 7 December 2026 to race day on 18 April 2027. It matches the iPhone widget as of 17 December.

## 1. One-off setup on the Mac

1. Install Java: https://adoptium.net. On an Apple chip (M1 to M4), pick the newest macOS aarch64 version. On an Intel Mac, pick x64.
2. Install Visual Studio Code: https://code.visualstudio.com
3. Install Garmin's SDK Manager: https://developer.garmin.com/connect-iq/sdk/
   Open it, sign in with your Garmin account, download the newest SDK and say yes to using it. Then, in the Devices tab, download "fēnix 7 Pro".
4. In VS Code, open Extensions, search for "Monkey C" and install the one by Garmin. Restart VS Code.
5. Press Cmd+Shift+P and run "Monkey C: Generate a Developer Key". Save the key somewhere safe. You use the same one each time.
6. Install OpenMTP: https://openmtp.ganeshrvel.com. Macs can't see the watch's files without it.

## 2. See it in the simulator

1. In VS Code choose File > Open Folder and open this WeekRing folder.
2. Open source/WeekRingView.mc, then choose Run > Run Without Debugging. If asked, pick Monkey C, then fenix7pro.

The simulator makes up its steps, heart rate and weather, and may have no runs, so past days can look missed there.

## 3. Put it on the watch

1. Press Cmd+Shift+P, run "Monkey C: Build for Device", pick fenix7pro and choose a folder. You get a .prg file.
2. Quit Garmin Express completely, including its menu bar icon. Only one app can talk to the watch at a time.
3. Plug in the watch, open OpenMTP and copy the .prg into GARMIN/Apps.
4. Unplug. On the watch, hold UP, choose Watch Face and scroll to Week Ring.

To update it later, build again and copy the new file over the same way.

## Changing the plan

The watch reads the plan from GitHub:
https://jholder92.github.io/cc-test/manchester-plan.json

To change a day, open this link, edit the line and commit:
https://github.com/jholder92/cc-test/edit/claude/github-workout-page-fw0v3n/manchester-plan.json

Use that link rather than browsing to the file: the live page is published from that branch, and the copy on the main branch isn't used. The watch checks about every half hour through your phone. If it can't connect it keeps the last plan it fetched, and before the first fetch it uses the copy built into the watch face.

Each date has one line: the type, the distance in km, then an optional label.

    "2027-01-12": "hard 11 5x800M",
    "2027-01-13": "easy 9",
    "2027-01-15": "rest",

- Types: rest, easy, hard, long, race. Each has its own colour.
- Labels: about 14 characters fit. Longer ones are cut off.
- MP means marathon pace, T means tempo.
- Every line inside "days" ends with a comma except the last.
- Anyone can read this file, so leave out names, places and times.
- The iPhone widget reads the same file, so one edit changes both.

## How it behaves

- Solid = run. Hollow = still to run. Grey outline = missed. The thick segment is today, and it fills in once you've run.
- A day turns solid at 80% of its planned distance, from the watch's own run history. Its label then shows the distance you actually ran, to the nearest km.
- The weekly figure in the middle is km run so far / km planned for the week. The planned total comes from the plan only.
- Runs are re-read when you return to the watch face, and at least every 10 minutes.
- Active calories are an estimate: Garmin's total minus your resting calories so far today, from the height, weight, age and gender in your Garmin profile.
- Rain means a 50% or higher chance in that hour.
- Below 15% battery, the date becomes a red warning.

The rain, done and battery limits are in source/Config.mc.

## If something goes wrong

- Build error: copy the whole message, including the file name and line number, and send it to Claude.
- "IQ!" on the watch: the face crashed. In OpenMTP, open GARMIN/Apps/LOGS and send Claude the text in CIQ_LOG.
- Temperature shows "--": open Garmin's own weather screen once with your phone nearby.

The lettering is Sofia Sans Extra Condensed, used under the SIL Open Font License.
