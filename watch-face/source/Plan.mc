import Toybox.Application;
import Toybox.Lang;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

// One day of the week, as planned and as run.
class DayPlan {
    var letter;             // M T W T F S S
    var planned = false;    // is this date in the plan at all?
    var kind = "rest";      // rest, easy, hard, long or race
    var km = 0.0;
    var label = "REST";
    var run = 0.0;          // km actually run
    var ticked = false;     // in the list of ticked days on GitHub

    function initialize(letterText) {
        letter = letterText;
    }

    function isRun() {
        return km > 0;
    }

    function isDone() {
        return isRun() && run >= km * Config.DONE_SHARE;
    }

    function colour() {
        if (kind.equals("easy")) { return 0x55AAFF; }
        if (kind.equals("hard")) { return 0xFF5500; }
        if (kind.equals("long")) { return 0xFFFF55; }
        if (kind.equals("race")) { return 0xFF0055; }
        return 0xAAAAAA;
    }
}

module Plan {
    const DAY = 86400;

    // 0 = Monday ... 6 = Sunday
    function todayIndex() {
        var info = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        return (info.day_of_week + 5) % 7;
    }

    // Local midnight at the start of Monday, in seconds.
    function weekStart() {
        return Time.today().value() - todayIndex() * DAY;
    }

    // The seven days of this week, Monday first.
    function loadWeek() {
        var letters = ["M", "T", "W", "T", "F", "S", "S"];
        var days = loadDays();
        var ticks = loadTicks();
        var start = weekStart();
        var week = [];
        for (var i = 0; i < 7; i++) {
            var day = new DayPlan(letters[i]);
            // Midday, so a clock change can never tip us into the wrong date.
            var date = dateKey(start + i * DAY + DAY / 2);
            var entry = days[date];
            if (entry != null) {
                parse(day, entry);
            }
            day.ticked = ticks.hasKey(date);
            week.add(day);
        }
        return week;
    }

    function loadDays() {
        var plan = null;
        if (Config.PLAN_URL.length() > 0) {
            plan = Application.Storage.getValue("plan");
        }
        if (plan == null) {
            plan = WatchUi.loadResource(Rez.JsonData.Plan);
        }
        return (plan as Dictionary)["days"];
    }

    function loadTicks() {
        var ticks = Application.Storage.getValue("ticks");
        if (ticks == null) {
            ticks = {};
        }
        return ticks as Dictionary;
    }

    function dateKey(seconds) {
        var info = Gregorian.info(new Time.Moment(seconds), Time.FORMAT_SHORT);
        return info.year.format("%04d") + "-" + info.month.format("%02d") + "-" + info.day.format("%02d");
    }

    // "hard 12 6x600M" -> kind, distance, label. Distance and label are optional.
    function parse(day, entry) {
        day.planned = true;
        var rest = entry;
        var space = rest.find(" ");
        if (space == null) {
            day.kind = rest.toLower();
            rest = "";
        } else {
            day.kind = rest.substring(0, space).toLower();
            rest = rest.substring(space + 1, rest.length());
        }

        space = rest.find(" ");
        var distance = rest;
        var label = "";
        if (space != null) {
            distance = rest.substring(0, space);
            label = rest.substring(space + 1, rest.length());
        }
        var km = distance.toFloat();
        if (km != null) {
            day.km = km;
        }

        if (label.length() > 0) {
            day.label = label;
        } else if (day.kind.equals("long")) {
            day.label = "LONG RUN";
        } else {
            day.label = day.kind.toUpper();
        }
    }

    // 8.0 -> "8", 8.5 -> "8.5"
    function distanceText(km) {
        var tenths = (km * 10 + 0.5).toNumber();
        if (tenths % 10 == 0) {
            return (tenths / 10).format("%d");
        }
        return (tenths / 10.0).format("%.1f");
    }
}
