import Toybox.Application;
import Toybox.Background;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.System;

// Fetches plan.json through the phone, in the background.
(:background)
class PlanFetcher extends System.ServiceDelegate {

    function initialize() {
        ServiceDelegate.initialize();
    }

    function onTemporalEvent() as Void {
        Communications.makeWebRequest(
            Config.PLAN_URL,
            null,
            {
                :method => Communications.HTTP_REQUEST_METHOD_GET,
                :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
            },
            method(:onPlan)
        );
    }

    function onPlan(code as Number, data as Dictionary or String or Null) as Void {
        var fresh = false;
        if (code == 200 && data instanceof Dictionary) {
            if (data.hasKey("days")) {
                save(data);
                fresh = true;
            }
        }
        // If anything went wrong, the last good plan stays in place.
        Background.exit(fresh);
    }

    private function save(plan) {
        Application.Storage.setValue("plan", plan);
    }
}
