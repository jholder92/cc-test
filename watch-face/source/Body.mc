import Toybox.Activity;
import Toybox.ActivityMonitor;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.UserProfile;

// Everything read from the watch about you.
module Body {

    // Adds this week's recorded runs to the seven days.
    function addRuns(week, weekStart) {
        if (!(UserProfile has :getUserActivityHistory)) {
            return;
        }
        var history = UserProfile.getUserActivityHistory();
        if (history == null) {
            return;
        }
        var activity = history.next();
        var seen = 0;
        while (activity != null && seen < 400) {
            var start = activity.startTime;
            var metres = activity.distance;
            if (activity.type == Activity.SPORT_RUNNING && start != null && metres != null) {
                var seconds = start.value();
                if (seconds < 1300000000) {
                    // Some firmware counts from 1989 instead of 1970.
                    seconds += 631065600;
                }
                if (seconds >= weekStart) {
                    var index = (seconds - weekStart) / 86400;
                    if (index < 7) {
                        week[index].run += metres / 1000.0;
                    }
                }
            }
            activity = history.next();
            seen++;
        }
    }

    function steps() {
        return ActivityMonitor.getInfo().steps;
    }

    // Garmin shares total calories only, so take off what you would have burned at rest
    // by this time of day. The resting formula was worked out by Connect IQ developers
    // to match Garmin's own figures.
    function activeCalories() {
        var total = ActivityMonitor.getInfo().calories;
        var profile = UserProfile.getProfile();
        var birthYear = profile.birthYear;
        var height = profile.height;
        var weight = profile.weight;
        if (total == null || birthYear == null || height == null || weight == null) {
            return null;
        }
        var age = Gregorian.info(Time.now(), Time.FORMAT_SHORT).year - birthYear;
        var resting = 7.628 * height + 12.2 * (weight / 1000.0) - 6.116 * age;
        if (profile.gender == UserProfile.GENDER_FEMALE) {
            resting -= 197.6;
        } else {
            resting += 5.2;
        }
        var clock = System.getClockTime();
        var minutes = clock.hour * 60 + clock.min;
        var active = total - resting * minutes / 1440.0;
        if (active < 0) {
            return 0;
        }
        return active.toNumber();
    }

    function heartRate() {
        var info = Activity.getActivityInfo();
        if (info != null) {
            var now = info.currentHeartRate;
            if (now != null) {
                return now;
            }
        }
        var history = ActivityMonitor.getHeartRateHistory(1, true);
        var sample = history.next();
        if (sample != null) {
            var last = sample.heartRate;
            if (last != null && last != ActivityMonitor.INVALID_HR_SAMPLE) {
                return last;
            }
        }
        return null;
    }
}
