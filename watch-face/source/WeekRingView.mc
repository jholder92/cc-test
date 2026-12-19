import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

class WeekRingView extends WatchUi.WatchFace {
    // Height of each font above its baseline, so text can be placed by baseline.
    const TIME_BASE = 48;
    const SESSION_BASE = 23;
    const METRIC_BASE = 18;
    const INFO_BASE = 16;
    const DATE_BASE = 13;
    const SMALL_BASE = 11;
    const ICON_BASE = 18;

    private var _time;
    private var _session;
    private var _metric;
    private var _info;
    private var _date;
    private var _small;
    private var _icons;

    private var _ring;          // the rim, kept as a picture and redrawn only when it changes
    private var _ringKey = "";
    private var _week;
    private var _today = 0;
    private var _loadedDay = -1;
    private var _loadedAt = 0;

    function initialize() {
        WatchFace.initialize();
    }

    function onLayout(dc) {
        _time = WatchUi.loadResource(Rez.Fonts.TimeFont);
        _session = WatchUi.loadResource(Rez.Fonts.SessionFont);
        _metric = WatchUi.loadResource(Rez.Fonts.MetricFont);
        _info = WatchUi.loadResource(Rez.Fonts.InfoFont);
        _date = WatchUi.loadResource(Rez.Fonts.DateFont);
        _small = WatchUi.loadResource(Rez.Fonts.SmallFont);
        _icons = WatchUi.loadResource(Rez.Fonts.IconFont);
        _ring = Graphics.createBufferedBitmap({
            :width => dc.getWidth(),
            :height => dc.getHeight()
        }).get();
    }

    // Coming back to the watch face, perhaps from a run.
    function onShow() {
        _loadedDay = -1;
    }

    function planChanged() {
        _loadedDay = -1;
    }

    function onExitSleep() {
        WatchUi.requestUpdate();
    }

    function onUpdate(dc) {
        refreshWeek();

        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawBitmap(0, 0, _ring);
        if (dc has :setAntiAlias) {
            dc.setAntiAlias(true);
        }

        drawDate(dc, 49);
        drawWeather(dc, 71);
        drawTime(dc, 126);
        drawSession(dc, 152);
        drawMetrics(dc, 179);
        drawHeartAndWeek(dc, 207);
    }

    // The plan and recorded runs are re-read at most every 10 minutes.
    private function refreshWeek() {
        var now = Time.now().value();
        var day = Gregorian.info(Time.now(), Time.FORMAT_SHORT).day;
        if (_week != null && day == _loadedDay && now - _loadedAt < 600) {
            return;
        }
        _loadedDay = day;
        _loadedAt = now;
        _today = Plan.todayIndex();
        _week = Plan.loadWeek();
        Body.addRuns(_week, Plan.weekStart());

        var key = _today.toString();
        for (var i = 0; i < 7; i++) {
            key += "/" + _week[i].kind + _week[i].km.toString() + (_week[i].isDone() ? "y" + (_week[i].run + 0.5).toNumber() : "n");
        }
        if (!key.equals(_ringKey)) {
            Ring.draw(_ring.getDc(), _week, _today);
            _ringKey = key;
        }
    }

    private function drawDate(dc, y) {
        var battery = System.getSystemStats().battery;
        if (battery < Config.LOW_BATTERY) {
            row(dc, y, [[_date, DATE_BASE, "BATT " + battery.toNumber() + "%", 0xFF0000, 0]]);
            return;
        }
        var names = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
        var info = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        row(dc, y, [[_date, DATE_BASE, names[info.day_of_week - 1] + " " + info.day, Graphics.COLOR_WHITE, 0]]);
    }

    private function drawWeather(dc, y) {
        var rain = Sky.rain();
        var icon = "R";
        var colour = 0x55AAFF;
        if (rain == null) {
            rain = "--";
        }
        if (rain.equals("DRY") || rain.equals("--")) {
            icon = "D";
            colour = 0xAAAAAA;
        }
        row(dc, y, [
            [_info, INFO_BASE, Sky.temperature(), Graphics.COLOR_WHITE, 10],
            [_icons, ICON_BASE, icon, colour, 4],
            [_info, INFO_BASE, rain, colour, 0]
        ]);
    }

    private function drawTime(dc, y) {
        var clock = System.getClockTime();
        var hour = clock.hour;
        var text;
        if (System.getDeviceSettings().is24Hour) {
            text = hour.format("%02d");
        } else {
            hour = hour % 12;
            text = (hour == 0 ? 12 : hour).format("%d");
        }
        row(dc, y, [[_time, TIME_BASE, text + ":" + clock.min.format("%02d"), Graphics.COLOR_WHITE, 0]]);
    }

    private function drawSession(dc, y) {
        var day = _week[_today];
        var text = day.planned ? day.label : "NO PLAN";
        // Anything too long for the gap is trimmed.
        while (text.length() > 1 && dc.getTextWidthInPixels(text, _session) > 178) {
            text = text.substring(0, text.length() - 1);
        }
        row(dc, y, [[_session, SESSION_BASE, text, day.colour(), 0]]);
    }

    private function drawMetrics(dc, y) {
        row(dc, y, [
            [_icons, ICON_BASE, "S", 0x55FFAA, 3],
            [_metric, METRIC_BASE, commas(Body.steps()), Graphics.COLOR_WHITE, 9],
            [_icons, ICON_BASE, "F", 0xFFAA00, 3],
            [_metric, METRIC_BASE, commas(Body.activeCalories()), Graphics.COLOR_WHITE, 0]
        ]);
    }

    private function drawHeartAndWeek(dc, y) {
        var heart = Body.heartRate();
        var run = 0.0;
        var planned = 0.0;
        for (var i = 0; i < 7; i++) {
            run += _week[i].run;
            planned += _week[i].km;
        }
        var total = (run + 0.5).toNumber() + "/" + (planned + 0.5).toNumber();
        row(dc, y, [
            [_icons, ICON_BASE, "H", 0xFF0055, 3],
            [_info, INFO_BASE, heart == null ? "--" : heart.toString(), Graphics.COLOR_WHITE, 10],
            [_info, INFO_BASE, total, Graphics.COLOR_WHITE, 3],
            [_small, SMALL_BASE, "KM", 0xAAAAAA, 0]
        ]);
    }

    // Draws pieces side by side, centred as a group and sharing one baseline.
    // Each piece is [font, height above baseline, text, colour, gap after].
    private function row(dc, y, pieces) {
        var width = 0;
        for (var i = 0; i < pieces.size(); i++) {
            width += dc.getTextWidthInPixels(pieces[i][2], pieces[i][0]) + pieces[i][4];
        }
        var x = (dc.getWidth() - width) / 2;
        for (var i = 0; i < pieces.size(); i++) {
            dc.setColor(pieces[i][3], Graphics.COLOR_TRANSPARENT);
            dc.drawText(x, y - pieces[i][1], pieces[i][0], pieces[i][2], Graphics.TEXT_JUSTIFY_LEFT);
            x += dc.getTextWidthInPixels(pieces[i][2], pieces[i][0]) + pieces[i][4];
        }
    }

    private function commas(number) {
        if (number == null) {
            return "--";
        }
        if (number < 1000) {
            return number.toString();
        }
        return (number / 1000).toString() + "," + (number % 1000).format("%03d");
    }
}
