import Toybox.Application;
import Toybox.Background;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.System;

// Fetches the plan, then the ticked days, through the phone and in the background.
// If anything goes wrong, the last good copy of that file stays in place.
(:background)
class PlanFetcher extends System.ServiceDelegate {

    function initialize() {
        ServiceDelegate.initialize();
    }

    function onTemporalEvent() as Void {
        fetch(Config.PLAN_URL, method(:onPlan));
    }

    private function fetch(url, callback) {
        Communications.makeWebRequest(
            url,
            null,
            {
                :method => Communications.HTTP_REQUEST_METHOD_GET,
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            callback
        );
    }

    function onPlan(code as Number, data as Dictionary or String or Null) as Void {
        if (code == 200 && data instanceof Dictionary) {
            if (data.hasKey("days")) {
                save("plan", data);
            }
        }
        fetch(Config.TICKS_URL, method(:onTicks));
    }

    function onTicks(code as Number, data as Dictionary or String or Null) as Void {
        if (code == 200) {
            saveTicks(data);
        }
        Background.exit(true);
    }

    // Keeps the dates marked yes, as a quick lookup by date.
    private function saveTicks(list) {
        if (!(list instanceof Array)) {
            return;
        }
        var ticks = {};
        for (var i = 0; i < list.size(); i++) {
            var entry = list[i];
            if (entry instanceof Dictionary) {
                var date = entry["date"];
                if (date != null && entry["yes"] == true) {
                    ticks[date] = true;
                }
            }
        }
        save("ticks", ticks);
    }

    private function save(name, value) {
        Application.Storage.setValue(name, value);
    }
}
