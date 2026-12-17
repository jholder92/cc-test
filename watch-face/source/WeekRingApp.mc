import Toybox.Application;
import Toybox.Background;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.WatchUi;

(:background)
class WeekRingApp extends Application.AppBase {
    private var _view;

    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() {
        schedulePlanCheck();
        _view = new WeekRingView();
        return [_view];
    }

    function getServiceDelegate() {
        return [new PlanFetcher()];
    }

    // Runs after a background check for a new plan.
    function onBackgroundData(data) {
        schedulePlanCheck();
        if (_view != null) {
            _view.planChanged();
        }
        WatchUi.requestUpdate();
    }

    // Every 5 minutes until the first plan arrives, then once an hour.
    private function schedulePlanCheck() {
        if (Config.PLAN_URL.length() == 0) {
            Background.deleteTemporalEvent();
            return;
        }
        var minutes = 60;
        if (Application.Storage.getValue("plan") == null) {
            minutes = 5;
        }
        Background.registerForTemporalEvent(new Time.Duration(minutes * 60));
    }
}
